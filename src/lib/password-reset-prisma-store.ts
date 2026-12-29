import { recordAuditEvent } from "./audit-event.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { resetStatus, type PasswordResetStore } from "./password-reset-core.ts";

const activeSchool = { active: true, organization: { archivedAt: null, inactiveAt: null } } as const;

/** Roles a school role may send a reset link to (LMS-152): never to the directeur, who resets themselves. */
const resettableRoles: Record<string, string[]> = {
  OWNER: ["MEMBER", "COACH", "ADMIN"],
  ADMIN: ["MEMBER", "COACH"],
};

export function createPrismaPasswordResetStore(db: PrismaClient): PasswordResetStore {
  return {
    async findTargetByEmail(email) {
      const user = await db.user.findFirst({
        where: {
          email: { equals: email, mode: "insensitive" },
          passwordCredential: { isNot: null },
          OR: [{ platformAdmin: true }, { memberships: { some: activeSchool } }],
        },
        select: { id: true, email: true },
      });
      return user && { userId: user.id, email: user.email };
    },

    async findTargetByMembership(organizationId, membershipId, actorRole) {
      const membership = await db.organizationMembership.findFirst({
        where: { id: membershipId, organizationId },
        select: { role: true, active: true, user: { select: { id: true, email: true, platformAdmin: true, passwordCredential: { select: { id: true } } } } },
      });
      if (!membership) return "not_found";
      if (!(resettableRoles[actorRole] ?? []).includes(membership.role) || membership.user.platformAdmin) return "forbidden";
      if (!membership.active || !membership.user.passwordCredential) return "unavailable";
      return { userId: membership.user.id, email: membership.user.email };
    },

    async createToken(userId, tokenHash, expiresAt, now) {
      await db.$transaction([
        db.passwordResetToken.updateMany({ where: { userId, consumedAt: null }, data: { consumedAt: now } }),
        db.passwordResetToken.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } } }),
        db.passwordResetToken.create({ data: { userId, tokenHash, expiresAt } }),
      ]);
    },

    async removeToken(tokenHash) {
      await db.passwordResetToken.deleteMany({ where: { tokenHash } });
    },

    async findToken(tokenHash) {
      return db.passwordResetToken.findUnique({ where: { tokenHash }, select: { expiresAt: true, consumedAt: true } });
    },

    async complete(tokenHash, passwordHash, now) {
      return db.$transaction(async (transaction) => {
        const token = await transaction.passwordResetToken.findUnique({ where: { tokenHash }, select: { userId: true, expiresAt: true, consumedAt: true } });
        const status = resetStatus(token, now);
        if (!token || status !== "valid") return status;
        // The consumedAt guard makes a second, concurrent use of the same link lose.
        const consumed = await transaction.passwordResetToken.updateMany({
          where: { tokenHash, consumedAt: null, expiresAt: { gt: now } },
          data: { consumedAt: now },
        });
        if (consumed.count !== 1) return "used";
        await transaction.passwordCredential.upsert({
          where: { userId: token.userId },
          update: { passwordHash },
          create: { userId: token.userId, passwordHash },
        });
        await transaction.session.deleteMany({ where: { userId: token.userId } });
        await transaction.trustedDevice.deleteMany({ where: { userId: token.userId } });
        await transaction.passwordResetToken.updateMany({ where: { userId: token.userId, consumedAt: null }, data: { consumedAt: now } });
        const memberships = await transaction.organizationMembership.findMany({ where: { userId: token.userId, active: true }, select: { id: true, organizationId: true } });
        for (const membership of memberships) {
          await recordAuditEvent(transaction, membership.organizationId, token.userId, "PASSWORD_RESET_COMPLETED", membership.id);
        }
        return "valid";
      });
    },

    async recordSent(organizationId, actorUserId, membershipId) {
      await db.$transaction(async (transaction) => {
        await recordAuditEvent(transaction, organizationId, actorUserId, "PASSWORD_RESET_SENT", membershipId);
      });
    },
  };
}
