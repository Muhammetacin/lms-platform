import {
  AuthorizationError,
  type OrganizationPermission,
} from "./authorization-core.ts";
import type { TenantContext } from "./tenant-context-core.ts";
import { TenantContextError } from "./tenant-context-core.ts";
import { logFailure } from "./log-failure.ts";

export type Employee = {
  id: string;
  email: string;
  name: string | null;
  role: "OWNER" | "ADMIN" | "COACH" | "MEMBER";
  active: boolean;
  /** LMS-160 (#170): ISO date on which a deactivated member is deleted automatically; null while active. */
  scheduledDeletionAt?: string | null;
  /** Profile values are included in list responses only for authorized memberships. */
  jobTitle?: string | null;
  department?: string | null;
  /** v2.0.44: lidnummer; de database geeft elk lid er een. */
  employeeNumber?: string | null;
  /** v1.4.21: namen van de (niet gearchiveerde) klassen. */
  classNames?: string[];
};

/** LMS-190 (#269): the whole school in one list (the largest package is 500 learners); the page searches and pages itself. */
export const MEMBER_LIST_LIMIT = 2000;

/** Internal list record; userId is used for field-level authorization, never returned. */
export type EmployeeListRecord = Employee & { userId: string };
export type EmployeeDeleteResult = "deleted" | "not_found" | "active";
type LifecycleAction = "deactivate" | "reactivate" | "delete";
type EmployeeOperation = "list" | "get" | "create" | "update" | LifecycleAction;

export class EmployeeConflictError extends Error {
  constructor() {
    super("Employee already exists in this organization.");
    this.name = "EmployeeConflictError";
  }
}

export class LastOwnerError extends Error {
  constructor() {
    super("The last active organization owner cannot be deactivated.");
    this.name = "LastOwnerError";
  }
}

export interface EmployeeStore {
  list(organizationId: string): Promise<EmployeeListRecord[]>;
  get(organizationId: string, employeeId: string): Promise<Employee | null>;
  create(
    organizationId: string,
    email: string,
    name: string,
    actorUserId?: string,
  ): Promise<Employee>;
  updateName(
    organizationId: string,
    employeeId: string,
    name: string,
    actorUserId?: string,
  ): Promise<Employee | null>;
  deactivate(
    organizationId: string,
    employeeId: string,
    actorUserId?: string,
  ): Promise<Employee | null>;
  reactivate(organizationId: string, employeeId: string, actorUserId?: string): Promise<Employee | null>;
  delete(organizationId: string, employeeId: string, actorUserId?: string): Promise<EmployeeDeleteResult>;
}

export type EmployeeManagementDependencies = {
  requireTenantContext(): Promise<TenantContext>;
  requirePermission(
    organizationId: string,
    permission: OrganizationPermission,
  ): Promise<{ role: Employee["role"] }>;
  store: EmployeeStore;
  isTrustedRequest(request: Request): boolean;
  readBody(request: Request): Promise<unknown>;
  logError?(operation: EmployeeOperation): void;
};

const privateJsonHeaders = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: privateJsonHeaders });

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isEmployeeId(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value);
}

export function normalizeEmployeeName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return (
    [...name].length >= 2 &&
    [...name].length <= 120 &&
    !/[\u0000-\u001f\u007f-\u009f\p{Cs}]/u.test(name)
  ) ? name : null;
}

export function normalizeEmployeeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return Buffer.byteLength(email, "utf8") <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? email
    : null;
}

export function parseEmployeeCreate(value: unknown): { email: string; name: string } | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const name = normalizeEmployeeName(input.name);
  if (
    Object.keys(input).some((key) => key !== "email" && key !== "name") ||
    name === null
  ) return null;

  const email = normalizeEmployeeEmail(input.email);
  if (email === null) return null;

  return { email, name };
}

export function parseEmployeeUpdate(value: unknown): { name: string } | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const name = normalizeEmployeeName(input.name);
  if (Object.keys(input).length !== 1 || !Object.hasOwn(input, "name") || name === null) {
    return null;
  }
  return { name };
}

function errorResponse(
  error: unknown,
  operation: EmployeeOperation,
  logError?: EmployeeManagementDependencies["logError"],
) {
  if (error instanceof AuthorizationError || error instanceof TenantContextError) {
    return json({ error: error.code }, error.status);
  }
  if (error instanceof EmployeeConflictError) return json({ error: "employee_already_exists" }, 409);
  if (error instanceof LastOwnerError) return json({ error: "last_owner_required" }, 409);
  if (logError) logError(operation);
  else logFailure("Employee management request could not be completed.", error, { operation });
  return json({ error: "employee_management_unavailable" }, 503);
}

