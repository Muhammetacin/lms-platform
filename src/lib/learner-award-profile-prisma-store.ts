import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { isCourseId } from "./course-core.ts";
import { activeLearnerMembership, type LearnerIdentity } from "./learner-course-prisma-store.ts";

const colleagueNameFields = { employeeName: true, user: { select: { name: true } } } as const;
const photoPresence = { select: { membershipId: true } } as const;
const awardDisplay = { id: true, kind: true, courseTitle: true } as const;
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
        ]);
        return {
          awards,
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

    getLeaderboard(identity: LearnerIdentity) {
      const { organizationId } = identity;
      const awardsScope = { organizationId };
      return db.$transaction(async (transaction) => {
        const viewer = await activeLearnerMembership(transaction, identity);
        if (!viewer) return null;
        const members = await transaction.organizationMembership.findMany({
          where: { organizationId, active: true, role: "MEMBER", courseAwards: { some: awardsScope } },
          select: {
            id: true,
            ...colleagueNameFields,
            courseAwards: { where: awardsScope, select: { kind: true } },
          },
        });
        return {
          viewerId: viewer.id,
          members: members.map((member) => ({
            id: member.id,
            name: displayName(member),
            awards: member.courseAwards,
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
          where: {
            id: membershipId, organizationId, active: true, role: "MEMBER",
            courseAwards: { some: awardsScope },
          },
          select: {
            ...colleagueNameFields,
            courseAwards: {
              where: awardsScope,
              select: awardDisplay,
              orderBy: [...awardOrder],
            },
          },
        });
        return colleague ? {
          name: displayName(colleague),
          awards: colleague.courseAwards,
        } : null;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },
  };
}

function photoPath(membershipId: string) {
  return `/api/learn/profile/photo?member=${membershipId}`;
}
