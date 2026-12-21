import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { courseAwardDisplay, issueCourseAward, lockAwardProgress } from "./course-award-prisma-store.ts";
import { isCourseId } from "./course-core.ts";
import { toCoursePreview } from "./course-preview-core.ts";
import { readCoursePreviewRecord } from "./course-preview-prisma-store.ts";
import { readLessonActivity } from "./learning-progress-prisma-store.ts";

export type LearnerIdentity = { organizationId: string; userId: string };

export function accessibleCourseWhere({ organizationId, userId }: LearnerIdentity): Prisma.CourseWhereInput {
  const member = { organizationId, userId, active: true, role: "MEMBER" } as const;
  return {
    organizationId,
    status: "PUBLISHED",
    OR: [
      { memberAssignments: { some: { membership: { is: member } } } },
      { teamAssignments: { some: { team: { memberships: { some: { membership: { is: member } } } } } } },
      { enrollments: { some: { membership: { is: member } } } },
    ],
  };
}

export function activeLearnerMembership(transaction: Prisma.TransactionClient, { organizationId, userId }: LearnerIdentity) {
  return transaction.organizationMembership.findUnique({
    where: { userId_organizationId: { organizationId, userId }, active: true, role: "MEMBER" },
    select: { id: true },
  });
}

export function createPrismaLearnerCourseStore(db: PrismaClient) {
  return {
    list(identity: LearnerIdentity) {
      return db.$transaction(async (transaction) => {
        const member = await activeLearnerMembership(transaction, identity);
        if (!member) return [];
        const courses = await transaction.course.findMany({
          where: accessibleCourseWhere(identity),
          select: { id: true, title: true, description: true, awardKind: true },
          orderBy: [{ title: "asc" }, { id: "asc" }],
        });
        if (!courses.length) return [];
        const courseIds = courses.map(({ id }) => id);
        const memberScope = { organizationId: identity.organizationId, membershipId: member.id };
        const [activity, pendingTasks, awards] = await Promise.all([
          readLessonActivity(transaction, identity.organizationId, courseIds, [member.id]),
          transaction.taskSubmission.findMany({
            where: { ...memberScope, status: "PENDING", lesson: { module: { courseId: { in: courseIds } } } },
            select: { lessonId: true },
          }),
          transaction.courseAward.findMany({
            where: { ...memberScope, courseId: { in: courseIds } },
            select: { id: true, courseId: true, kind: true },
          }),
        ]);
        const pending = new Set(pendingTasks.map(({ lessonId }) => lessonId));
        const awardsByCourse = new Map(awards.map((award) => [award.courseId, award]));
        return courses.map((course) => {
          const { lessons, completedByMember } = activity.get(course.id)!;
          const completed = completedByMember.get(member.id);
          const nextIndex = lessons.findIndex(({ id }) => !completed?.has(id));
          const nextLesson = nextIndex === -1 ? undefined : lessons[nextIndex];
          return {
            ...course,
            // v1.4.12 (#209): meta op de cursuskaart.
            lessonCount: lessons.length,
            quizCount: lessons.filter(({ type }) => type === "QUIZ").length,
            progress: { completed: completed?.size ?? 0, total: lessons.length },
            nextLesson: nextLesson ? { ...nextLesson, number: nextIndex + 1, waitingForReview: pending.has(nextLesson.id) } : null,
            award: awardsByCourse.get(course.id) ?? null,
          };
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },

    async get(identity: LearnerIdentity, courseId: string) {
      if (!isCourseId(courseId)) return null;
      return db.$transaction(async (transaction) => {
        const member = await activeLearnerMembership(transaction, identity);
        if (!member) return null;
        const record = await readCoursePreviewRecord(
          transaction, identity.organizationId, courseId, accessibleCourseWhere(identity),
        );
        if (!record) return null;
        const activity = await readLessonActivity(transaction, identity.organizationId, [courseId], [member.id]);
        const { lessons, completedByMember } = activity.get(courseId)!;
        const completedLessons = completedByMember.get(member.id) ?? new Set<string>();
        const memberScope = { organizationId: identity.organizationId, membershipId: member.id };
        const [award, pendingTasks, pendingQuizzes] = await Promise.all([
          record.awardKind === null ? null : transaction.courseAward.findUnique({
            where: { courseId_membershipId: { courseId, membershipId: member.id }, organizationId: identity.organizationId },
            select: courseAwardDisplay,
          }),
          // Kademe 2.0 (v1.4.11): lessen die op de leraar wachten (opdracht ingeleverd, open quizantwoord).
          transaction.taskSubmission.findMany({
            where: { ...memberScope, status: "PENDING", lesson: { module: { courseId } } },
            select: { lessonId: true },
          }),
          transaction.quizAttempt.findMany({
            where: { ...memberScope, pendingReview: true, quiz: { lesson: { module: { courseId } } } },
            select: { quiz: { select: { lessonId: true } } },
          }),
        ]);
        const waitingLessons = new Set([
          ...pendingTasks.map(({ lessonId }) => lessonId),
          ...pendingQuizzes.map(({ quiz }) => quiz.lessonId),
        ].filter((id) => !completedLessons.has(id)));
        return {
          ...toCoursePreview(record), awardKind: record.awardKind, award, completedLessons, waitingLessons,
          progress: { completed: completedLessons.size, total: lessons.length },
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },

    async completeLesson(identity: LearnerIdentity, courseId: string, lessonId: string) {
      if (!isCourseId(courseId) || !isCourseId(lessonId)) return false;
      return db.$transaction(async (transaction) => {
        const member = await activeLearnerMembership(transaction, identity);
        if (!member) return false;
        const award = await lockAwardProgress(transaction, identity.organizationId, courseId, member.id);
        const lesson = await transaction.lesson.findFirst({
          where: {
            id: lessonId,
            organizationId: identity.organizationId,
            type: { notIn: ["QUIZ", "TASK"] },
            module: { course: { id: courseId, AND: accessibleCourseWhere(identity) } },
          },
          select: { id: true },
        });
        if (!lesson) return false;
        await transaction.lessonCompletion.createMany({
          data: { organizationId: identity.organizationId, lessonId: lesson.id, membershipId: member.id },
          skipDuplicates: true,
        });
        await issueCourseAward(transaction, award);
        return true;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    },
  };
}