export function createEmployeeManagementHandlers(dependencies: EmployeeManagementDependencies) {
  async function changeLifecycle(request: Request, employeeId: string, action: LifecycleAction) {
    if (!dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
    try {
      const tenant = await dependencies.requireTenantContext();
      await dependencies.requirePermission(tenant.organizationId, "MANAGE_MEMBERS");
      if (!isEmployeeId(employeeId)) return json({ error: "employee_not_found" }, 404);
      const existing = await dependencies.store.get(tenant.organizationId, employeeId);
      if (!existing) return json({ error: "employee_not_found" }, 404);
      if (tenant.role === "COACH" && existing.role !== "MEMBER") throw new AuthorizationError("forbidden");
      if (existing.role === "OWNER") {
        await dependencies.requirePermission(tenant.organizationId, "MANAGE_ORGANIZATION_OWNERSHIP");
      }
      if (action === "delete") {
        const result = await dependencies.store.delete(tenant.organizationId, employeeId, tenant.userId);
        if (result === "active") return json({ error: "employee_must_be_inactive" }, 409);
        if (result === "not_found") return json({ error: "employee_not_found" }, 404);
        return new Response(null, { status: 204, headers: privateJsonHeaders });
      }
      const employee = await dependencies.store[action](tenant.organizationId, employeeId, tenant.userId);
      if (!employee) return json({ error: "employee_not_found" }, 404);
      return json({ employee });
    } catch (error) {
      return errorResponse(error, action, dependencies.logError);
    }
  }

  return {
    async GET() {
      try {
        const tenant = await dependencies.requireTenantContext();
        const membership = await dependencies.requirePermission(tenant.organizationId, "VIEW_ORGANIZATION");
        const canViewAllProfiles = membership.role !== "MEMBER";
        if (canViewAllProfiles) {
          await dependencies.requirePermission(tenant.organizationId, "VIEW_EMPLOYEE_PROFILES");
        }
        // LMS-156 (#166): a learner sees only their own record, never the names and e-mail addresses of classmates or staff.
        const records = (await dependencies.store.list(tenant.organizationId))
          .filter((record) => canViewAllProfiles || record.userId === tenant.userId);
        const employees = records.map(({ userId, jobTitle, department, employeeNumber, ...employee }) =>
          (canViewAllProfiles && (membership.role !== "COACH" || employee.role === "MEMBER")) || userId === tenant.userId
            ? { ...employee, jobTitle, department, employeeNumber }
            : employee,
        );
        return json({ employees });
      } catch (error) {
        return errorResponse(error, "list", dependencies.logError);
      }
    },

    async POST(request: Request) {
      if (!dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
      try {
        const tenant = await dependencies.requireTenantContext();
        await dependencies.requirePermission(tenant.organizationId, "MANAGE_MEMBERS");
        const employee = parseEmployeeCreate(await dependencies.readBody(request));
        if (!employee) return json({ error: "invalid_request" }, 400);
        return json({ employee: await dependencies.store.create(tenant.organizationId, employee.email, employee.name, tenant.userId) }, 201);
      } catch (error) {
        return errorResponse(error, "create", dependencies.logError);
      }
    },

    async GET_ONE(employeeId: string) {
      try {
        const tenant = await dependencies.requireTenantContext();
        const membership = await dependencies.requirePermission(tenant.organizationId, "VIEW_ORGANIZATION");
        if (!isEmployeeId(employeeId)) return json({ error: "employee_not_found" }, 404);
        if (membership.role === "MEMBER") {
          // LMS-156 (#166): a learner may open only their own record; others look like a missing one.
          const own = (await dependencies.store.list(tenant.organizationId)).some((record) => record.id === employeeId && record.userId === tenant.userId);
          if (!own) return json({ error: "employee_not_found" }, 404);
        }
        const employee = await dependencies.store.get(tenant.organizationId, employeeId);
        if (!employee) return json({ error: "employee_not_found" }, 404);
        return json({ employee });
      } catch (error) {
        return errorResponse(error, "get", dependencies.logError);
      }
    },

    async PATCH(request: Request, employeeId: string) {
      if (!dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
      try {
        const tenant = await dependencies.requireTenantContext();
        await dependencies.requirePermission(tenant.organizationId, "MANAGE_MEMBERS");
        if (!isEmployeeId(employeeId)) return json({ error: "employee_not_found" }, 404);
        const update = parseEmployeeUpdate(await dependencies.readBody(request));
        if (!update) return json({ error: "invalid_request" }, 400);
        if (tenant.role === "COACH") {
          const existing = await dependencies.store.get(tenant.organizationId, employeeId);
          if (!existing || existing.role !== "MEMBER") throw new AuthorizationError("forbidden");
        }
        const employee = await dependencies.store.updateName(tenant.organizationId, employeeId, update.name, tenant.userId);
        if (!employee) return json({ error: "employee_not_found" }, 404);
        return json({ employee });
      } catch (error) {
        return errorResponse(error, "update", dependencies.logError);
      }
    },

    DEACTIVATE: (request: Request, employeeId: string) => changeLifecycle(request, employeeId, "deactivate"),
    REACTIVATE: (request: Request, employeeId: string) => changeLifecycle(request, employeeId, "reactivate"),
    DELETE: (request: Request, employeeId: string) => changeLifecycle(request, employeeId, "delete"),
  };
}
