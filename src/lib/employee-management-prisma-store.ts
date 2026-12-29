import { recordAuditEvent } from "./audit-event.ts";
import { AuthorizationError } from "./authorization-core.ts";
import { hasPlatformAdminAccess } from "./platform-admin-access.ts";
import { scheduledDeletionDate } from "./retention-core.ts";
import { Prisma } from "../generated/prisma/client.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import {
  EmployeeConflictError,
  LastOwnerError,
  MEMBER_LIST_LIMIT,
  type Employee,
  type EmployeeStore,
} from "./employee-management-core.ts";
import {
  EmployeeNumberConflictError,
  type EmployeeProfileRecord,
  type EmployeeProfileStore,
  type EmployeeProfileUpdate,
} from "./employee-profile-core.ts";
import { ownClassMemberWhere, ownTeamWhere } from "./team-scope.ts";

function visibleMemberWhere(ownUserId: string | undefined): Prisma.OrganizationMembershipWhereInput {
  return ownUserId === undefined ? {} : { OR: [{ userId: ownUserId }, ownClassMemberWhere(ownUserId)] };
}

async function employeeWriteScope(
  transaction: Prisma.TransactionClient, organizationId: string, id: string, actorUserId?: string, allowSelf = false,
): Promise<Prisma.OrganizationMembershipWhereInput> {
  const actor = actorUserId ? await transaction.organizationMembership.findUnique({
    where: { userId_organizationId: { userId: actorUserId, organizationId } },
    select: { role: true, active: true },
  }) : null;
  if (actorUserId && await hasPlatformAdminAccess(transaction, actorUserId, organizationId)) return { id, organizationId };
  if (actorUserId && !actor?.active) throw new AuthorizationError("forbidden");
  // Een leraar wijzigt alleen zijn eigen profiel; een leerling niets (docs/REGELS.md, 1.2).
  if (actor?.role === "MEMBER" || actor?.role === "COACH") {
    if (!allowSelf || actor.role === "MEMBER") throw new AuthorizationError("forbidden");
    return { id, organizationId, userId: actorUserId };
  }
  // SA-11: a schoolbeheerder manages only leerlingen and leraren, never the directeur or another
  // schoolbeheerder (REGELS 1.2). Their own profile stays editable where self-service is allowed.
  // Look the target up by its key and pin its role, so the write stays a narrow equality match
  // (a broad OR predicate makes Serializable transactions conflict with unrelated rows).
  if (actor?.role === "ADMIN") {
    const target = await transaction.organizationMembership.findUnique({
      where: { id_organizationId: { id, organizationId } },
      select: { role: true, userId: true },
    });
    if (!target) return { id, organizationId };
    const allowed = target.role === "MEMBER" || target.role === "COACH" || (allowSelf && target.userId === actorUserId);
    // Not allowed: pin a role the target does not have, so the write matches nothing (same as not found).
    return { id, organizationId, role: allowed ? target.role : target.role === "OWNER" ? "MEMBER" : "OWNER" };
  }
  return { id, organizationId };
}

/**
 * Build the production employee store over a Prisma client. Exported so the
 * same query implementation can be exercised against PostgreSQL in tests.
 */
