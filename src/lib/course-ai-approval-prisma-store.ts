import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
import type { CourseAiApprovalStore } from "./course-ai-approval-core.ts";
import { lockCourseStructure } from "./course-structure-lock.ts";

/** Marks a course as containing AI content and withdraws any earlier approval. */
export async function markCourseAiContent(transaction: Prisma.TransactionClient, organizationId: string, courseId: string) {
  await transaction.course.updateMany({
    where: { id: courseId, organizationId },
    data: { aiContent: true, aiApprovedAt: null, aiApprovedById: null },
  });
}

export function createPrismaCourseAiApprovalStore(db: PrismaClient): CourseAiApprovalStore {
  return {
    async get(organizationId, courseId) {
      const course = await db.course.findFirst({
        where: { id: courseId, organizationId },
        select: { aiContent: true, aiApprovedAt: true, aiApprovedById: true },
      });
      if (!course) return null;
      const approver = course.aiApprovedById
        ? await db.user.findUnique({ where: { id: course.aiApprovedById }, select: { name: true, email: true } })
        : null;
      return {
        aiContent: course.aiContent,
        approvedAt: course.aiApprovedAt,
        approvedByName: approver ? approver.name || approver.email : null,
      };
    },

    async set(organizationId, courseId, userId, approve) {
      return db.$transaction(async (transaction) => {
        const locked = await lockCourseStructure(transaction, organizationId, courseId);
        if (!locked) return "course_not_found";
        if (locked.status !== "DRAFT") return "published_course_structure_locked";
        const updated = await transaction.course.updateMany({
          where: { id: courseId, organizationId, aiContent: true },
          data: approve ? { aiApprovedAt: new Date(), aiApprovedById: userId } : { aiApprovedAt: null, aiApprovedById: null },
        });
        return updated.count === 1 ? "changed" : "no_ai_content";
      });
    },
  };
}
