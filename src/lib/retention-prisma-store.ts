import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { recordAuditEvent } from "./audit-event.ts";
import { type RetentionCounts, retentionCutoffs } from "./retention-core.ts";

// LMS-160 (#170): daily cleanup for the approved retention terms. Run through `pnpm db:retention-cleanup`.

const MEMBER_BATCH = 200;

async function countAll(db: PrismaClient, now: Date): Promise<RetentionCounts> {
  const cutoffs = retentionCutoffs(now);
  const expiredMembers = await db.organizationMembership.findMany({
    where: { active: false, deactivatedAt: { lt: cutoffs.inactiveMembers } },
    select: { id: true, userId: true },
  });
  const expiredIds = expiredMembers.map((member) => member.id);
  const deletedAccounts = await db.user.count({
    where: {
      id: { in: [...new Set(expiredMembers.map((member) => member.userId))] },
      platformAdmin: false,
      memberships: { every: { id: { in: expiredIds } } },
    },
  });
  const [feedbackTickets, aiGenerations, aiProposals, sessions, invitations, resetLinks, loginAttempts] = await Promise.all([
    db.feedbackTicket.count({ where: { closedAt: { lt: cutoffs.feedbackTickets } } }),
    db.aiGeneration.count({ where: { createdAt: { lt: cutoffs.aiGenerations } } }),
    db.aiGeneration.count({ where: { AND: [expiredProposals(cutoffs.aiProposals), { createdAt: { gte: cutoffs.aiGenerations } }] } }),
    db.session.count({ where: { expiresAt: { lt: cutoffs.sessions } } }),
    db.employeeInvitation.count({ where: { expiresAt: { lt: cutoffs.invitations } } }),
    db.passwordResetToken.count({ where: { expiresAt: { lt: cutoffs.resetLinks } } }),
    db.loginAttemptBucket.count({ where: { windowEnd: { lt: cutoffs.loginAttempts } } }),
  ]);
  return { inactiveMembers: expiredMembers.length, deletedAccounts, feedbackTickets, aiGenerations, aiProposals, sessions, invitations, resetLinks, loginAttempts };
}

/** Old proposals that were never added and still hold content or still wait for review. */
function expiredProposals(cutoff: Date): Prisma.AiGenerationWhereInput {
  return {
    createdAt: { lt: cutoff },
    status: { not: "APPLIED" },
    OR: [{ output: { not: Prisma.AnyNull } }, { status: { in: ["PENDING", "DRAFT"] } }],
  };
}

class MemberNoLongerExpiredError extends Error {}

/** Deletes one expired membership, and the account when it was the last school; null when it no longer qualifies. */
async function deleteExpiredMember(db: PrismaClient, membershipId: string, cutoff: Date): Promise<{ accountDeleted: boolean } | null> {
  return db.$transaction(async (transaction) => {
    const target = await transaction.organizationMembership.findFirst({
      where: { id: membershipId, active: false, deactivatedAt: { lt: cutoff } },
      select: { id: true, userId: true, organizationId: true },
    });
    if (!target) return null;
    // The audit helper checks the actor's membership, so the event is written before the delete.
    // No person acted; the deleted member is recorded as the subject (actor and target).
    await recordAuditEvent(transaction, target.organizationId, target.userId, "EMPLOYEE_RETENTION_DELETED", target.id);
    // The predicate is repeated so a reactivation in between wins (and rolls the audit event back).
    const deleted = await transaction.organizationMembership.deleteMany({
      where: { id: target.id, active: false, deactivatedAt: { lt: cutoff } },
    });
    if (!deleted.count) throw new MemberNoLongerExpiredError();
    const account = await transaction.user.deleteMany({
      where: { id: target.userId, platformAdmin: false, memberships: { none: {} } },
    });
    return { accountDeleted: account.count > 0 };
  }).catch((error: unknown) => {
    if (error instanceof MemberNoLongerExpiredError) return null;
    throw error;
  });
}

export async function runRetentionCleanup(db: PrismaClient, now: Date, options: { dryRun: boolean }): Promise<RetentionCounts> {
  if (options.dryRun) return countAll(db, now);
  const cutoffs = retentionCutoffs(now);

  let inactiveMembers = 0;
  let deletedAccounts = 0;
  for (;;) {
    const batch = await db.organizationMembership.findMany({
      where: { active: false, deactivatedAt: { lt: cutoffs.inactiveMembers } },
      select: { id: true },
      orderBy: { deactivatedAt: "asc" },
      take: MEMBER_BATCH,
    });
    if (!batch.length) break;
    let progressed = false;
    for (const { id } of batch) {
      const result = await deleteExpiredMember(db, id, cutoffs.inactiveMembers);
      if (!result) continue;
      progressed = true;
      inactiveMembers += 1;
      if (result.accountDeleted) deletedAccounts += 1;
    }
    if (!progressed) break;
  }

  const feedbackTickets = (await db.feedbackTicket.deleteMany({ where: { closedAt: { lt: cutoffs.feedbackTickets } } })).count;
  const aiGenerations = (await db.aiGeneration.deleteMany({ where: { createdAt: { lt: cutoffs.aiGenerations } } })).count;
  // The log line (who, when, tokens, cost) stays for the full year; only the proposal's content goes.
  const aiProposals = await db.$transaction(async (transaction) => {
    const ids = (await transaction.aiGeneration.findMany({ where: expiredProposals(cutoffs.aiProposals), select: { id: true } }))
      .map(({ id }) => id);
    if (ids.length === 0) return 0;
    // A proposal still waiting for review becomes "weggegooid"; a failed attempt keeps its status for the log.
    await transaction.aiGeneration.updateMany({ where: { id: { in: ids }, status: { in: ["PENDING", "DRAFT"] } }, data: { status: "DISCARDED" } });
    await transaction.aiGeneration.updateMany({ where: { id: { in: ids } }, data: { output: Prisma.DbNull } });
    return ids.length;
  });
  await db.trustedDevice.deleteMany({ where: { expiresAt: { lt: cutoffs.sessions } } });
  const sessions = (await db.session.deleteMany({ where: { expiresAt: { lt: cutoffs.sessions } } })).count;
  const invitations = (await db.employeeInvitation.deleteMany({ where: { expiresAt: { lt: cutoffs.invitations } } })).count;
  const resetLinks = (await db.passwordResetToken.deleteMany({ where: { expiresAt: { lt: cutoffs.resetLinks } } })).count;
  const loginAttempts = (await db.loginAttemptBucket.deleteMany({ where: { windowEnd: { lt: cutoffs.loginAttempts } } })).count;
  return { inactiveMembers, deletedAccounts, feedbackTickets, aiGenerations, aiProposals, sessions, invitations, resetLinks, loginAttempts };
}
