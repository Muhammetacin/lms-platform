import type { OrganizationRole } from "@/generated/prisma/enums";
import { isAdminRole } from "@/lib/admin-portal-core";

export function canManageOrganizationSettings(platformAdmin: boolean, role?: OrganizationRole) {
  return platformAdmin || (role !== undefined && isAdminRole(role));
}
