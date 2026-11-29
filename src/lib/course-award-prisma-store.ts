import type { CourseAwardKind, Prisma, PrismaClient } from "../generated/prisma/client.ts";
import { lockCourseStructure } from "./course-structure-lock.ts";
import { readLessonActivity } from "./learning-progress-prisma-store.ts";

export const courseAwardDisplay = {
  id: true,
  kind: true,
  courseTitle: true,
  organizationName: true,
  recipientName: true,
  issuedAt: true,
} as const;

type PendingAward = {
  organizationId: string;
  courseId: string;
  membershipId: string;
  kind: CourseAwardKind;
  courseTitle: string;
  organizationName: string;
  recipientName: string;
};

export async function setCourseAwardKind(db: PrismaClient, organizationId: string, courseId: string, awardKind: CourseAwardKind | null) {
  return db.$transaction(async (transaction) => {
    const course = await lockCourseStructure(transaction, organizationId, courseId);
    if (!course) return "missing";
    if (course.status !== "DRAFT") return "locked";
    await transaction.course.update({
      where: { id_organizationId: { id: courseId, organizationId } },
      data: { awardKind },
    });
    return "saved";
  });
}

/** Serialize all progress writes that can issue an award for this membership. */
export async function lockAwardProgress(transaction: Prisma.TransactionClient, organizationId: string, courseId: string, membershipId: string) {
  const [award] = await transaction.$queryRaw<PendingAward[]>`
    SELECT course."organizationId", course.id AS "courseId", member.id AS "membershipId", course."awardKind" AS kind,
      course.title AS "courseTitle", organization.name AS "organizationName",
      COALESCE(member."employeeName", account.name, account.email) AS "recipientName"
    FROM "Course" course
    JOIN "Organization" organization ON organization.id = course."organizationId"
    JOIN "OrganizationMembership" member ON member."organizationId" = course."organizationId"
    JOIN "User" account ON account.id = member."userId"
    WHERE course.id = ${courseId}::uuid AND course."organizationId" = ${organizationId}::uuid
      AND member.id = ${membershipId}::uuid AND course.status = 'PUBLISHED' AND course."awardKind" IS NOT NULL
    FOR NO KEY UPDATE OF member
  `;
  return award ?? null;
}

/** Called within the same transaction as the progress write, after acquiring the membership lock. */
export async function issueCourseAward(transaction: Prisma.TransactionClient, award: PendingAward | null) {
  if (!award) return;
  const { organizationId, courseId, membershipId } = award;
  if (await transaction.courseAward.findUnique({
    where: { courseId_membershipId: { courseId, membershipId }, organizationId },
    select: { id: true },
  })) return;

  const activity = await readLessonActivity(transaction, organizationId, [courseId], [membershipId]);
  const progress = activity.get(courseId);
  if (!progress || progress.lessons.length === 0 || progress.completedByMember.get(membershipId)?.size !== progress.lessons.length) return;

  await transaction.courseAward.createMany({ data: award, skipDuplicates: true });
}
