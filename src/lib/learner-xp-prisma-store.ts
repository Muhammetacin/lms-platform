import { Prisma } from "../generated/prisma/client.ts";
import { xpRewards } from "./learner-xp-core.ts";

/** Weeks start on Monday 00:00 in the school's time zone. */
export const XP_WEEK_TIME_ZONE = "Europe/Brussels";

export type MemberXp = { membershipId: string; xp: number; weekXp: number };

/**
 * Derives XP for active learners of one organization from stored progress:
 * completed content lessons, the best attempt per quiz, approved tasks (once per lesson) and course awards.
 * Each event counts towards the week in which it happened; an improved quiz score counts in the week of that attempt.
 */
export async function readMemberXp(
  transaction: Prisma.TransactionClient,
  organizationId: string,
  options: { membershipId?: string; now?: Date } = {},
): Promise<MemberXp[]> {
  const now = options.now ?? new Date();
  const memberFilter = options.membershipId
    ? Prisma.sql`AND member.id = ${options.membershipId}::uuid`
    : Prisma.empty;
  const rows = await transaction.$queryRaw<Array<{ membershipId: string; xp: bigint; weekXp: bigint }>>`
    WITH members AS (
      SELECT member.id FROM "OrganizationMembership" member
      WHERE member."organizationId" = ${organizationId}::uuid AND member.active AND member.role = 'MEMBER'
      ${memberFilter}
    ), week AS (
      SELECT date_trunc('week', ${now}::timestamptz AT TIME ZONE ${XP_WEEK_TIME_ZONE}) AT TIME ZONE ${XP_WEEK_TIME_ZONE} AS start
    ), events AS (
      SELECT completion."membershipId", ${xpRewards.lesson}::int AS xp, completion."completedAt" AS at
      FROM "LessonCompletion" completion
      JOIN "Lesson" lesson ON lesson.id = completion."lessonId" AND lesson."organizationId" = completion."organizationId"
      WHERE completion."organizationId" = ${organizationId}::uuid AND lesson.type NOT IN ('QUIZ', 'TASK')
        AND completion."membershipId" IN (SELECT id FROM members)
      UNION ALL
      SELECT best."membershipId", best.score * ${xpRewards.quizCorrectAnswer}::int, best."createdAt"
      FROM (
        SELECT DISTINCT ON (attempt."quizId", attempt."membershipId") attempt."membershipId", attempt.score, attempt."createdAt"
        FROM "QuizAttempt" attempt
        WHERE attempt."organizationId" = ${organizationId}::uuid AND attempt."membershipId" IN (SELECT id FROM members)
        ORDER BY attempt."quizId", attempt."membershipId", attempt.score DESC, attempt."createdAt" ASC
      ) best
      UNION ALL
      SELECT submission."membershipId", ${xpRewards.approvedTask}::int, MIN(submission."reviewedAt")
      FROM "TaskSubmission" submission
      WHERE submission."organizationId" = ${organizationId}::uuid AND submission.status = 'APPROVED'
        AND submission."membershipId" IN (SELECT id FROM members)
      GROUP BY submission."lessonId", submission."membershipId"
      UNION ALL
      SELECT award."membershipId",
        CASE award.kind WHEN 'CERTIFICATE' THEN ${xpRewards.certificate}::int ELSE ${xpRewards.badge}::int END,
        award."issuedAt"
      FROM "CourseAward" award
      WHERE award."organizationId" = ${organizationId}::uuid AND award."membershipId" IN (SELECT id FROM members)
    )
    SELECT events."membershipId",
      SUM(events.xp)::bigint AS xp,
      COALESCE(SUM(events.xp) FILTER (WHERE events.at >= week.start), 0)::bigint AS "weekXp"
    FROM events CROSS JOIN week
    GROUP BY events."membershipId"
  `;
  return rows.map((row) => ({ membershipId: row.membershipId, xp: Number(row.xp), weekXp: Number(row.weekXp) }));
}
