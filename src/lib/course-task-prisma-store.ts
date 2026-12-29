import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { accessibleCourseWhere, activeLearnerMembership, type LearnerIdentity } from "./learner-course-prisma-store.ts";
import { validTaskAddress, type TaskAddress, type TaskReview } from "./course-task-core.ts";
import { issueCourseAward, lockAwardProgress } from "./course-award-prisma-store.ts";
import { isCourseId } from "./course-core.ts";
import { ownClassMemberWhere } from "./team-scope.ts";

function publishedTask(organizationId: string, { courseId, lessonId }: TaskAddress): Prisma.LessonWhereInput {
  return { id: lessonId, organizationId, type: "TASK", module: { course: { id: courseId, organizationId, status: "PUBLISHED" } } };
}

const attemptFields = { id: true, text: true, status: true, feedback: true, createdAt: true } as const;

/** Met `ownUserId` worden alleen inzendingen uit de klassen van die gebruiker nagekeken (team-scope.ts). */
export function createCourseTaskStore(db: PrismaClient, ownUserId?: string) {
  return {
    async getForLearner(identity: LearnerIdentity, address: TaskAddress) {
      if (!validTaskAddress(address)) return null;
      return db.$transaction(async (transaction) => {
        const member = await activeLearnerMembership(transaction, identity);
        if (!member) return null;
        const task = await transaction.lesson.findFirst({
          where: { ...publishedTask(identity.organizationId, address), AND: { module: { course: accessibleCourseWhere(identity) } } },
          select: {
            title: true,
            textContent: true,
            taskSubmissions: {
              where: { membershipId: member.id, organizationId: identity.organizationId },
              orderBy: [{ status: "asc" }, { createdAt: "desc" }, { id: "desc" }],
              select: { ...attemptFields, reviewerId: true, reviewedAt: true },
            },
          },
        });
        if (!task) return null;
        // Kademe 2.0 (v1.4.11): de naam van de leraar die nakeek, bij de feedback.
        const reviewerIds = [...new Set(task.taskSubmissions.flatMap(({ reviewerId }) => reviewerId ? [reviewerId] : []))];
        const reviewers = reviewerIds.length === 0 ? [] : await transaction.organizationMembership.findMany({
          where: { organizationId: identity.organizationId, userId: { in: reviewerIds } },
          select: { userId: true, employeeName: true, user: { select: { name: true } } },
        });
        const names = new Map(reviewers.map((reviewer) => [reviewer.userId, reviewer.employeeName || reviewer.user.name || null]));
        return {
          ...task,
          taskSubmissions: task.taskSubmissions.map(({ reviewerId, ...attempt }) => ({ ...attempt, reviewerName: reviewerId ? names.get(reviewerId) ?? null : null })),
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },

    async submit(identity: LearnerIdentity, address: TaskAddress, submission: { requestId: string; text: string }) {
      if (!validTaskAddress(address)) return "missing";
      return db.$transaction(async (transaction) => {
        const member = await activeLearnerMembership(transaction, identity);
        if (!member) return "missing";
        const lesson = await transaction.lesson.findFirst({
          where: { ...publishedTask(identity.organizationId, address), AND: { module: { course: accessibleCourseWhere(identity) } } },
          select: { id: true },
        });
        if (!lesson) return "missing";
        const key = { lessonId: lesson.id, membershipId: member.id, requestId: submission.requestId };
        await transaction.taskSubmission.createMany({
          data: { ...key, text: submission.text, organizationId: identity.organizationId },
          skipDuplicates: true,
        });
        const saved = await transaction.taskSubmission.findUnique({
          where: { lessonId_membershipId_requestId: key, organizationId: identity.organizationId },
          select: { text: true },
        });
        return saved?.text === submission.text ? "saved" : "conflict";
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    },

    async getForReview(organizationId: string, address: TaskAddress) {
      if (!validTaskAddress(address)) return null;
      return db.lesson.findFirst({
        where: publishedTask(organizationId, address),
        select: {
          title: true,
          textContent: true,
          taskCriteria: true,
          taskSubmissions: {
            where: { organizationId, membership: ownClassMemberWhere(ownUserId) },
            orderBy: [{ status: "asc" }, { createdAt: "desc" }, { id: "desc" }],
            select: {
              ...attemptFields,
              membership: { select: { user: { select: { name: true, email: true } } } },
            },
          },
        },
      });
    },

    async review(organizationId: string, reviewerId: string, address: TaskAddress, submissionId: string, review: TaskReview) {
      if (!validTaskAddress(address) || !isCourseId(submissionId)) return "missing";
      return db.$transaction(async (transaction) => {
        const scope = { id: submissionId, organizationId, lesson: publishedTask(organizationId, address), membership: ownClassMemberWhere(ownUserId) };
        const submission = await transaction.taskSubmission.findFirst({
          where: scope,
          select: { membershipId: true },
        });
        if (!submission) return "missing";
        const award = review.status === "APPROVED"
          ? await lockAwardProgress(transaction, organizationId, address.courseId, submission.membershipId)
          : null;
        const result = await transaction.taskSubmission.updateMany({
          where: { ...scope, status: "PENDING" },
          data: { ...review, reviewedAt: new Date(), reviewerId },
        });
        if (result.count) {
          await issueCourseAward(transaction, award);
          return "saved";
        }
        const saved = await transaction.taskSubmission.findFirst({
          where: scope,
          select: { status: true, feedback: true, reviewerId: true },
        });
        if (!saved) return "missing";
        return saved.status === review.status && saved.feedback === review.feedback && saved.reviewerId === reviewerId
          ? "saved" : "conflict";
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    },
  };
}
