import { recordAuditEvent } from "./audit-event.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { TeamNameConflictError, type Team, type TeamCreate, type TeamStore, type TeamUpdate } from "./team-core.ts";
import { ownTeamWhere } from "./team-scope.ts";

const teamSelect = {
  id: true, name: true, description: true, createdAt: true, updatedAt: true,
  playfulness: true, leaderboardEnabled: true, archivedAt: true,
  memberships: {
    where: { membership: { active: true } },
    select: { membership: { select: { role: true, employeeName: true, user: { select: { name: true, email: true } } } } },
  },
} as const;

type TeamRow = {
  id: string; name: string; description: string | null; createdAt: Date; updatedAt: Date;
  playfulness: Team["playfulness"]; leaderboardEnabled: boolean; archivedAt: Date | null;
  memberships: Array<{ membership: { role: string; employeeName: string | null; user: { name: string | null; email: string } } }>;
};

/** v1.4.20: aantal leerlingen en namen van het personeel per klas, zonder e-mailadressen naar buiten. */
function toTeam({ memberships, ...team }: TeamRow): Team {
  const learnerCount = memberships.filter(({ membership }) => membership.role === "MEMBER").length;
  const teacherNames = memberships
    .filter(({ membership }) => membership.role !== "MEMBER")
    .map(({ membership }) => membership.employeeName ?? membership.user.name ?? membership.user.email.split("@")[0])
    .sort((left, right) => left.localeCompare(right, "nl"));
  return { ...team, learnerCount, teacherNames };
}

/** Production Prisma queries for Teams; every operation requires the trusted tenant ID. */
export function createPrismaTeamStore(db: PrismaClient): TeamStore {
  return {
    async list(organizationId, filter, ownUserId) {
      const rows = await db.team.findMany({
        where: { organizationId, archivedAt: filter?.archived ? { not: null } : null, ...ownTeamWhere(ownUserId) },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        take: 100,
        select: teamSelect,
      });
      return rows.map(toTeam);
    },

    async get(organizationId, teamId, ownUserId) {
      const row = await db.team.findFirst({ where: { id: teamId, organizationId, ...ownTeamWhere(ownUserId) }, select: teamSelect });
      return row ? toTeam(row) : null;
    },

    async create(organizationId, input: TeamCreate, actorUserId) {
      try {
        return await db.$transaction(async (transaction) => {
          const team = await transaction.team.create({
            data: { organizationId, name: input.name, description: input.description },
            select: teamSelect,
          });
          await recordAuditEvent(transaction, organizationId, actorUserId, "TEAM_CREATED", team.id);
          return toTeam(team);
        });
      } catch (error) {
        if (isTeamUniqueConstraintViolation(error)) throw new TeamNameConflictError();
        throw error;
      }
    },

    async update(organizationId, teamId, input: TeamUpdate, actorUserId, ownUserId) {
      const data: { name?: string; description?: string | null; playfulness?: Team["playfulness"]; leaderboardEnabled?: boolean } = {};
      if (input.name !== undefined) data.name = input.name;
      if (input.description !== undefined) data.description = input.description;
      if (input.playfulness !== undefined) data.playfulness = input.playfulness;
      if (input.leaderboardEnabled !== undefined) data.leaderboardEnabled = input.leaderboardEnabled;

      try {
        return await db.$transaction(async (transaction) => {
          const current = await transaction.team.findFirst({ where: { id: teamId, organizationId, ...ownTeamWhere(ownUserId) }, select: { archivedAt: true } });
          if (!current) return null;
          const archiveChange = input.archived === undefined || input.archived === (current.archivedAt !== null) ? null : input.archived;
          if (Object.keys(data).length > 0) {
            await transaction.team.update({ where: { id_organizationId: { id: teamId, organizationId } }, data });
            await recordAuditEvent(transaction, organizationId, actorUserId, "TEAM_UPDATED", teamId);
          }
          if (archiveChange !== null) {
            await transaction.team.update({ where: { id_organizationId: { id: teamId, organizationId } }, data: { archivedAt: archiveChange ? new Date() : null } });
            await recordAuditEvent(transaction, organizationId, actorUserId, archiveChange ? "TEAM_ARCHIVED" : "TEAM_RESTORED", teamId);
          }
          const team = await transaction.team.findFirst({ where: { id: teamId, organizationId }, select: teamSelect });
          return team ? toTeam(team) : null;
        });
      } catch (error) {
        if (isTeamUniqueConstraintViolation(error)) throw new TeamNameConflictError();
        throw error;
      }
    },

    async delete(organizationId, teamId, actorUserId, options) {
      return db.$transaction(async (transaction) => {
        if (!options?.allowRecordedAttendance) {
          // The klasboek's attendance counts for XP and trophies: a teacher cannot wipe it by deleting the klas.
          await transaction.$queryRaw`SELECT "id" FROM "Team" WHERE "id" = ${teamId}::uuid AND "organizationId" = ${organizationId}::uuid FOR UPDATE`;
          const recorded = await transaction.classAttendance.count({ where: { organizationId, session: { teamId } } });
          if (recorded > 0) return "recorded_attendance" as const;
        }
        const deleted = await transaction.team.deleteMany({ where: { id: teamId, organizationId } });
        if (deleted.count) await recordAuditEvent(transaction, organizationId, actorUserId, "TEAM_DELETED", teamId);
        return deleted.count === 1;
      });
    },
  };
}

/** Team writes use generated IDs and only expose the organization/name unique key. */
function isTeamUniqueConstraintViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}
