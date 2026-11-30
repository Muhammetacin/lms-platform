export const organizationSelectionCookie = "lms_organization";
export const organizationContextHeader = "x-lms-organization";

export function isOrganizationId(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
