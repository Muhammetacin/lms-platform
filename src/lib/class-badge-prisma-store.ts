import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { recordAuditEvent } from "./audit-event.ts";
import type {
  ClassBadge, ClassBadgeInput, ClassBadgeStore, LearnerClassBadge,
} from "./class-badge-core.ts";

const badgeSelect = {
  id: true, titleNl: true, titleTr: true, descriptionNl: true, descriptionTr: true, icon: true, grade: true,
  _count: { select: { awards: { where: { revokedAt: null } } } },
} as const;

type BadgeRow = Prisma.ClassBadgeGetPayload<{ select: typeof badgeSelect }>;

function toBadge({ _count, ...badge }: BadgeRow): ClassBadge {
  return { ...badge, activeAwards: _count.awards };
}

function memberName(member: { employeeName: string | null; user: { name: string | null; email: string } }) {
  return member.employeeName || member.user.name || member.user.email;
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

async function userNames(transaction: Prisma.TransactionClient, userIds: string[]) {
  const users = await transaction.user.findMany({
    where: { id: { in: [...new Set(userIds)] } },
    select: { id: true, name: true, email: true },
  });
  return new Map(users.map((user) => [user.id, user.name || user.email]));
}

/** Locks a badge row of the organization so that grants and deletes of one badge run one after another. */
async function lockBadge(transaction: Prisma.TransactionClient, organizationId: string, badgeId: string) {
  const rows = await transaction.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "ClassBadge" WHERE "id" = ${badgeId}::uuid AND "organizationId" = ${organizationId}::uuid FOR UPDATE`;
  return rows.length === 1;
}

export function createPrismaClassBadgeStore(db: PrismaClient): ClassBadgeStore {
  async function save(organizationId: string, userId: string, badgeId: string | null, input: ClassBadgeInput) {
    try {
      return await db.$transaction(async (transaction) => {
        if (badgeId && !await lockBadge(transaction, organizationId, badgeId)) return { kind: "not_found" as const };
        const row = badgeId
          ? await transaction.classBadge.update({ where: { id: badgeId }, data: input, select: badgeSelect })
          : await transaction.classBadge.create({ data: { ...input, organizationId, createdById: userId }, select: badgeSelect });
        await recordAuditEvent(transaction, organizationId, userId, badgeId ? "CLASS_BADGE_UPDATED" : "CLASS_BADGE_CREATED", row.id);
        return { kind: "saved" as const, badge: toBadge(row) };
      });
    } catch (error) {
      if (isUniqueViolation(error)) return { kind: "duplicate_title" as const };
      throw error;
    }
  }

  return {
    async list(organizationId) {
      const rows = await db.classBadge.findMany({ where: { organizationId }, select: badgeSelect, orderBy: [{ titleNl: "asc" }, { id: "asc" }] });
      return rows.map(toBadge);
    },

    async detail(organizationId, badgeId) {
      return db.$transaction(async (transaction) => {
        const row = await transaction.classBadge.findFirst({ where: { id: badgeId, organizationId }, select: badgeSelect });
        if (!row) return null;
        const [awards, members, teams] = await Promise.all([
          transaction.classBadgeAward.findMany({
            where: { organizationId, badgeId, revokedAt: null },
            select: {
              id: true, membershipId: true, note: true, awardedAt: true, awardedById: true,
              membership: { select: { employeeName: true, user: { select: { name: true, email: true } } } },
            },
            orderBy: [{ awardedAt: "desc" }, { id: "asc" }],
          }),
          transaction.organizationMembership.findMany({
            where: { organizationId, active: true, role: "MEMBER" },
            select: {
              id: true, employeeName: true, user: { select: { name: true, email: true } },
              teamMemberships: { where: { organizationId }, select: { teamId: true } },
            },
          }),
          transaction.team.findMany({ where: { organizationId }, select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }] }),
        ]);
        const names = await userNames(transaction, awards.map(({ awardedById }) => awardedById));
        const learners = members
          .map((member) => ({ membershipId: member.id, name: memberName(member), teamIds: member.teamMemberships.map(({ teamId }) => teamId) }))
          .sort((a, b) => a.name.localeCompare(b.name, "nl") || a.membershipId.localeCompare(b.membershipId));
        return {
          badge: toBadge(row),
          holders: awards.map((award) => ({
            awardId: award.id,
            membershipId: award.membershipId,
            name: memberName(award.membership),
            note: award.note,
            awardedAt: award.awardedAt,
            awardedByName: names.get(award.awardedById) ?? null,
          })),
          learners,
          teams,
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },

    create: (organizationId, userId, input) => save(organizationId, userId, null, input),
    update: (organizationId, userId, badgeId, input) => save(organizationId, userId, badgeId, input),

    async delete(organizationId, userId, badgeId) {
      return db.$transaction(async (transaction) => {
        if (!await lockBadge(transaction, organizationId, badgeId)) return "not_found";
        if (await transaction.classBadgeAward.count({ where: { organizationId, badgeId } }) > 0) return "has_awards";
        await transaction.classBadge.delete({ where: { id: badgeId } });
        await recordAuditEvent(transaction, organizationId, userId, "CLASS_BADGE_DELETED", badgeId);
        return "deleted";
      });
    },

    async award(organizationId, userId, badgeId, membershipIds, note) {
      return db.$transaction(async (transaction) => {
        if (!await lockBadge(transaction, organizationId, badgeId)) return { kind: "not_found" };
        const learners = await transaction.organizationMembership.count({
          where: { organizationId, active: true, role: "MEMBER", id: { in: membershipIds } },
        });
        if (learners !== membershipIds.length) return { kind: "invalid_learners" };
        const held = await transaction.classBadgeAward.findMany({
          where: { organizationId, badgeId, revokedAt: null, membershipId: { in: membershipIds } },
          select: { membershipId: true },
        });
        const heldIds = new Set(held.map(({ membershipId }) => membershipId));
        const now = new Date();
        const fresh = membershipIds.filter((id) => !heldIds.has(id));
        for (const membershipId of fresh) {
          const award = await transaction.classBadgeAward.create({
            data: { organizationId, badgeId, membershipId, awardedById: userId, note, awardedAt: now, approvedAt: now },
            select: { id: true },
          });
          await recordAuditEvent(transaction, organizationId, userId, "CLASS_BADGE_AWARDED", award.id, membershipId);
        }
        return { kind: "awarded", awarded: fresh.length, alreadyHeld: heldIds.size };
      });
    },

    async revoke(organizationId, userId, badgeId, awardId) {
      return db.$transaction(async (transaction) => {
        const updated = await transaction.classBadgeAward.updateMany({
          where: { id: awardId, badgeId, organizationId, revokedAt: null },
          data: { revokedAt: new Date(), revokedById: userId },
        });
        if (updated.count !== 1) return "not_found";
        await recordAuditEvent(transaction, organizationId, userId, "CLASS_BADGE_REVOKED", awardId);
        return "revoked";
      });
    },
  };
}

/** Active class badges of one learner, newest first, for the own and shared profile. */
export async function readLearnerClassBadges(
  transaction: Prisma.TransactionClient,
  organizationId: string,
  membershipId: string,
): Promise<LearnerClassBadge[]> {
  const awards = await transaction.classBadgeAward.findMany({
    where: { organizationId, membershipId, revokedAt: null },
    select: {
      id: true, note: true, awardedAt: true, awardedById: true,
      badge: { select: { titleNl: true, titleTr: true, descriptionNl: true, descriptionTr: true, icon: true, grade: true } },
    },
    orderBy: [{ awardedAt: "desc" }, { id: "asc" }],
  });
  const names = await userNames(transaction, awards.map(({ awardedById }) => awardedById));
  return awards.map((award) => ({
    id: award.id,
    ...award.badge,
    note: award.note,
    awardedAt: award.awardedAt,
    awardedByName: names.get(award.awardedById) ?? null,
  }));
}
