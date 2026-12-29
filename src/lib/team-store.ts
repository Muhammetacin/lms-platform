import "server-only";
import type { TeamStore } from "./team-core";
import { createPrismaTeamStore } from "./team-prisma-store";

const storeForRequest = async () => {
  const { db } = await import("@/lib/db");
  return createPrismaTeamStore(db);
};

export const teamStore: TeamStore = {
  async list(organizationId, filter, ownUserId) {
    return (await storeForRequest()).list(organizationId, filter, ownUserId);
  },
  async get(organizationId, teamId, ownUserId) {
    return (await storeForRequest()).get(organizationId, teamId, ownUserId);
  },
  async create(organizationId, input, actorUserId) {
    return (await storeForRequest()).create(organizationId, input, actorUserId);
  },
  async update(organizationId, teamId, input, actorUserId, ownUserId) {
    return (await storeForRequest()).update(organizationId, teamId, input, actorUserId, ownUserId);
  },
  async delete(organizationId, teamId, actorUserId, options) {
    return (await storeForRequest()).delete(organizationId, teamId, actorUserId, options);
  },
};
