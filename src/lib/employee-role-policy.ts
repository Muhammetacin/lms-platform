import type { OrganizationRole } from "../generated/prisma/enums.ts";

/** The platform administrator may change every role, including the directeur. */
export function canChangeEmployeeRole(actor: OrganizationRole, target: OrganizationRole, platformAdmin = false) {
  if (platformAdmin) return true;
  return actor === "OWNER" ? target !== "OWNER"
    : actor === "ADMIN" && (target === "COACH" || target === "MEMBER");
}

export function assignableEmployeeRole(value: unknown, platformAdmin = false): value is OrganizationRole {
  return value === "ADMIN" || value === "COACH" || value === "MEMBER" || (platformAdmin && value === "OWNER");
}
