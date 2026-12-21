import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { isCourseId } from "./course-core.ts";
import { REPORT_PAGE_SIZE, type ReportFilters } from "./reporting-core.ts";

import { qualifyingQuizAttempt } from "./quiz-passing-sql.ts";

type CourseReportRow = {
  id: string;
  title: string;
  assigned: number;
  notStarted: number;
  inProgress: number;
  completed: number;
  quizParticipants: number;
  /** Gemiddeld percentage afgeronde lessen van de leerlingen met toegang; null zonder leerlingen. */
  averageProgress: number | null;
  /** Gemiddelde van de beste quizscore per leerling en quiz; null zonder pogingen. */
  averageQuizScore: number | null;
};

export type ReportSummary = {
  totalLearners: number;
  activeLearners: number;
  lessonsCompleted: number;
  averageQuizScore: number | null;
  rewards: number;
  weeks: { start: string; lessonsCompleted: number }[];
};

type LearnerReportRow = {
  membershipId: string;
  name: string;
  email: string;
  completed: number;
  total: number;
};

type LatestScore = {
  membershipId: string;
  lessonId: string;
  quizTitle: string;
  score: number;
  totalQuestions: number;
  minimumScore: number | null;
  passed: boolean;
};

function reportProgress(organizationId: string, filters: ReportFilters, courseId?: string) {
  const org = Prisma.sql`${organizationId}::uuid`;
  const courseFilter = courseId
    ? Prisma.sql`AND course.id = ${courseId}::uuid`
    : Prisma.sql`AND strpos(lower(course.title), lower(${filters.course})) > 0`;
  const teamFilter = filters.team ? Prisma.sql`
    AND EXISTS (
      SELECT 1
      FROM "TeamMembership" tm
      JOIN "Team" team ON team.id = tm."teamId" AND team."organizationId" = tm."organizationId"
      WHERE tm."organizationId" = ${org} AND tm."membershipId" = member.id
        AND strpos(lower(team.name), lower(${filters.team})) > 0
    )
  ` : Prisma.empty;
  const statuses = filters.statuses ?? (filters.status ? [filters.status] : []);
  const statusFilter = statuses.length ? Prisma.sql`WHERE status IN (${Prisma.join(statuses)})` : Prisma.empty;

  return Prisma.sql`
    WITH published_courses AS (
      SELECT course.id, course.title
      FROM "Course" course
      WHERE course."organizationId" = ${org} AND course.status = 'PUBLISHED'
        ${courseFilter}
    ),
    assignment_paths AS (
      SELECT direct."courseId", direct."membershipId"
      FROM "CourseMemberAssignment" direct
      JOIN published_courses course ON course.id = direct."courseId"
      WHERE direct."organizationId" = ${org}
      UNION
      SELECT assigned."courseId", tm."membershipId"
      FROM "CourseTeamAssignment" assigned
      JOIN published_courses course ON course.id = assigned."courseId"
      JOIN "TeamMembership" tm
        ON tm."teamId" = assigned."teamId" AND tm."organizationId" = assigned."organizationId"
      WHERE assigned."organizationId" = ${org}
      UNION
      SELECT enrollment."courseId", enrollment."membershipId"
      FROM "CourseEnrollment" enrollment
      JOIN published_courses course ON course.id = enrollment."courseId"
      WHERE enrollment."organizationId" = ${org}
    ),
    assignees AS (
      SELECT paths."courseId", paths."membershipId"
      FROM assignment_paths paths
      JOIN "OrganizationMembership" member ON member.id = paths."membershipId"
      WHERE member."organizationId" = ${org} AND member.active AND member.role = 'MEMBER'
        ${teamFilter}
    ),
    lessons AS (
      SELECT lesson.id, module."courseId", lesson.type
      FROM "Lesson" lesson
      JOIN "CourseModule" module
        ON module.id = lesson."moduleId" AND module."organizationId" = lesson."organizationId"
      JOIN published_courses course ON course.id = module."courseId"
      WHERE lesson."organizationId" = ${org}
    ),
    lesson_totals AS (
      SELECT "courseId", count(*)::int AS total FROM lessons GROUP BY "courseId"
    ),
    completed_lessons AS (
      SELECT assigned."courseId", assigned."membershipId", false AS quiz, true AS completed
      FROM "LessonCompletion" completion
      JOIN lessons lesson ON lesson.id = completion."lessonId" AND lesson.type NOT IN ('QUIZ', 'TASK')
      JOIN assignees assigned ON assigned."courseId" = lesson."courseId"
        AND assigned."membershipId" = completion."membershipId"
      WHERE completion."organizationId" = ${org}
      UNION ALL
      SELECT assigned."courseId", assigned."membershipId", true AS quiz, bool_or(${qualifyingQuizAttempt})
      FROM "Quiz" quiz
      JOIN lessons lesson ON lesson.id = quiz."lessonId" AND lesson.type = 'QUIZ'
      JOIN assignees assigned ON assigned."courseId" = lesson."courseId"
      JOIN "QuizAttempt" attempt ON attempt."quizId" = quiz.id AND attempt."membershipId" = assigned."membershipId"
        AND attempt."organizationId" = quiz."organizationId"
      WHERE quiz."organizationId" = ${org}
      GROUP BY assigned."courseId", assigned."membershipId", quiz.id
      UNION ALL
      SELECT assigned."courseId", assigned."membershipId", false, true
      FROM "TaskSubmission" task
      JOIN lessons lesson ON lesson.id = task."lessonId" AND lesson.type = 'TASK'
      JOIN assignees assigned ON assigned."courseId" = lesson."courseId"
        AND assigned."membershipId" = task."membershipId"
      WHERE task."organizationId" = ${org} AND task.status = 'APPROVED'
    ),
    completion_totals AS (
      SELECT "courseId", "membershipId", (count(*) FILTER (WHERE completed))::int AS completed, bool_or(quiz) AS "hasQuiz"
      FROM completed_lessons GROUP BY "courseId", "membershipId"
    ),
    progress AS (
      SELECT assigned."courseId", assigned."membershipId", coalesce(lesson_totals.total, 0) AS total,
        coalesce(completion_totals.completed, 0) AS completed,
        coalesce(completion_totals."hasQuiz", false) AS "hasQuiz",
        CASE
          WHEN coalesce(completion_totals.completed, 0) = 0 THEN 'notStarted'
          WHEN completion_totals.completed = lesson_totals.total THEN 'completed'
          ELSE 'inProgress'
        END AS status
      FROM assignees assigned
      LEFT JOIN lesson_totals USING ("courseId")
      LEFT JOIN completion_totals USING ("courseId", "membershipId")
    ),
    matching_progress AS (SELECT * FROM progress ${statusFilter})
  `;
}

