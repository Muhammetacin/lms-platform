import { recordAuditEvent } from "./audit-event.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { TeamNameConflictError, type TeamCreate, type TeamStore, type TeamUpdate } from "./team-core.ts";

/** Production Prisma queries for Teams; every operation requires the trusted tenant ID. */
export function createPrismaTeamStore(db: PrismaClient): TeamStore {
  return {
    async list(organizationId) {
      return db.team.findMany({
        where: { organizationId },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        take: 100,
        select: { id: true, name: true, description: true, createdAt: true, updatedAt: true },
      });
    },

    async get(organizationId, teamId) {
      return db.team.findFirst({
        where: { id: teamId, organizationId },
        select: { id: true, name: true, description: true, createdAt: true, updatedAt: true },
      });
    },

    async create(organizationId, input: TeamCreate, actorUserId) {
      try {
        return await db.$transaction(async (transaction) => {
          const team = await transaction.team.create({
            data: { organizationId, name: input.name, description: input.description },
            select: { id: true, name: true, description: true, createdAt: true, updatedAt: true },
          });
          await recordAuditEvent(transaction, organizationId, actorUserId, "TEAM_CREATED", team.id);
          return team;
        });
      } catch (error) {
        if (isTeamUniqueConstraintViolation(error)) throw new TeamNameConflictError();
        throw error;
      }
    },

    async update(organizationId, teamId, input: TeamUpdate, actorUserId) {
      const data: { name?: string; description?: string | null } = {};
      if (input.name !== undefined) data.name = input.name;
      if (input.description !== undefined) data.description = input.description;

      try {
        return await db.$transaction(async (transaction) => {
          const updated = await transaction.team.updateMany({
            where: { id: teamId, organizationId },
            data,
          });
          if (updated.count !== 1) return null;
          await recordAuditEvent(transaction, organizationId, actorUserId, "TEAM_UPDATED", teamId);
          return transaction.team.findFirst({
            where: { id: teamId, organizationId },
            select: { id: true, name: true, description: true, createdAt: true, updatedAt: true },
          });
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
