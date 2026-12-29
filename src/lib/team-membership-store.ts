import "server-only";
import type { TeamMembershipStore } from "./team-membership-core";
import { createPrismaTeamMembershipStore } from "./team-membership-prisma-store";

const storeForRequest = async () => {
  const { db } = await import("@/lib/db");
  return createPrismaTeamMembershipStore(db);
};

export const teamMembershipStore: TeamMembershipStore = {
  async list(organizationId, teamId, ownUserId) {
    return (await storeForRequest()).list(organizationId, teamId, ownUserId);
  },
  async listWithoutAccount(organizationId, teamId, now, ownUserId) {
    return (await storeForRequest()).listWithoutAccount(organizationId, teamId, now, ownUserId);
  },
  async add(organizationId, teamId, employeeId, actorUserId) {
    return (await storeForRequest()).add(organizationId, teamId, employeeId, actorUserId);
  },
  async remove(organizationId, teamId, employeeId, actorUserId) {
    return (await storeForRequest()).remove(organizationId, teamId, employeeId, actorUserId);
  },
};
