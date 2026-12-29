import { recordAuditEvent } from "./audit-event.ts";
import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import type { CourseAssignmentEntry, CourseAssignmentStore } from "./course-assignment-core.ts";
import { ownClassMemberWhere, ownTeamWhere } from "./team-scope.ts";

const memberSelect = {
  id: true,
  employeeName: true,
  active: true,
  role: true,
  user: { select: { name: true, email: true } },
} satisfies Prisma.OrganizationMembershipSelect;

type Member = Prisma.OrganizationMembershipGetPayload<{ select: typeof memberSelect }>;

function memberEntry(member: Member): CourseAssignmentEntry {
  return {
    type: "member",
    targetId: member.id,
    name: member.employeeName?.trim() || member.user.name?.trim() || member.user.email,
    email: member.user.email,
    active: member.active && member.role === "MEMBER",
  };
}

/** v1.4.22: active learners per class, for the class checkboxes on the Toewijzingen page. */
const teamSelect = {
  id: true,
  name: true,
  _count: { select: { memberships: { where: { membership: { active: true, role: "MEMBER" } } } } },
} satisfies Prisma.TeamSelect;

function teamEntry(team: Prisma.TeamGetPayload<{ select: typeof teamSelect }>): CourseAssignmentEntry {
  return { type: "team", targetId: team.id, name: team.name, active: true, learnerCount: team._count.memberships };
}

/** Met `ownUserId` alleen de klassen van die gebruiker en de leerlingen daarin (team-scope.ts). */
export function createPrismaCourseAssignmentStore(db: PrismaClient, ownUserId?: string): CourseAssignmentStore {
  const ownTeam = ownTeamWhere(ownUserId);
  const ownMember = ownClassMemberWhere(ownUserId);
  return {
    async courseStatus(organizationId, courseId) {
      const course = await db.course.findUnique({
        where: { id_organizationId: { id: courseId, organizationId } },
        select: { status: true },
      });
      return course?.status ?? null;
    },

    async list(organizationId, courseId) {
      const where = { organizationId, courseId };
      const [members, teams] = await Promise.all([
        db.courseMemberAssignment.findMany({
          where: { ...where, membership: ownMember },
          orderBy: [{ createdAt: "asc" }, { membershipId: "asc" }],
          select: { membership: { select: memberSelect } },
        }),
        db.courseTeamAssignment.findMany({
          where: { ...where, team: ownTeam },
          orderBy: [{ team: { name: "asc" } }, { teamId: "asc" }],
          select: { team: { select: teamSelect } },
        }),
      ]);
      return [...members.map(({ membership }) => memberEntry(membership)), ...teams.map(({ team }) => teamEntry(team))];
    },

    async search(organizationId, type, query) {
      const match = { contains: query.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
      if (type === "team") {
        const teams = await db.team.findMany({
          where: { organizationId, archivedAt: null, name: match, ...ownTeam },
          select: teamSelect,
          orderBy: [{ name: "asc" }, { id: "asc" }],
          take: 50,
        });
        return teams.map(teamEntry);
      }

      const members = await db.organizationMembership.findMany({
        where: {
          organizationId,
          active: true,
          role: "MEMBER",
          ...ownMember,
          ...(query.length > 0
            ? { OR: [{ employeeName: match }, { user: { is: { name: match } } }, { user: { is: { email: match } } }] }
            : {}),
        },
        select: memberSelect,
        orderBy: [{ employeeName: "asc" }, { user: { email: "asc" } }, { id: "asc" }],
        take: 50,
      });
      return members.map(memberEntry);
    },

    async grant(organizationId, courseId, { type, targetId }, actorUserId) {
      try {
        return await db.$transaction(async (transaction) => {
          if (type === "member") {
            const member = await transaction.organizationMembership.findFirst({
              where: { id: targetId, organizationId, active: true, role: "MEMBER", ...ownMember },
              select: { id: true },
            });
            if (!member) return false;
            const granted = await transaction.courseMemberAssignment.createMany({
              data: { organizationId, courseId, membershipId: member.id },
              skipDuplicates: true,
            });
            if (granted.count) {
              await recordAuditEvent(transaction, organizationId, actorUserId, "COURSE_MEMBER_GRANTED", courseId, targetId);
            }
          } else {
            const team = await transaction.team.findFirst({
              // v1.4.20: een gearchiveerde klas krijgt geen nieuwe cursussen.
              where: { id: targetId, organizationId, archivedAt: null, ...ownTeam },
              select: { id: true },
            });
            if (!team) return false;
            const granted = await transaction.courseTeamAssignment.createMany({
              data: { organizationId, courseId, teamId: team.id },
              skipDuplicates: true,
            });
            if (granted.count) {
              await recordAuditEvent(transaction, organizationId, actorUserId, "COURSE_TEAM_GRANTED", courseId, targetId);
            }
          }
          return true;
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") return false;
        throw error;
      }
    },

    async revoke(organizationId, courseId, { type, targetId }, actorUserId) {
      await db.$transaction(async (transaction) => {
        const where = { organizationId, courseId };
        const removed = type === "member"
          ? await transaction.courseMemberAssignment.deleteMany({ where: { ...where, membershipId: targetId, membership: ownMember } })
          : await transaction.courseTeamAssignment.deleteMany({ where: { ...where, teamId: targetId, team: ownTeam } });
        if (removed.count) {
          const action = type === "member" ? "COURSE_MEMBER_REVOKED" : "COURSE_TEAM_REVOKED";
          await recordAuditEvent(transaction, organizationId, actorUserId, action, courseId, targetId);
        }
      });
    },
  };
}
