import { Prisma, type LessonType, type PrismaClient } from "../generated/prisma/client.ts";
import { isCourseId } from "./course-core.ts";

import { qualifyingQuizAttempt } from "./quiz-passing-sql.ts";
import { ownClassMemberWhere } from "./team-scope.ts";
import { courseAwardTier, type CourseAwardTier } from "./learner-trophy-core.ts";

type CourseActivity = {
  lessons: Array<{ id: string; title: string; type: LessonType }>;
  completedByMember: Map<string, Set<string>>;
};

export async function readLessonActivity(
  transaction: Prisma.TransactionClient,
  organizationId: string,
  courseIds: string[],
  membershipIds: string[],
) {
  const activity = new Map<string, CourseActivity>(
    courseIds.map((courseId) => [courseId, { lessons: [], completedByMember: new Map() }]),
  );
  const lessonScope = { organizationId, module: { courseId: { in: courseIds } } };
  const memberScope = { organizationId, membershipId: { in: membershipIds } };
  const [lessons, completions, attempts, approvedTasks] = await Promise.all([
    transaction.lesson.findMany({
      where: lessonScope,
      select: { id: true, title: true, type: true, module: { select: { courseId: true } }, quiz: { select: { id: true } } },
      orderBy: [{ module: { position: "asc" } }, { position: "asc" }, { id: "asc" }],
    }),
    transaction.lessonCompletion.findMany({
      where: { ...memberScope, lesson: { ...lessonScope, type: { notIn: ["QUIZ", "TASK"] } } },
      select: { lessonId: true, membershipId: true },
    }),
    transaction.$queryRaw<{ quizId: string; membershipId: string }[]>`
      SELECT DISTINCT attempt."quizId", attempt."membershipId"
      FROM "QuizAttempt" attempt
      JOIN "Quiz" quiz ON quiz.id = attempt."quizId"
      JOIN "Lesson" lesson ON lesson.id = quiz."lessonId"
      JOIN "CourseModule" module ON module.id = lesson."moduleId"
      WHERE attempt."organizationId" = ${organizationId}::uuid AND lesson.type = 'QUIZ'
        AND module."courseId" = ANY(${courseIds}::uuid[])
        AND attempt."membershipId" = ANY(${membershipIds}::uuid[])
        AND ${qualifyingQuizAttempt}
    `,
    transaction.taskSubmission.findMany({
      where: { ...memberScope, status: "APPROVED", lesson: { ...lessonScope, type: "TASK" } },
      select: { lessonId: true, membershipId: true },
    }),
  ]);

  const courseByLesson = new Map<string, CourseActivity>();
  const lessonByQuiz = new Map<string, string>();
  for (const lesson of lessons) {
    const course = activity.get(lesson.module.courseId)!;
    course.lessons.push({ id: lesson.id, title: lesson.title, type: lesson.type });
    courseByLesson.set(lesson.id, course);
    if (lesson.quiz) lessonByQuiz.set(lesson.quiz.id, lesson.id);
  }

  function addCompletion(lessonId: string, membershipId: string) {
    const course = courseByLesson.get(lessonId)!;
    const completed = course.completedByMember.get(membershipId) ?? new Set<string>();
    completed.add(lessonId);
    course.completedByMember.set(membershipId, completed);
  }

  for (const row of completions) addCompletion(row.lessonId, row.membershipId);
  for (const row of approvedTasks) addCompletion(row.lessonId, row.membershipId);
  for (const row of attempts) addCompletion(lessonByQuiz.get(row.quizId)!, row.membershipId);
  return activity;
}

export const PROGRESS_PAGE_SIZE = 25;

export type CourseProgressTotals = { completed: number; inProgress: number; notStarted: number };

/**
 * v1.4.22 (#215c): the tier of each course badge on the Voortgang page, worked out the same way as on the
 * learner's profile: the average of the best score per quiz in the course; a quiz without a checked attempt counts as 0.
 */
