import type { Prisma } from "../generated/prisma/client.ts";
import type { OrganizationRole } from "../generated/prisma/enums.ts";

type AccessClient = Pick<Prisma.TransactionClient, "organization" | "organizationMembership" | "user">;

/**
 * The single platform administrator receives owner (directeur) rights in every
 * school that is not archived, also while it is inactive, without a membership.
 * Because no membership is created, the administrator never appears in learner,
 * staff, class or report lists of a school.
 */
export const PLATFORM_ADMIN_ORGANIZATION_ROLE: OrganizationRole = "OWNER";

export function effectiveOrganizationRole(
  membershipRole: OrganizationRole | null,
  platformAdmin: boolean,
): OrganizationRole | null {
  return platformAdmin ? PLATFORM_ADMIN_ORGANIZATION_ROLE : membershipRole;
}

export async function isPlatformAdmin(client: Pick<AccessClient, "user">, userId: string) {
  const account = await client.user.findUnique({ where: { id: userId }, select: { platformAdmin: true } });
  return account?.platformAdmin === true;
}

/** Platform administrator access to one school: it must exist and not be archived. */
export async function hasPlatformAdminAccess(client: AccessClient, userId: string, organizationId: string) {
  const [platformAdmin, organization] = await Promise.all([
    isPlatformAdmin(client, userId),
    client.organization.findUnique({ where: { id: organizationId }, select: { archivedAt: true } }),
  ]);
  return platformAdmin && organization !== null && organization.archivedAt === null;
}

/** Role of an actor in a school: an active membership, or platform administration. */
export async function findEffectiveOrganizationRole(
  client: AccessClient,
  userId: string,
  organizationId: string,
): Promise<OrganizationRole | null> {
  const [membership, platformAccess] = await Promise.all([
    client.organizationMembership.findUnique({
      where: {
        userId_organizationId: { userId, organizationId },
        active: true,
        organization: { archivedAt: null, inactiveAt: null },
      },
      select: { role: true },
    }),
    hasPlatformAdminAccess(client, userId, organizationId),
  ]);
  return effectiveOrganizationRole(membership?.role ?? null, platformAccess);
}

/** First school opened for an account without a selected school. */
export async function findDefaultPlatformAdminOrganization(client: AccessClient, userId: string) {
  if (!await isPlatformAdmin(client, userId)) return null;
  const organization = await client.organization.findFirst({
    where: { archivedAt: null },
    orderBy: [{ inactiveAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  return organization ? { organizationId: organization.id, role: PLATFORM_ADMIN_ORGANIZATION_ROLE } : null;
}
