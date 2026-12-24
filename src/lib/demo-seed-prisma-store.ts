import type { PrismaClient } from "../generated/prisma/client.ts";
import { DemoSeedError, type DemoPlan } from "./demo-seed-core.ts";
import { demoSchools } from "./demo-seed-schools.ts";

export type DemoSeedSummary = {
  replaced: boolean;
  accounts: number;
  classes: number;
  courses: number;
  lessons: number;
  attempts: number;
  submissions: number;
  awards: number;
  classBadgeAwards: number;
  classSessions: number;
};

/**
 * Replaces one demo school with the plan in one transaction: the old demo school (found by its slug) is deleted
 * with everything in it, demo accounts are reused by e-mail address and get the given password.
 * Refuses when a demo address belongs to an account that is also a member of another school.
 */
export async function writeDemoSchool(db: PrismaClient, plan: DemoPlan, passwordHash: string): Promise<DemoSeedSummary> {
  const emails = plan.users.map(({ email }) => email);
  const school = demoSchools.find(({ slug }) => slug === plan.organization.slug);
  if (!school || emails.some((email) => !email.endsWith(`@${school.emailDomain}`))) {
    throw new DemoSeedError("The demo plan may only hold a demo school and its demo addresses.");
  }

  return db.$transaction(async (transaction) => {
    const existing = await transaction.organization.findUnique({ where: { slug: school.slug }, select: { id: true } });
    const foreign = await transaction.organizationMembership.findFirst({
      where: { user: { email: { in: emails } }, ...(existing ? { organizationId: { not: existing.id } } : {}) },
      select: { user: { select: { email: true } } },
    });
    if (foreign) throw new DemoSeedError(`${foreign.user.email} is also a member of another school; the demo seed leaves it alone.`);
    if (existing) await transaction.organization.delete({ where: { id: existing.id } });

    const users = await transaction.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true } });
    const userIdByEmail = new Map(users.map(({ email, id }) => [email, id]));
    const missing = plan.users.filter(({ email }) => !userIdByEmail.has(email));
    await transaction.user.createMany({ data: missing });
    for (const user of plan.users) {
      const id = userIdByEmail.get(user.email);
      if (id) await transaction.user.update({ where: { id }, data: { name: user.name } });
    }
    // Plan ids for accounts that already existed are swapped for the stored ids.
    const userId = (planned: string) => {
      const email = plan.users.find(({ id }) => id === planned)?.email;
      return (email && userIdByEmail.get(email)) ?? planned;
    };
    const allUserIds = plan.users.map(({ id }) => userId(id));
    await transaction.passwordCredential.deleteMany({ where: { userId: { in: allUserIds } } });
    await transaction.passwordCredential.createMany({ data: allUserIds.map((id) => ({ userId: id, passwordHash })) });
    await transaction.session.deleteMany({ where: { userId: { in: allUserIds } } });

    const swap = <T extends { reviewedById?: string | null; reviewerId?: string | null }>(row: T): T => ({
      ...row,
      ...(row.reviewedById ? { reviewedById: userId(row.reviewedById) } : {}),
      ...(row.reviewerId ? { reviewerId: userId(row.reviewerId) } : {}),
    });

    await transaction.organization.create({ data: plan.organization });
    await transaction.organizationMembership.createMany({ data: plan.memberships.map((row) => ({ ...row, userId: userId(row.userId) })) });
    await transaction.team.createMany({ data: plan.teams });
    await transaction.teamMembership.createMany({ data: plan.teamMemberships });
    await transaction.course.createMany({ data: plan.courses });
    await transaction.courseModule.createMany({ data: plan.modules });
    await transaction.lesson.createMany({ data: plan.lessons });
    await transaction.quiz.createMany({ data: plan.quizzes });
    await transaction.quizQuestion.createMany({ data: plan.questions });
    await transaction.courseTeamAssignment.createMany({ data: plan.teamAssignments });
    await transaction.courseEnrollment.createMany({ data: plan.enrollments });
    await transaction.lessonCompletion.createMany({ data: plan.completions });
    await transaction.quizAttempt.createMany({ data: plan.attempts.map(swap) });
    await transaction.taskSubmission.createMany({ data: plan.submissions.map(swap) });
    await transaction.courseAward.createMany({ data: plan.awards });
    await transaction.classBadge.createMany({ data: plan.classBadges.map((row) => ({ ...row, createdById: userId(row.createdById) })) });
    await transaction.classBadgeAward.createMany({ data: plan.classBadgeAwards.map((row) => ({ ...row, awardedById: userId(row.awardedById) })) });
    await transaction.classSession.createMany({ data: plan.classSessions.map((row) => ({ ...row, createdById: userId(row.createdById) })) });
    await transaction.classAttendance.createMany({ data: plan.classAttendance.map((row) => ({ ...row, recordedById: userId(row.recordedById) })) });
    await transaction.feedbackTicket.createMany({ data: plan.feedbackTickets.map((row) => ({ ...row, authorUserId: row.authorUserId ? userId(row.authorUserId) : null })) });
    await transaction.feedbackComment.createMany({ data: plan.feedbackComments.map((row) => ({ ...row, authorUserId: row.authorUserId ? userId(row.authorUserId) : null })) });
    await transaction.auditEvent.createMany({ data: plan.auditEvents.map((row) => ({ ...row, actorUserId: userId(row.actorUserId) })) });

    return {
      replaced: Boolean(existing),
      accounts: plan.users.length,
      classes: plan.teams.length,
      courses: plan.courses.length,
      lessons: plan.lessons.length,
      attempts: plan.attempts.length,
      submissions: plan.submissions.length,
      awards: plan.awards.length,
      classBadgeAwards: plan.classBadgeAwards.length,
      classSessions: plan.classSessions.length,
    };
  }, { timeout: 60_000, maxWait: 10_000 });
}
