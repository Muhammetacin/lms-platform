import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { courseAwardDisplay } from "./course-award-prisma-store.ts";
import { isCourseId } from "./course-core.ts";
import { activeLearnerMembership, type LearnerIdentity } from "./learner-course-prisma-store.ts";

const colleagueNameFields = { employeeName: true, user: { select: { name: true } } } as const;
const photoPresence = { select: { membershipId: true } } as const;
const awardOrder = [{ issuedAt: "desc" }, { id: "asc" }] as const;

function displayName(member: { employeeName: string | null; user: { name: string | null } }) {
  return member.employeeName || member.user.name || "Collega";
}

export function createLearnerAwardProfileStore(db: PrismaClient) {
  return {
    getOwn(identity: LearnerIdentity) {
      return db.$transaction(async (transaction) => {
        const member = await activeLearnerMembership(transaction, identity);
        if (!member) return null;
        const [awards, ownProfile] = await Promise.all([
          transaction.courseAward.findMany({
            where: { organizationId: identity.organizationId, membershipId: member.id },
            select: { ...courseAwardDisplay, sharedWithColleagues: true },
            orderBy: [...awardOrder],
          }),
          transaction.organizationMembership.findUniqueOrThrow({
            where: { id: member.id },
            select: { ...colleagueNameFields, profilePhoto: photoPresence },
          }),
        ]);
        return {
          awards,
          photoUrl: ownProfile.profilePhoto ? photoPath(member.id) : undefined,
          name: displayName(ownProfile),
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },

    getLeaderboard(identity: LearnerIdentity) {
      const { organizationId } = identity;
      const shared = { organizationId, sharedWithColleagues: true } as const;
      return db.$transaction(async (transaction) => {
        const viewer = await activeLearnerMembership(transaction, identity);
        if (!viewer) return null;
        const members = await transaction.organizationMembership.findMany({
          where: { organizationId, active: true, role: "MEMBER", courseAwards: { some: shared } },
          select: {
            id: true,
            ...colleagueNameFields,
            profilePhoto: photoPresence,
            courseAwards: { where: shared, select: { kind: true, courseTitle: true }, orderBy: awardOrder.slice() },
          },
        });
        return {
          viewerId: viewer.id,
          members: members.map((member) => ({
            id: member.id,
            name: displayName(member),
            photoUrl: member.profilePhoto ? photoPath(member.id) : undefined,
            awards: member.courseAwards,
          })),
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },

    getShared(identity: LearnerIdentity, membershipId: string) {
      if (!isCourseId(membershipId)) return Promise.resolve(null);
      const organizationId = identity.organizationId;
      const shared = { organizationId, sharedWithColleagues: true };
      return db.$transaction(async (transaction) => {
        if (!await activeLearnerMembership(transaction, identity)) return null;
        const colleague = await transaction.organizationMembership.findFirst({
          where: {
            id: membershipId, organizationId, active: true, role: "MEMBER",
            courseAwards: { some: shared },
          },
          select: {
            ...colleagueNameFields,
            profilePhoto: photoPresence,
            courseAwards: {
              where: shared,
              select: { id: true, kind: true, courseTitle: true, organizationName: true, issuedAt: true },
              orderBy: [...awardOrder],
            },
          },
        });
        return colleague ? {
          name: displayName(colleague),
          photoUrl: colleague.profilePhoto ? photoPath(membershipId) : undefined,
          awards: colleague.courseAwards,
        } : null;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },

    async setSharing(identity: LearnerIdentity, awardId: string, sharedWithColleagues: boolean) {
      if (!isCourseId(awardId)) return false;
      const result = await db.courseAward.updateMany({
        where: {
          id: awardId, organizationId: identity.organizationId,
          membership: { organizationId: identity.organizationId, userId: identity.userId, active: true, role: "MEMBER" },
        },
        data: { sharedWithColleagues },
      });
      return result.count === 1;
    },
  };
}

function photoPath(membershipId: string) {
  return `/api/learn/profile/photo?member=${membershipId}`;
}
