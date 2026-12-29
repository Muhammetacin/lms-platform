import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma, type AuditAction } from "@/generated/prisma/client";
import { canManageOrganizationSettings } from "@/lib/organization-directory-policy";

export type OrganizationChange =
  | { kind: "create"; name: string }
  | { kind: "rename"; id: string; name: string }
  | { kind: "archive"; id: string; confirmation: string }
  | { kind: "deactivate" | "reactivate"; id: string }
  | { kind: "restore"; id: string }
  /** LMS-163 (#194): module Klasboek aan/uit, alleen de platformbeheerder. */
  | { kind: "enable_classbook" | "disable_classbook"; id: string }
  /** v2.0.38: tweestapslogin verplicht voor directeur en schoolbeheerder, alleen de platformbeheerder. */
  | { kind: "enable_two_factor" | "disable_two_factor"; id: string };

export async function listOrganizations(userId: string) {
  const { db } = await import("@/lib/db");
  const account = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { platformAdmin: true },
  });
  const organizations = await db.organization.findMany({
    where: account.platformAdmin ? undefined : {
      archivedAt: null, inactiveAt: null, memberships: { some: { userId, active: true } },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      archivedAt: true,
      inactiveAt: true,
      classbookEnabled: true,
      twoFactorRequired: true,
      memberships: { where: { userId, active: true }, select: { role: true } },
      // v1.4.31 (#216): de scholenlijst toont klassen, leerlingen en de directeur.
      _count: {
        select: {
          teams: { where: { archivedAt: null } },
          memberships: { where: { active: true, role: "MEMBER" } },
        },
      },
    },
  });
  const ids = organizations.map(({ id }) => id);
  const directors = ids.length === 0 ? [] : await db.organizationMembership.findMany({
    where: { organizationId: { in: ids }, role: "OWNER", active: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { organizationId: true, user: { select: { name: true } } },
  });
  const directorBySchool = new Map<string, string>();
  for (const { organizationId, user } of directors) {
    if (user.name && !directorBySchool.has(organizationId)) directorBySchool.set(organizationId, user.name);
  }
  return {
    ...account,
    organizations: organizations.map(({ _count, ...organization }) => ({
      ...organization,
      classCount: _count.teams,
      learnerCount: _count.memberships,
      directorName: directorBySchool.get(organization.id) ?? null,
    })),
  };
}

export async function changeOrganization(userId: string, change: OrganizationChange) {
  const { db } = await import("@/lib/db");
  return db.$transaction(async (transaction) => {
    const account = await transaction.user.findUnique({
      where: { id: userId }, select: { platformAdmin: true },
    });
    if (!account) return "forbidden";

    async function audit(id: string, action: AuditAction) {
      await transaction.auditEvent.create({
        data: { organizationId: id, actorUserId: userId, action, targetId: id, createdAt: new Date() },
      });
    }

    if (change.kind === "create") {
      if (!account.platformAdmin) return "forbidden";
      const organization = await transaction.organization.create({
        data: {
          name: change.name,
          // The platform administrator manages every school without a membership.
          slug: `org-${randomUUID()}`,
        },
        select: { id: true },
      });
      await audit(organization.id, "ORGANIZATION_CREATED");
      return { organizationId: organization.id };
    }

    const organization = await transaction.organization.findUnique({
      where: { id: change.id },
      select: {
        name: true,
        archivedAt: true,
        inactiveAt: true,
        classbookEnabled: true,
        twoFactorRequired: true,
        memberships: { where: { userId, active: true }, select: { role: true } },
      },
    });
    if (!organization) return "forbidden";

    if (change.kind === "rename") {
      if (organization.archivedAt || !canManageOrganizationSettings(account.platformAdmin, organization.memberships[0]?.role)) {
        return "forbidden";
      }
      if (organization.name !== change.name) {
        await transaction.organization.update({ where: { id: change.id }, data: { name: change.name } });
        await audit(change.id, "ORGANIZATION_RENAMED");
      }
      return "renamed";
    }

    if (!account.platformAdmin) return "forbidden";
    if (change.kind === "deactivate" || change.kind === "reactivate") {
      if (organization.archivedAt) return "forbidden";
      const deactivate = change.kind === "deactivate";
      if (deactivate !== Boolean(organization.inactiveAt)) {
        await transaction.organization.update({
          where: { id: change.id },
          data: { inactiveAt: deactivate ? new Date() : null },
        });
        await audit(change.id, deactivate ? "ORGANIZATION_DEACTIVATED" : "ORGANIZATION_REACTIVATED");
      }
      return deactivate ? "deactivated" : "reactivated";
    }
    if (change.kind === "enable_classbook" || change.kind === "disable_classbook") {
      if (organization.archivedAt) return "forbidden";
      const enable = change.kind === "enable_classbook";
      if (enable !== organization.classbookEnabled) {
        await transaction.organization.update({ where: { id: change.id }, data: { classbookEnabled: enable } });
        await audit(change.id, enable ? "CLASSBOOK_ENABLED" : "CLASSBOOK_DISABLED");
      }
      return enable ? "classbook_enabled" : "classbook_disabled";
    }
    if (change.kind === "enable_two_factor" || change.kind === "disable_two_factor") {
      if (organization.archivedAt) return "forbidden";
      const enable = change.kind === "enable_two_factor";
      if (enable !== organization.twoFactorRequired) {
        await transaction.organization.update({ where: { id: change.id }, data: { twoFactorRequired: enable } });
        await audit(change.id, enable ? "TWO_FACTOR_REQUIRED_ENABLED" : "TWO_FACTOR_REQUIRED_DISABLED");
      }
      return enable ? "two_factor_enabled" : "two_factor_disabled";
    }
    if (change.kind === "archive") {
      if (organization.archivedAt) return "archived";
      if (organization.name !== change.confirmation) return "invalid_confirmation";
      await transaction.organization.update({ where: { id: change.id }, data: { archivedAt: new Date() } });
      await audit(change.id, "ORGANIZATION_ARCHIVED");
      return "archived";
    }

    if (organization.archivedAt) {
      await transaction.organization.update({ where: { id: change.id }, data: { archivedAt: null } });
      await audit(change.id, "ORGANIZATION_RESTORED");
    }
    return "restored";
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