export function createPrismaEmployeeManagementStore(
  db: PrismaClient,
): EmployeeStore & EmployeeProfileStore {
  return {
    async list(organizationId, ownUserId) {
      const rows = await db.organizationMembership.findMany({
        where: { organizationId, ...visibleMemberWhere(ownUserId) },
        // Samen aangemaakt (bv. CSV-import): vaste volgorde op e-mailadres, niet op toevallige id.
        orderBy: [{ createdAt: "asc" }, { user: { email: "asc" } }, { id: "asc" }],
        take: MEMBER_LIST_LIMIT,
        select: {
          id: true,
          userId: true,
          employeeName: true,
          jobTitle: true,
          department: true,
          employeeNumber: true,
          active: true,
          deactivatedAt: true,
          role: true,
          user: { select: { email: true } },
          // v1.4.21: klassen (zonder gearchiveerde) voor de kolom Klassen.
          teamMemberships: { where: { team: { archivedAt: null, ...ownTeamWhere(ownUserId) } }, select: { team: { select: { name: true } } } },
        },
      });
      return rows.map(({ id, userId, employeeName, jobTitle, department, employeeNumber, active, deactivatedAt, role, user, teamMemberships }) => ({
        id,
        userId,
        email: user.email,
        name: employeeName,
        jobTitle,
        department,
        employeeNumber,
        active,
        scheduledDeletionAt: deletionDate(active, deactivatedAt),
        role,
        classNames: teamMemberships.map(({ team }) => team.name).sort((left, right) => left.localeCompare(right, "nl")),
      }));
    },

    async get(organizationId, employeeId, ownUserId) {
      const row = await db.organizationMembership.findFirst({
        where: { id: employeeId, organizationId, ...visibleMemberWhere(ownUserId) },
        select: {
          id: true,
          employeeName: true,
          active: true,
          role: true,
          user: { select: { email: true } },
        },
      });
      return row ? toEmployee(row) : null;
    },

    async getProfile(organizationId, employeeId, ownUserId) {
      const row = await db.organizationMembership.findFirst({
        where: { id: employeeId, organizationId, ...visibleMemberWhere(ownUserId) },
        select: {
          id: true,
          employeeName: true,
          jobTitle: true,
          department: true,
          phone: true,
          employeeNumber: true,
          active: true,
          deactivatedAt: true,
          role: true,
          user: { select: { id: true, email: true } },
        },
      });
      return row ? toEmployeeProfile(row) : null;
    },

    async create(organizationId, email, name, actorUserId) {
      try {
        return await db.$transaction(async (transaction) => {
          const user = await transaction.user.upsert({
            where: { email },
            update: {},
            create: { email },
            select: { id: true },
          });
          const membership = await transaction.organizationMembership.create({
            data: { userId: user.id, organizationId, employeeName: name },
            select: {
              id: true,
              employeeName: true,
              active: true,
              role: true,
              user: { select: { email: true } },
            },
          });
          await recordAuditEvent(transaction, organizationId, actorUserId, "EMPLOYEE_CREATED", membership.id);
          return toEmployee(membership);
        });
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "P2002"
        ) {
          throw new EmployeeConflictError();
        }
        throw error;
      }
    },

    async updateName(organizationId, employeeId, name, actorUserId) {
      return db.$transaction(async (transaction) => {
        const updated = await transaction.organizationMembership.updateMany({
          where: await employeeWriteScope(transaction, organizationId, employeeId, actorUserId),
          data: { employeeName: name },
        });
        if (updated.count !== 1) return null;
        await recordAuditEvent(transaction, organizationId, actorUserId, "EMPLOYEE_UPDATED", employeeId);
        const row = await transaction.organizationMembership.findFirst({
          where: { id: employeeId, organizationId },
          select: {
            id: true,
            employeeName: true,
            active: true,
            role: true,
            user: { select: { email: true } },
          },
        });
        return row ? toEmployee(row) : null;
      });
    },

    async updateProfile(organizationId, employeeId, update: EmployeeProfileUpdate, actorUserId) {
      const data: {
        employeeName?: string;
        jobTitle?: string | null;
        department?: string | null;
        phone?: string | null;
        employeeNumber?: string | null;
      } = {};
      if (update.employeeName !== undefined) data.employeeName = update.employeeName;
      if (update.jobTitle !== undefined) data.jobTitle = update.jobTitle;
      if (update.department !== undefined) data.department = update.department;
      if (update.phone !== undefined) data.phone = update.phone;
      if (update.employeeNumber !== undefined) data.employeeNumber = update.employeeNumber;

      try {
        return await db.$transaction(async (transaction) => {
          const updated = await transaction.organizationMembership.updateMany({
            where: await employeeWriteScope(transaction, organizationId, employeeId, actorUserId, true),
            data,
          });
          if (updated.count !== 1) return null;
          await recordAuditEvent(transaction, organizationId, actorUserId, "EMPLOYEE_UPDATED", employeeId);
          const row = await transaction.organizationMembership.findFirst({
            where: { id: employeeId, organizationId },
            select: {
              id: true,
              employeeName: true,
              jobTitle: true,
              department: true,
              phone: true,
              employeeNumber: true,
              active: true,
              deactivatedAt: true,
              role: true,
              user: { select: { id: true, email: true } },
            },
          });
          return row ? toEmployeeProfile(row) : null;
        });
      } catch (error) {
        if (isUniqueConstraintViolation(error)) throw new EmployeeNumberConflictError();
        throw error;
      }
    },

    async deactivate(organizationId, employeeId, actorUserId) {
      return retryOnSerializationFailure(() => db.$transaction(async (transaction) => {
        const where = await employeeWriteScope(transaction, organizationId, employeeId, actorUserId);
        const target = await transaction.organizationMembership.findFirst({
          where,
          select: { id: true, role: true, active: true },
        });
        if (!target) return null;
        if (target.active && target.role === "OWNER") {
          const activeOwners = await transaction.organizationMembership.count({
            where: { organizationId, role: "OWNER", active: true },
          });
          if (activeOwners <= 1) throw new LastOwnerError();
        }
        const deactivated = await transaction.organizationMembership.updateMany({
          where: { ...where, active: true },
          data: { active: false, deactivatedAt: new Date() },
        });
        if (deactivated.count) await recordAuditEvent(transaction, organizationId, actorUserId, "EMPLOYEE_DEACTIVATED", employeeId);
        const row = await transaction.organizationMembership.findFirst({
          where,
          select: {
            id: true,
            employeeName: true,
            active: true,
            role: true,
            user: { select: { email: true } },
          },
        });
        return row ? toEmployee(row) : null;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));
    },

    async reactivate(organizationId, employeeId, actorUserId) {
      return db.$transaction(async (transaction) => {
        const where = await employeeWriteScope(transaction, organizationId, employeeId, actorUserId);
        const updated = await transaction.organizationMembership.updateMany({
          where: { ...where, active: false },
          data: { active: true, deactivatedAt: null },
        });
        if (updated.count) await recordAuditEvent(transaction, organizationId, actorUserId, "EMPLOYEE_REACTIVATED", employeeId);
        const row = await transaction.organizationMembership.findFirst({
          where,
          select: {
            id: true,
            employeeName: true,
            active: true,
            role: true,
            user: { select: { email: true } },
          },
        });
        return row ? toEmployee(row) : null;
      });
    },

    async delete(organizationId, employeeId, actorUserId) {
      return db.$transaction(async (transaction) => {
        const where = await employeeWriteScope(transaction, organizationId, employeeId, actorUserId);
        const target = await transaction.organizationMembership.findFirst({ where: { ...where, active: false }, select: { userId: true } });
        // Keep the inactive check in the delete predicate to guard concurrent reactivation.
        const deleted = await transaction.organizationMembership.deleteMany({
          where: { ...where, active: false },
        });
        if (deleted.count) {
          await recordAuditEvent(transaction, organizationId, actorUserId, "EMPLOYEE_DELETED", employeeId);
          // LMS-159 (#169): right to be forgotten. Without a membership in any school the account itself
          // (e-mail, password, sessions, invitations) goes too; the platformbeheerder's account always stays.
          if (target) {
            await transaction.user.deleteMany({
              where: { id: target.userId, platformAdmin: false, memberships: { none: {} } },
            });
          }
          return "deleted";
        }
        const existing = await transaction.organizationMembership.findFirst({ where, select: { id: true } });
        return existing ? "active" : "not_found";
      });
    },
  };
}