export async function listCourseReports(db: PrismaClient, organizationId: string, filters: ReportFilters, options: { all?: boolean } = {}) {
  const limit = options.all ? REPORT_EXPORT_LIMIT : REPORT_PAGE_SIZE + 1;
  const offset = options.all ? BigInt(0) : BigInt(filters.page - 1) * BigInt(REPORT_PAGE_SIZE);
  const matchingOnly = filters.team || filters.status || filters.statuses?.length ? Prisma.sql`HAVING count(progress."membershipId") > 0` : Prisma.empty;
  const rows = await db.$queryRaw<CourseReportRow[]>`
    ${reportProgress(organizationId, filters)}
    SELECT course.id, course.title, count(progress."membershipId")::int AS assigned,
      (count(*) FILTER (WHERE progress.status = 'notStarted'))::int AS "notStarted",
      (count(*) FILTER (WHERE progress.status = 'inProgress'))::int AS "inProgress",
      (count(*) FILTER (WHERE progress.status = 'completed'))::int AS completed,
      (count(*) FILTER (WHERE progress."hasQuiz"))::int AS "quizParticipants",
      round(avg(CASE WHEN progress.total > 0 THEN progress.completed * 100.0 / progress.total END))::int AS "averageProgress",
      (
        SELECT round(avg(best.score))::int
        FROM (
          SELECT max(attempt.score * 100.0 / attempt."totalQuestions") AS score
          FROM "QuizAttempt" attempt
          JOIN "Quiz" quiz ON quiz.id = attempt."quizId" AND quiz."organizationId" = attempt."organizationId"
          JOIN lessons lesson ON lesson.id = quiz."lessonId" AND lesson.type = 'QUIZ' AND lesson."courseId" = course.id
          JOIN matching_progress learner ON learner."courseId" = course.id AND learner."membershipId" = attempt."membershipId"
          WHERE attempt."organizationId" = ${organizationId}::uuid AND NOT attempt."pendingReview" AND attempt."totalQuestions" > 0
          GROUP BY attempt."membershipId", quiz.id
        ) best
      ) AS "averageQuizScore"
    FROM published_courses course
    LEFT JOIN matching_progress progress ON progress."courseId" = course.id
    GROUP BY course.id, course.title
    ${matchingOnly}
    ORDER BY course.title, course.id
    LIMIT ${limit}::int OFFSET ${offset}::bigint
  `;
  if (options.all) return { rows, hasNext: false };
  return { rows: rows.slice(0, REPORT_PAGE_SIZE), hasNext: rows.length > REPORT_PAGE_SIZE };
}

