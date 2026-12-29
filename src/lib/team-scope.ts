import type { Prisma } from "../generated/prisma/client.ts";
import type { TenantContext } from "./tenant-context-core.ts";

/**
 * Een leraar bereikt alleen de klassen waar hij zelf in zit, en de leerlingen daarvan; een leerling alleen zijn eigen klassen.
 * Geeft het gebruikers-id waarop de vragen aan de database beperkt worden, of undefined voor de hele school.
 */
export function ownClassesUserId({ role, userId }: Pick<TenantContext, "role" | "userId">): string | undefined {
  return role === "OWNER" || role === "ADMIN" ? undefined : userId;
}

/** Eigen klassen; een gearchiveerde klas telt niet meer mee. */
export function ownTeamWhere(userId: string | undefined): Prisma.TeamWhereInput {
  return userId === undefined ? {} : { archivedAt: null, memberships: { some: { membership: { userId } } } };
}

/** Iedereen die met deze gebruiker in een klas zit. */
export function ownClassMemberWhere(userId: string | undefined): Prisma.OrganizationMembershipWhereInput {
  return userId === undefined ? {} : { teamMemberships: { some: { team: ownTeamWhere(userId) } } };
}
