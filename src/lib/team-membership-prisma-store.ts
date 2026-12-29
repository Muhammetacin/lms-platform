import { recordAuditEvent } from "./audit-event.ts";
import { Prisma } from "../generated/prisma/client.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import {
  TeamMembershipConflictError,
  TeamMembershipTargetNotFoundError,
  TEAM_MEMBER_LIST_LIMIT,
  type TeamMember,
  type TeamMembershipStore,
} from "./team-membership-core.ts";
import { ownTeamWhere } from "./team-scope.ts";

/** Production Prisma queries for team membership; every operation carries the trusted tenant ID. */
export function createPrismaTeamMembershipStore(db: PrismaClient): TeamMembershipStore {
  return {
    async list(organizationId, teamId, ownUserId) {
      const team = await db.team.findFirst({
        where: { id: teamId, organizationId, ...ownTeamWhere(ownUserId) },
        select: {
          memberships: {
            where: {
              organizationId,
              membership: { is: { active: true } },
            },
            orderBy: [
              { membership: { employeeName: "asc" } },
              { membershipId: "asc" },
            ],
            take: TEAM_MEMBER_LIST_LIMIT,
            select: {
              membership: {
                select: {
                  id: true,
                  userId: true,
                  role: true,
                  employeeName: true,
                  jobTitle: true,
                  department: true,
                  user: { select: { email: true } },
                },
              },
            },
          },
        },
      });
      if (!team) return null;

      return team.memberships.map(({ membership }) => ({
        ...toTeamMember(membership),
        userId: membership.userId,
      }));
    },

    async listWithoutAccount(organizationId, teamId, now, ownUserId) {
      const team = await db.team.findFirst({ where: { id: teamId, organizationId, archivedAt: null, ...ownTeamWhere(ownUserId) }, select: { id: true } });
      if (!team) return null;
      const memberships = await db.organizationMembership.findMany({
        where: {
          organizationId, active: true, role: "MEMBER",
          teamMemberships: { some: { teamId } },
          user: { is: { passwordCredential: { is: null } } },
        },
        orderBy: [{ employeeName: "asc" }, { id: "asc" }],
        select: { id: true, invitations: { where: { consumedAt: null, expiresAt: { gt: now } }, select: { id: true }, take: 1 } },
      });
      return memberships.map(({ id, invitations }) => ({ id, invited: invitations.length > 0 }));
    },

    async add(organizationId, teamId, employeeId, actorUserId) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          return await db.$transaction(async (transaction) => {
            const team = await transaction.team.findFirst({
              // v1.4.20: in een gearchiveerde klas komen geen nieuwe leerlingen.
              where: { id: teamId, organizationId, archivedAt: null },
              select: { id: true },
            });
            if (!team) throw new TeamMembershipTargetNotFoundError("team");

            const membership = await transaction.organizationMembership.findFirst({
              where: { id: employeeId, organizationId, active: true },
              select: {
                id: true,
                role: true,
                employeeName: true,
                jobTitle: true,
                department: true,
                user: { select: { email: true } },
              },
            });
            if (!membership) throw new TeamMembershipTargetNotFoundError("employee");

            const existing = await transaction.teamMembership.findFirst({
              where: { organizationId, teamId, membershipId: employeeId },
              select: { id: true },
            });
            if (existing) throw new TeamMembershipConflictError();

            await transaction.teamMembership.create({
              data: { organizationId, teamId, membershipId: employeeId },
              select: { id: true },
            });
            await recordAuditEvent(transaction, organizationId, actorUserId, "TEAM_MEMBER_ADDED", teamId, employeeId);
            return toTeamMember(membership);
          }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
        } catch (error) {
          if (isUniqueConstraintViolation(error) || isSerializationFailure(error)) {
            const existing = await db.teamMembership.findFirst({
              where: { organizationId, teamId, membershipId: employeeId },
              select: { id: true },
            });
            if (existing) throw new TeamMembershipConflictError();
            if (isSerializationFailure(error) && attempt === 0) {
              // Retry once against the current tenant state after a concurrent write.
              continue;
            }
          }
          throw error;
        }
      }
      throw new Error("Team membership transaction retry limit exceeded.");
    },

    async remove(organizationId, teamId, employeeId, actorUserId) {
      return db.$transaction(async (transaction) => {
        const result = await transaction.teamMembership.deleteMany({
          where: { organizationId, teamId, membershipId: employeeId },
        });
        if (result.count) {
          await recordAuditEvent(transaction, organizationId, actorUserId, "TEAM_MEMBER_REMOVED", teamId, employeeId);
        }
        return result.count === 1;
      });
    },
  };
}

function isUniqueConstraintViolation(error: unknown): boolean {
  return isPrismaCode(error, "P2002");
}

function isSerializationFailure(error: unknown): boolean {
  return isPrismaCode(error, "P2034");
}

function isPrismaCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

function toTeamMember(row: {
  id: string;
  role: TeamMember["role"];
  employeeName: string | null;
  jobTitle: string | null;
  department: string | null;
  user: { email: string };
}): TeamMember {
  return {
    id: row.id,
    role: row.role,
    email: row.user.email,
    employeeName: row.employeeName,
    jobTitle: row.jobTitle,
    department: row.department,
  };
}
