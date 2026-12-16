import type { OrganizationRole } from "@/generated/prisma/enums";

/** v1.2.13: alleen de directeur en de platformbeheerder wijzigen de schoolnaam. */
export function canManageOrganizationSettings(platformAdmin: boolean, role?: OrganizationRole) {
  return platformAdmin || role === "OWNER";
}
