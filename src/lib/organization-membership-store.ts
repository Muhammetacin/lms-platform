import "server-only";
import { findDefaultPlatformAdminOrganization, findEffectiveOrganizationRole } from "@/lib/platform-admin-access";

export const organizationMembershipStore = {
  async findOrganizationRole(userId: string, organizationId: string) {
    const { db } = await import("@/lib/db");
    return findEffectiveOrganizationRole(db, userId, organizationId);
  },

  async findDefaultOrganizationMembership(userId: string) {
    const { db } = await import("@/lib/db");
    const membership = await db.organizationMembership.findFirst({
      where: { userId, active: true, organization: { archivedAt: null, inactiveAt: null } },
      orderBy: [{ createdAt: "asc" }, { organizationId: "asc" }],
      select: { organizationId: true, role: true },
    });
    const platformDefault = await findDefaultPlatformAdminOrganization(db, userId);
    if (platformDefault && membership) return { organizationId: membership.organizationId, role: platformDefault.role };
    return membership ?? platformDefault;
  },
};
