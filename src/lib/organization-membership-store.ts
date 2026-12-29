import "server-only";
import type { OrganizationRole } from "@/generated/prisma/enums";
import { twoFactorSetupRequired } from "@/lib/two-factor-server";
import { findDefaultPlatformAdminOrganization, findEffectiveOrganizationRole } from "@/lib/platform-admin-access";

/** v2.0.38: without the second step a directeur or schoolbeheerder has no school access, on pages and in the API alike. */
async function lacksSecondStep(userId: string, role: OrganizationRole | undefined | null) {
  return (role === "OWNER" || role === "ADMIN") && await twoFactorSetupRequired(userId);
}

export const organizationMembershipStore = {
  async findOrganizationRole(userId: string, organizationId: string) {
    const { db } = await import("@/lib/db");
    const role = await findEffectiveOrganizationRole(db, userId, organizationId);
    return await lacksSecondStep(userId, role) ? null : role;
  },

  async findDefaultOrganizationMembership(userId: string) {
    const { db } = await import("@/lib/db");
    const membership = await db.organizationMembership.findFirst({
      where: { userId, active: true, organization: { archivedAt: null, inactiveAt: null } },
      orderBy: [{ createdAt: "asc" }, { organizationId: "asc" }],
      select: { organizationId: true, role: true },
    });
    if (await lacksSecondStep(userId, membership?.role)) return null;
    const platformDefault = await findDefaultPlatformAdminOrganization(db, userId);
    if (platformDefault && membership) return { organizationId: membership.organizationId, role: platformDefault.role };
    return membership ?? platformDefault;
  },
};
