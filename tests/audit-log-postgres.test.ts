import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { recordAuditEvent } from "../src/lib/audit-event.ts";
import { AUDIT_PAGE_SIZE, auditRetentionCutoff } from "../src/lib/audit-log-core.ts";
import { listAuditEvents, purgeExpiredAuditEvents } from "../src/lib/audit-log-prisma-store.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
const rollback = new Error("rollback");

test("PostgreSQL audit log lists one school's events with names and purges past retention", {
  skip: !databaseUrl && process.env.CI !== "true",
}, async () => {
  if (!databaseUrl) throw new Error("CI requires TEST_DATABASE_URL for audit log tests");
  assert.equal(new URL(databaseUrl).pathname.slice(1), "lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    // One transaction that is rolled back: the purge below must never touch other test data.
    await db.$transaction(async (tx) => {
      const email = () => `${crypto.randomUUID()}@example.test`;
      const school = await tx.organization.create({ data: { name: "Weekendschool Audit", slug: `org-${crypto.randomUUID()}` } });
      const other = await tx.organization.create({ data: { name: "Andere school", slug: `org-${crypto.randomUUID()}` } });
      const director = await tx.user.create({ data: { email: email(), name: "Account naam" } });
      await tx.organizationMembership.create({ data: { userId: director.id, organizationId: school.id, role: "OWNER", employeeName: "Directeur Demir" } });
      const learnerUser = await tx.user.create({ data: { email: email(), name: "Ayşe Yılmaz" } });
      const learner = await tx.organizationMembership.create({ data: { userId: learnerUser.id, organizationId: school.id, role: "MEMBER" } });
      const outsider = await tx.user.create({ data: { email: email() } });
      const outsiderMembership = await tx.organizationMembership.create({ data: { userId: outsider.id, organizationId: other.id, role: "OWNER", employeeName: "Geheime naam" } });
      const team = await tx.team.create({ data: { organizationId: school.id, name: "Klas 3B" } });
      const course = await tx.course.create({ data: { organizationId: school.id, title: "Gebeden" } });
      const badge = await tx.classBadge.create({
        data: { organizationId: school.id, titleNl: "Surah Al-Fatiha", titleTr: "Fatiha suresi", icon: "BOOK", grade: "SILVER", createdById: director.id },
      });
      const award = await tx.classBadgeAward.create({
        data: { organizationId: school.id, badgeId: badge.id, membershipId: learner.id, awardedById: director.id },
      });

      await recordAuditEvent(tx, school.id, director.id, "TEAM_CREATED", team.id);
      await recordAuditEvent(tx, school.id, director.id, "COURSE_TEAM_GRANTED", course.id, team.id);
      await recordAuditEvent(tx, school.id, director.id, "CLASS_BADGE_AWARDED", award.id, learner.id);
      await recordAuditEvent(tx, school.id, director.id, "TEAM_DELETED", crypto.randomUUID());
      // An event naming another school's membership must not reveal its name.
      await recordAuditEvent(tx, school.id, director.id, "EMPLOYEE_UPDATED", outsiderMembership.id);
      await recordAuditEvent(tx, other.id, outsider.id, "TEAM_CREATED", other.id);

      const { rows, hasNext } = await listAuditEvents(tx, school.id, { action: "", page: 1 });
      assert.equal(hasNext, false);
      assert.equal(rows.length, 5);
      assert.ok(rows.every((row) => row.actor.kind === "named" && row.actor.name === "Directeur Demir"));
      const byAction = new Map(rows.map((row) => [row.action, row]));
      assert.deepEqual(byAction.get("TEAM_CREATED")?.target, { kind: "named", name: "Klas 3B" });
      assert.equal(byAction.get("TEAM_CREATED")?.related, null);
      assert.deepEqual(byAction.get("COURSE_TEAM_GRANTED")?.target, { kind: "named", name: "Gebeden" });
      assert.deepEqual(byAction.get("COURSE_TEAM_GRANTED")?.related, { kind: "named", name: "Klas 3B" });
      assert.deepEqual(byAction.get("CLASS_BADGE_AWARDED")?.target,
        { kind: "badge", titleNl: "Surah Al-Fatiha", titleTr: "Fatiha suresi", learner: "Ayşe Yılmaz" });
      assert.deepEqual(byAction.get("CLASS_BADGE_AWARDED")?.related, { kind: "named", name: "Ayşe Yılmaz" });
      assert.deepEqual(byAction.get("TEAM_DELETED")?.target, { kind: "removed" });
      assert.deepEqual(byAction.get("EMPLOYEE_UPDATED")?.target, { kind: "removed" });
      assert.ok(!JSON.stringify(rows).includes("Geheime naam"));

      const filtered = await listAuditEvents(tx, school.id, { action: "TEAM_CREATED", page: 1 });
      assert.deepEqual(filtered.rows.map((row) => row.action), ["TEAM_CREATED"]);

      // Platform administrator without membership is shown as such.
      await tx.user.updateMany({ where: { platformAdmin: true }, data: { platformAdmin: false } });
      const admin = await tx.user.create({ data: { email: email(), platformAdmin: true } });
      await recordAuditEvent(tx, school.id, admin.id, "TEAM_UPDATED", team.id);
      const [newest] = (await listAuditEvents(tx, school.id, { action: "TEAM_UPDATED", page: 1 })).rows;
      assert.deepEqual(newest.actor, { kind: "platformAdmin" });

      // Paging: newest first, one extra row signals the next page.
      await tx.auditEvent.createMany({
        data: Array.from({ length: AUDIT_PAGE_SIZE }, (_, index) => ({
          organizationId: school.id, actorUserId: director.id, action: "TEAM_UPDATED" as const, targetId: team.id,
          // Relative, so these never age past the retention cutoff below.
          createdAt: new Date(Date.now() - (index + 1) * 60_000),
        })),
      });
      const first = await listAuditEvents(tx, school.id, { action: "", page: 1 });
      const second = await listAuditEvents(tx, school.id, { action: "", page: 2 });
      assert.equal(first.rows.length, AUDIT_PAGE_SIZE);
      assert.equal(first.hasNext, true);
      assert.equal(second.rows.length, 6);
      assert.equal(second.hasNext, false);
      const times = [...first.rows, ...second.rows].map((row) => row.createdAt.getTime());
      assert.deepEqual(times, [...times].sort((a, b) => b - a));

      // Retention: only events strictly before the cutoff go, in every school.
      const cutoff = auditRetentionCutoff(new Date(), 365);
      const old = new Date(cutoff.getTime() - 24 * 60 * 60 * 1000);
      const recent = await tx.auditEvent.count({ where: { organizationId: school.id, action: { not: "TEAM_CREATED" } } });
      await tx.auditEvent.updateMany({ where: { organizationId: { in: [school.id, other.id] }, action: "TEAM_CREATED" }, data: { createdAt: old } });
      const before = await tx.auditEvent.count({ where: { createdAt: { lt: cutoff } } });
      const removed = await purgeExpiredAuditEvents(tx, cutoff);
      assert.equal(removed, before);
      assert.ok(removed >= 2);
      assert.equal(await tx.auditEvent.count({ where: { organizationId: { in: [school.id, other.id] }, action: "TEAM_CREATED" } }), 0);
      assert.equal(await tx.auditEvent.count({ where: { organizationId: school.id } }), recent);
      throw rollback;
    }, { timeout: 30_000 }).catch((error: unknown) => { if (error !== rollback) throw error; });
  } finally {
    await db.$disconnect();
  }
});