async function readBadgeTiers(transaction: Prisma.TransactionClient, organizationId: string, courseId: string, membershipIds: string[]) {
  const tiers = new Map<string, CourseAwardTier>();
  if (membershipIds.length === 0) return tiers;
  const [awards, quizzes] = await Promise.all([
    transaction.courseAward.findMany({
      where: { organizationId, courseId, kind: "BADGE", membershipId: { in: membershipIds } },
      select: { membershipId: true },
    }),
    transaction.quiz.findMany({
      where: { organizationId, lesson: { organizationId, module: { courseId } } },
      select: { id: true },
    }),
  ]);
  if (awards.length === 0 || quizzes.length === 0) return tiers;
  const attempts = await transaction.quizAttempt.findMany({
    where: {
      organizationId,
      pendingReview: false,
      quizId: { in: quizzes.map(({ id }) => id) },
      membershipId: { in: awards.map(({ membershipId }) => membershipId) },
    },
    select: { membershipId: true, quizId: true, score: true, totalQuestions: true },
  });
  const best = new Map<string, number>();
  for (const attempt of attempts) {
    if (attempt.totalQuestions <= 0) continue;
    const key = `${attempt.membershipId}:${attempt.quizId}`;
    best.set(key, Math.max(best.get(key) ?? 0, (attempt.score * 100) / attempt.totalQuestions));
  }
  for (const { membershipId } of awards) {
    const sum = quizzes.reduce((total, { id }) => total + (best.get(`${membershipId}:${id}`) ?? 0), 0);
    tiers.set(membershipId, courseAwardTier(Math.round((sum / quizzes.length) * 100) / 100));
  }
  return tiers;
}

/** Met `ownUserId` alleen de leerlingen uit de klassen van die gebruiker (team-scope.ts). */
export function readAssignedCourseProgress(db: PrismaClient, organizationId: string, courseId: string, requestedPage: number, ownUserId?: string) {
  if (!isCourseId(courseId)) return Promise.resolve(null);

  return db.$transaction(async (transaction) => {
    const course = await transaction.course.findFirst({
      where: { id: courseId, organizationId, status: "PUBLISHED" },
      select: { id: true, title: true },
    });
    if (!course) return null;

    const assignment = { courseId, organizationId };
    const where: Prisma.OrganizationMembershipWhereInput = {
      organizationId,
      active: true,
      role: "MEMBER",
      ...ownClassMemberWhere(ownUserId),
      OR: [
        { courseAssignments: { some: assignment } },
        { teamMemberships: { some: { team: { courseAssignments: { some: assignment } } } } },
        { courseEnrollments: { some: assignment } },
      ],
    };
    // v1.4.22: the totals at the top count every learner with access, not only this page.
    const allMembers = await transaction.organizationMembership.findMany({ where, select: { id: true } });
    const totalMembers = allMembers.length;
    const pageCount = Math.max(1, Math.ceil(totalMembers / PROGRESS_PAGE_SIZE));
    const page = Math.min(requestedPage, pageCount);
    const members = await transaction.organizationMembership.findMany({
      where,
      orderBy: [{ user: { email: "asc" } }, { id: "asc" }],
      skip: (page - 1) * PROGRESS_PAGE_SIZE,
      take: PROGRESS_PAGE_SIZE,
      select: { id: true, employeeName: true, user: { select: { email: true, name: true } } },
    });
    const activity = await readLessonActivity(transaction, organizationId, [courseId], allMembers.map(({ id }) => id));
    const { lessons, completedByMember } = activity.get(courseId)!;
    const total = lessons.length;
    const totals: CourseProgressTotals = { completed: 0, inProgress: 0, notStarted: 0 };
    for (const { id } of allMembers) {
      const done = completedByMember.get(id)?.size ?? 0;
      if (done === 0) totals.notStarted += 1;
      else if (done >= total) totals.completed += 1;
      else totals.inProgress += 1;
    }
    const tiers = await readBadgeTiers(transaction, organizationId, courseId, members.map(({ id }) => id));
    return {
      course,
      page,
      pageCount,
      totalMembers,
      totals,
      members: members.map(({ id, employeeName, user }) => ({
        id,
        name: employeeName ?? user.name ?? user.email,
        email: user.email,
        progress: { completed: completedByMember.get(id)?.size ?? 0, total },
        tier: tiers.get(id) ?? null,
      })),
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