/** Bovengrens voor het downloaden als CSV (alle cursussen in één bestand). */
export const REPORT_EXPORT_LIMIT = 2000;

/**
 * v1.4.25 (#215d): cijfers voor de tegels en de weekgrafiek van Rapportage.
 * Een afgeronde les = een gewone les afgevinkt, een goedgekeurde taak, of de eerste geslaagde poging van een quiz.
 */
export async function readReportSummary(db: PrismaClient, organizationId: string, { from, to, weekStarts }: { from: Date; to: Date; weekStarts: Date[] }): Promise<ReportSummary> {
  const org = Prisma.sql`${organizationId}::uuid`;
  const weekFrom = weekStarts[0] ?? from;
  const first = from < weekFrom ? from : weekFrom;
  const [row] = await db.$queryRaw<{
    totalLearners: number; activeLearners: number; lessonsCompleted: number; averageQuizScore: number | null; rewards: number; weeks: number[];
  }[]>`
    WITH learners AS (
      SELECT member.id FROM "OrganizationMembership" member
      WHERE member."organizationId" = ${org} AND member.active AND member.role = 'MEMBER'
    ),
    completions AS (
      SELECT completion."membershipId", completion."completedAt" AS at
      FROM "LessonCompletion" completion
      JOIN "Lesson" lesson ON lesson.id = completion."lessonId" AND lesson."organizationId" = completion."organizationId"
      JOIN learners ON learners.id = completion."membershipId"
      WHERE completion."organizationId" = ${org} AND lesson.type NOT IN ('QUIZ', 'TASK')
        AND completion."completedAt" >= ${first} AND completion."completedAt" < ${to}
      UNION ALL
      SELECT task."membershipId", task."reviewedAt"
      FROM "TaskSubmission" task
      JOIN learners ON learners.id = task."membershipId"
      WHERE task."organizationId" = ${org} AND task.status = 'APPROVED' AND task."reviewedAt" >= ${first} AND task."reviewedAt" < ${to}
      UNION ALL
      SELECT passed."membershipId", passed.at
      FROM (
        SELECT attempt."membershipId", min(attempt."createdAt") AS at
        FROM "QuizAttempt" attempt
        JOIN "Quiz" quiz ON quiz.id = attempt."quizId" AND quiz."organizationId" = attempt."organizationId"
        JOIN learners ON learners.id = attempt."membershipId"
        WHERE attempt."organizationId" = ${org} AND ${qualifyingQuizAttempt}
        GROUP BY attempt."membershipId", quiz.id
      ) passed
      WHERE passed.at >= ${first} AND passed.at < ${to}
    ),
    attempts AS (
      SELECT attempt."membershipId", attempt.score * 100.0 / attempt."totalQuestions" AS score
      FROM "QuizAttempt" attempt
      JOIN learners ON learners.id = attempt."membershipId"
      WHERE attempt."organizationId" = ${org} AND NOT attempt."pendingReview" AND attempt."totalQuestions" > 0
        AND attempt."createdAt" >= ${from} AND attempt."createdAt" < ${to}
    ),
    submissions AS (
      SELECT task."membershipId" FROM "TaskSubmission" task
      JOIN learners ON learners.id = task."membershipId"
      WHERE task."organizationId" = ${org} AND task."createdAt" >= ${from} AND task."createdAt" < ${to}
    )
    SELECT
      (SELECT count(*) FROM learners)::int AS "totalLearners",
      (SELECT count(DISTINCT active."membershipId") FROM (
        SELECT "membershipId" FROM completions WHERE at >= ${from}
        UNION SELECT "membershipId" FROM attempts
        UNION SELECT "membershipId" FROM submissions
      ) active)::int AS "activeLearners",
      (SELECT count(*) FROM completions WHERE at >= ${from})::int AS "lessonsCompleted",
      (SELECT round(avg(score))::int FROM attempts) AS "averageQuizScore",
      (
        (SELECT count(*) FROM "CourseAward" award JOIN learners ON learners.id = award."membershipId"
          WHERE award."organizationId" = ${org} AND award."issuedAt" >= ${from} AND award."issuedAt" < ${to})
        + (SELECT count(*) FROM "ClassBadgeAward" badge JOIN learners ON learners.id = badge."membershipId"
          WHERE badge."organizationId" = ${org} AND badge."revokedAt" IS NULL AND badge."awardedAt" >= ${from} AND badge."awardedAt" < ${to})
      )::int AS rewards,
      ARRAY(
        SELECT (SELECT count(*) FROM completions WHERE at >= week.start AND at < week.start + interval '7 days')::int
        FROM unnest(${weekStarts}::timestamptz[]) WITH ORDINALITY AS week(start, position)
        ORDER BY week.position
      ) AS weeks
  `;
  return {
    totalLearners: row.totalLearners,
    activeLearners: row.activeLearners,
    lessonsCompleted: row.lessonsCompleted,
    averageQuizScore: row.averageQuizScore,
    rewards: row.rewards,
    weeks: weekStarts.map((start, index) => ({ start: start.toISOString(), lessonsCompleted: row.weeks[index] ?? 0 })),
  };
}