// PostgreSQL may abort a Serializable transaction because of an unrelated concurrent write; the
// aborted transaction changed nothing, so running it again is safe.
async function retryOnSerializationFailure<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= 5 || !isSerializationFailure(error)) throw error;
    }
  }
}

function isSerializationFailure(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2034";
}

function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function toEmployee(row: {
  id: string;
  employeeName: string | null;
  active: boolean;
  role: Employee["role"];
  user: { email: string };
}): Employee {
  return {
    id: row.id,
    email: row.user.email,
    name: row.employeeName,
    role: row.role,
    active: row.active,
  };
}

function toEmployeeProfile(row: {
  id: string;
  employeeName: string | null;
  jobTitle: string | null;
  department: string | null;
  phone: string | null;
  employeeNumber: string | null;
  active: boolean;
  deactivatedAt: Date | null;
  role: Employee["role"];
  user: { id: string; email: string };
}): EmployeeProfileRecord {
  return {
    id: row.id,
    userId: row.user.id,
    email: row.user.email,
    employeeName: row.employeeName,
    jobTitle: row.jobTitle,
    department: row.department,
    phone: row.phone,
    employeeNumber: row.employeeNumber,
    role: row.role,
    active: row.active,
    scheduledDeletionAt: deletionDate(row.active, row.deactivatedAt),
  };
}

function deletionDate(active: boolean, deactivatedAt: Date | null): string | null {
  return active ? null : scheduledDeletionDate(deactivatedAt)?.toISOString() ?? null;
}
