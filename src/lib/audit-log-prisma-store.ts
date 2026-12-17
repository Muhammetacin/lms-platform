import type { PrismaClient } from "../generated/prisma/client.ts";
import { AUDIT_PAGE_SIZE, type AuditFilters, type AuditLogRow, type AuditParty } from "./audit-log-core.ts";

type AuditReadClient = Pick<PrismaClient,
  "auditEvent" | "user" | "organizationMembership" | "team" | "course" | "classBadge" | "classBadgeAward" | "organization" | "classSession">;

function memberName(membership: { employeeName: string | null; user: { name: string | null; email: string } }) {
  return membership.employeeName?.trim() || membership.user.name?.trim() || membership.user.email;
}

/**
 * One page of a school's audit events, newest first. Every lookup is scoped to
 * the given organization, so names from another school can never leak in.
 */
export async function listAuditEvents(
  db: AuditReadClient,
  organizationId: string,
  filters: AuditFilters,
): Promise<{ rows: AuditLogRow[]; hasNext: boolean }> {
  const events = await db.auditEvent.findMany({
    where: { organizationId, ...(filters.action ? { action: filters.action } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (filters.page - 1) * AUDIT_PAGE_SIZE,
    take: AUDIT_PAGE_SIZE + 1,
    select: { id: true, createdAt: true, action: true, actorUserId: true, targetId: true, relatedId: true },
  });
  const page = events.slice(0, AUDIT_PAGE_SIZE);
  const actorIds = [...new Set(page.map((event) => event.actorUserId))];
  const ids = [...new Set(page.flatMap((event) => event.relatedId ? [event.targetId, event.relatedId] : [event.targetId]))];
  const memberSelect = { id: true, userId: true, employeeName: true, user: { select: { name: true, email: true } } } as const;

  const [actorAccounts, actorMemberships, memberships, teams, courses, badges, awards, organization, classSessions] = await Promise.all([
    db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, platformAdmin: true } }),
    db.organizationMembership.findMany({ where: { organizationId, userId: { in: actorIds } }, select: memberSelect }),
    db.organizationMembership.findMany({ where: { organizationId, id: { in: ids } }, select: memberSelect }),
    db.team.findMany({ where: { organizationId, id: { in: ids } }, select: { id: true, name: true } }),
    db.course.findMany({ where: { organizationId, id: { in: ids } }, select: { id: true, title: true } }),
    db.classBadge.findMany({ where: { organizationId, id: { in: ids } }, select: { id: true, titleNl: true, titleTr: true } }),
    db.classBadgeAward.findMany({
      where: { organizationId, id: { in: ids } },
      select: { id: true, badge: { select: { titleNl: true, titleTr: true } }, membership: { select: memberSelect } },
    }),
    db.organization.findUnique({ where: { id: organizationId }, select: { id: true, name: true } }),
    db.classSession.findMany({ where: { organizationId, id: { in: ids } }, select: { id: true, topic: true, date: true } }),
  ]);

  const platformAdmins = new Set(actorAccounts.filter((account) => account.platformAdmin).map((account) => account.id));
  const actorNames = new Map(actorMemberships.map((membership) => [membership.userId, memberName(membership)]));
  const parties = new Map<string, AuditParty>();
  for (const membership of memberships) parties.set(membership.id, { kind: "named", name: memberName(membership) });
  for (const team of teams) parties.set(team.id, { kind: "named", name: team.name });
  for (const course of courses) parties.set(course.id, { kind: "named", name: course.title });
  for (const badge of badges) parties.set(badge.id, { kind: "badge", titleNl: badge.titleNl, titleTr: badge.titleTr, learner: null });
  for (const award of awards) {
    parties.set(award.id, { kind: "badge", ...award.badge, learner: memberName(award.membership) });
  }
  if (organization) parties.set(organization.id, { kind: "named", name: organization.name });
  for (const session of classSessions) {
    parties.set(session.id, { kind: "named", name: `${session.topic} (${session.date.toISOString().slice(0, 10)})` });
  }

  const removed: AuditParty = { kind: "removed" };
  const actor = (userId: string): AuditParty => {
    if (platformAdmins.has(userId)) return { kind: "platformAdmin" };
    const name = actorNames.get(userId);
    return name ? { kind: "named", name } : removed;
  };

  return {
    rows: page.map((event) => ({
      id: event.id,
      createdAt: event.createdAt,
      action: event.action,
      actor: actor(event.actorUserId),
      target: parties.get(event.targetId) ?? removed,
      related: event.relatedId ? parties.get(event.relatedId) ?? removed : null,
    })),
    hasNext: events.length > AUDIT_PAGE_SIZE,
  };
}

/** Deletes every audit event (all schools) created before the cutoff and returns how many went. */
export async function purgeExpiredAuditEvents(db: Pick<PrismaClient, "auditEvent">, cutoff: Date): Promise<number> {
  const { count } = await db.auditEvent.deleteMany({ where: { createdAt: { lt: cutoff } } });
  return count;
}