export async function readCourseReport(db: PrismaClient, organizationId: string, courseId: string, filters: ReportFilters) {
  if (!isCourseId(courseId)) return null;

  return db.$transaction(async (transaction) => {
    const course = await transaction.course.findFirst({
      where: { id: courseId, organizationId, status: "PUBLISHED" },
      select: { id: true, title: true },
    });
    if (!course) return null;

    const [report] = await transaction.$queryRaw<{
      assigned: number; quizParticipants: number; members: LearnerReportRow[];
    }[]>`
      ${reportProgress(organizationId, filters, course.id)}
      SELECT count(*)::int AS assigned, (count(*) FILTER (WHERE "hasQuiz"))::int AS "quizParticipants",
        coalesce((
          SELECT jsonb_agg(paged ORDER BY paged.email, paged."membershipId")
          FROM (
            SELECT progress."membershipId", coalesce(member."employeeName", account.name, account.email) AS name,
              account.email, progress.completed, progress.total
            FROM matching_progress progress
            JOIN "OrganizationMembership" member
              ON member.id = progress."membershipId" AND member."organizationId" = ${organizationId}::uuid
            JOIN "User" account ON account.id = member."userId"
            ORDER BY account.email, progress."membershipId"
            LIMIT ${REPORT_PAGE_SIZE + 1}::int OFFSET ${BigInt(filters.page - 1) * BigInt(REPORT_PAGE_SIZE)}::bigint
          ) paged
        ), '[]'::jsonb) AS members
      FROM matching_progress
    `;
    const members = report.members.slice(0, REPORT_PAGE_SIZE);
    const latestScores = members.length === 0 ? [] : await transaction.$queryRaw<LatestScore[]>`
      SELECT DISTINCT ON (attempt."membershipId", attempt."quizId")
        attempt."membershipId", lesson.id AS "lessonId", lesson.title AS "quizTitle", attempt.score, attempt."totalQuestions",
        quiz."minimumScore", bool_or(${qualifyingQuizAttempt}) OVER (PARTITION BY attempt."membershipId", attempt."quizId") AS passed
      FROM "QuizAttempt" attempt
      JOIN "Quiz" quiz ON quiz.id = attempt."quizId" AND quiz."organizationId" = attempt."organizationId"
      JOIN "Lesson" lesson ON lesson.id = quiz."lessonId" AND lesson."organizationId" = quiz."organizationId"
      JOIN "CourseModule" module ON module.id = lesson."moduleId" AND module."organizationId" = lesson."organizationId"
      WHERE attempt."organizationId" = ${organizationId}::uuid AND module."courseId" = ${course.id}::uuid
        AND lesson.type = 'QUIZ'
        AND attempt."membershipId" IN (${Prisma.join(members.map(({ membershipId }) => Prisma.sql`${membershipId}::uuid`))})
      ORDER BY attempt."membershipId", attempt."quizId", attempt."createdAt" DESC, attempt.id DESC
    `;
    const scoresByMember = new Map<string, (Omit<LatestScore, "membershipId" | "minimumScore" | "passed"> & { minimumScore?: number; passed?: boolean })[]>();
    for (const { membershipId, minimumScore, passed, ...score } of latestScores) {
      const scores = scoresByMember.get(membershipId) ?? [];
      scores.push(minimumScore === null ? score : { ...score, minimumScore, passed });
      scoresByMember.set(membershipId, scores);
    }
    return {
      course,
      assigned: report.assigned,
      quizParticipants: report.quizParticipants,
      hasNext: report.members.length > REPORT_PAGE_SIZE,
      members: members.map((member) => ({
        ...member,
        scores: (scoresByMember.get(member.membershipId) ?? []).sort((a, b) => a.quizTitle.localeCompare(b.quizTitle, "nl")),
      })),
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
