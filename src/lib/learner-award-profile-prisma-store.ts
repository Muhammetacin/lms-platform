import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { readLearnerClassBadges } from "./class-badge-prisma-store.ts";
import { isCourseId } from "./course-core.ts";
import { activeLearnerMembership, type LearnerIdentity } from "./learner-course-prisma-store.ts";
import { readMemberStats, readMemberXp, type MemberStats } from "./learner-xp-prisma-store.ts";

const colleagueNameFields = { employeeName: true, user: { select: { name: true } } } as const;
const photoPresence = { select: { membershipId: true } } as const;
const awardDisplay = { id: true, kind: true, courseTitle: true } as const;
const awardOrder = [{ issuedAt: "desc" }, { id: "asc" }] as const;

function withTiers<T extends { id: string }>(awards: T[], stats: MemberStats | undefined) {
  return awards.map((award) => ({ ...award, tier: stats?.awardTiers.get(award.id) ?? null }));
}

function displayName(member: { employeeName: string | null; user: { name: string | null } }) {
  return member.employeeName || member.user.name || "Collega";
}

export function createLearnerAwardProfileStore(db: PrismaClient) {
  return {
    getOwn(identity: LearnerIdentity) {
      return db.$transaction(async (transaction) => {
        const member = await activeLearnerMembership(transaction, identity);
        if (!member) return null;
        const [awards, ownProfile, [stats], classBadges] = await Promise.all([
          transaction.courseAward.findMany({
            where: { organizationId: identity.organizationId, membershipId: member.id },
            select: awardDisplay,
            orderBy: [...awardOrder],
          }),
          transaction.organizationMembership.findUniqueOrThrow({
            where: { id: member.id },
            select: {
              employeeName: true,
              user: { select: { name: true, email: true } },
              jobTitle: true, department: true, phone: true, employeeNumber: true,
              profilePhoto: photoPresence,
            },
          }),
          readMemberStats(transaction, identity.organizationId, { membershipId: member.id }),
          readLearnerClassBadges(transaction, identity.organizationId, member.id),
        ]);
        return {
          awards: withTiers(awards, stats),
          classBadges,
          xp: stats?.xp ?? 0,
          trophies: stats?.trophies ?? [],
          photoUrl: ownProfile.profilePhoto ? photoPath(member.id) : undefined,
          name: displayName(ownProfile),
          email: ownProfile.user.email,
          jobTitle: ownProfile.jobTitle,
          department: ownProfile.department,
          phone: ownProfile.phone,
          employeeNumber: ownProfile.employeeNumber,
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },

    getLeaderboard(identity: LearnerIdentity, now?: Date) {
      const { organizationId } = identity;
      return db.$transaction(async (transaction) => {
        const viewer = await activeLearnerMembership(transaction, identity);
        if (!viewer) return null;
        const xp = await readMemberXp(transaction, organizationId, { now });
        const members = await transaction.organizationMembership.findMany({
          where: { organizationId, id: { in: xp.map(({ membershipId }) => membershipId) } },
          select: { id: true, ...colleagueNameFields },
        });
        const names = new Map(members.map((member) => [member.id, displayName(member)]));
        return {
          viewerId: viewer.id,
          members: xp.map((entry) => ({
            id: entry.membershipId,
            name: names.get(entry.membershipId) ?? "Collega",
            xp: entry.xp,
            weekXp: entry.weekXp,
          })),
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },

    getShared(identity: LearnerIdentity, membershipId: string) {
      if (!isCourseId(membershipId)) return Promise.resolve(null);
      const organizationId = identity.organizationId;
      const awardsScope = { organizationId };
      return db.$transaction(async (transaction) => {
        if (!await activeLearnerMembership(transaction, identity)) return null;
        const colleague = await transaction.organizationMembership.findFirst({
          where: { id: membershipId, organizationId, active: true, role: "MEMBER" },
          select: {
            ...colleagueNameFields,
            courseAwards: {
              where: awardsScope,
              select: awardDisplay,
              orderBy: [...awardOrder],
            },
          },
        });
        if (!colleague) return null;
        const [[stats], classBadges] = await Promise.all([
          readMemberStats(transaction, organizationId, { membershipId }),
          readLearnerClassBadges(transaction, organizationId, membershipId),
        ]);
        if (colleague.courseAwards.length === 0 && !stats?.xp) return null;
        return {
          name: displayName(colleague),
          awards: withTiers(colleague.courseAwards, stats),
          classBadges,
          xp: stats?.xp ?? 0,
          trophies: stats?.trophies ?? [],
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },
  };
}

function photoPath(membershipId: string) {
  return `/api/learn/profile/photo?member=${membershipId}`;
}
