import type { OrganizationRole } from "../generated/prisma/enums.ts";

export function canChangeEmployeeRole(actor: OrganizationRole, target: OrganizationRole) {
  return actor === "OWNER" ? target !== "OWNER"
    : actor === "ADMIN" && (target === "COACH" || target === "MEMBER");
}

export function assignableEmployeeRole(value: unknown): value is "ADMIN" | "COACH" | "MEMBER" {
  return value === "ADMIN" || value === "COACH" || value === "MEMBER";
}
