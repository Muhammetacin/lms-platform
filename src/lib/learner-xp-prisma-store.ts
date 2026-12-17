import type { Prisma } from "../generated/prisma/client.ts";
import { computeLearnerStats, type LearnerEvents, type LearnerStats } from "./learner-trophy-core.ts";

export type MemberXp = { membershipId: string; xp: number; weekXp: number };
export type MemberStats = LearnerStats & { membershipId: string };

/**
 * Reads the stored progress of active learners in one organization and derives XP, trophies and award tiers.
 * Only rows of the organization itself are read; inactive members, staff and other organizations never count.
 */
export async function readMemberStats(
  transaction: Prisma.TransactionClient,
  organizationId: string,
  options: { membershipId?: string; now?: Date } = {},
): Promise<MemberStats[]> {
  const members = await transaction.organizationMembership.findMany({
    where: { organizationId, active: true, role: "MEMBER", ...(options.membershipId ? { id: options.membershipId } : {}) },
    select: { id: true, profilePhoto: { select: { membershipId: true } } },
  });
  const organization = await transaction.organization.findUnique({ where: { id: organizationId }, select: { classbookEnabled: true } });
  if (members.length === 0) return [];
  const memberScope = { organizationId, membershipId: { in: members.map(({ id }) => id) } };

  const [completions, attempts, submissions, awards, quizzes, classBadges, attendance] = await Promise.all([
    transaction.lessonCompletion.findMany({
      where: { ...memberScope, lesson: { organizationId, type: { notIn: ["QUIZ", "TASK"] } } },
      select: { membershipId: true, completedAt: true },
    }),
    transaction.quizAttempt.findMany({
      // Attempts with open answers count once a teacher has checked them.
      where: { ...memberScope, pendingReview: false },
      select: {
        membershipId: true, quizId: true, score: true, totalQuestions: true, createdAt: true,
        quiz: { select: { minimumScore: true, lesson: { select: { module: { select: { courseId: true } } } } } },
      },
    }),
    transaction.taskSubmission.findMany({
      where: memberScope,
      select: { membershipId: true, lessonId: true, status: true, createdAt: true, reviewedAt: true },
    }),
    transaction.courseAward.findMany({
      where: memberScope,
      select: { id: true, membershipId: true, courseId: true, kind: true, issuedAt: true },
    }),
    transaction.quiz.findMany({
      where: { organizationId, lesson: { type: "QUIZ" } },
      select: { id: true, lesson: { select: { module: { select: { courseId: true } } } } },
    }),
    transaction.classBadgeAward.findMany({
      where: { ...memberScope, revokedAt: null },
      select: { membershipId: true, awardedAt: true, badge: { select: { grade: true } } },
    }),
    // LMS-166: attendance from the Klasboek counts for XP and trophies, also after the module is switched off.
    transaction.classAttendance.findMany({
      where: memberScope,
      select: { membershipId: true, status: true, session: { select: { date: true, startTime: true } } },
    }),
  ]);

  const courseQuizzes = new Map<string, string[]>();
  for (const quiz of quizzes) {
    const courseId = quiz.lesson.module.courseId;
    courseQuizzes.set(courseId, [...(courseQuizzes.get(courseId) ?? []), quiz.id]);
  }

  const events = new Map<string, LearnerEvents>(members.map((member) => [member.id, {
    lessons: [], quizAttempts: [], taskSubmissions: [], awards: [], hasPhoto: Boolean(member.profilePhoto), classBadges: [],
    attendance: [], classbookEnabled: Boolean(organization?.classbookEnabled),
  }]));
  for (const row of completions) events.get(row.membershipId)!.lessons.push(row.completedAt);
  for (const row of attempts) {
    const minimum = row.quiz.minimumScore;
    events.get(row.membershipId)!.quizAttempts.push({
      quizId: row.quizId,
      courseId: row.quiz.lesson.module.courseId,
      score: row.score,
      totalQuestions: row.totalQuestions,
      // Same integer rule as the quiz itself, so a rounded percentage cannot pass.
      passed: minimum === null || row.score * 100 >= minimum * row.totalQuestions,
      at: row.createdAt,
    });
  }
  for (const row of submissions) {
    events.get(row.membershipId)!.taskSubmissions.push({
      lessonId: row.lessonId, approved: row.status === "APPROVED", submittedAt: row.createdAt, reviewedAt: row.reviewedAt,
    });
  }
  for (const row of awards) {
    events.get(row.membershipId)!.awards.push({ id: row.id, courseId: row.courseId, kind: row.kind, at: row.issuedAt });
  }

  for (const row of classBadges) {
    events.get(row.membershipId)!.classBadges!.push({ grade: row.badge.grade, at: row.awardedAt });
  }

  for (const row of attendance) {
    const [hours, minutes] = (row.session.startTime ?? "00:00").split(":").map(Number) as [number, number];
    events.get(row.membershipId)!.attendance!.push({
      status: row.status, at: new Date(row.session.date.getTime() + (hours * 60 + minutes) * 60_000),
    });
  }

  return [...events].map(([membershipId, memberEvents]) => ({
    membershipId, ...computeLearnerStats(memberEvents, courseQuizzes, options.now),
  }));
}

/** XP per active learner; members without any XP are left out. */
export async function readMemberXp(
  transaction: Prisma.TransactionClient,
  organizationId: string,
  options: { membershipId?: string; now?: Date } = {},
): Promise<MemberXp[]> {
  const stats = await readMemberStats(transaction, organizationId, options);
  return stats.filter(({ xp }) => xp > 0).map(({ membershipId, xp, weekXp }) => ({ membershipId, xp, weekXp }));
}
