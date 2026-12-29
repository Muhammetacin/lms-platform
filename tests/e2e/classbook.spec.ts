import { Pool } from "pg";
import type { Page } from "@playwright/test";
import { validateE2EDatabaseUrl } from "./support/database-url.ts";
import { expect, test } from "./support/fixtures.ts";
import { apiRequest, login } from "./support/flows.ts";
import { allButLanguage } from "./support/language.ts";

// LMS-164 (#194): the platform administrator turns the Klasboek on; staff keep a lesson with attendance.

function testDatabase() {
  return new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
}

function organizationRow(page: Page, name: string) {
  return page.getByRole("row").filter({ has: page.getByText(name, { exact: true }) });
}

test("the platform administrator switches the Klasboek on and off per school", async ({ page, e2e }) => {
  const db = testDatabase();
  try {
    await db.query('UPDATE "Organization" SET "classbookEnabled" = false WHERE id = $1', [e2e.organizationA.id]);
    // Staff do not see the menu while the module is off, and the API answers "not found".
    await login(page, e2e.users.adminA);
    await expect(page.getByRole("link", { name: "Klasboek" })).toHaveCount(0);
    expect((await apiRequest(page, "/api/organizations/classbook/teams", "GET")).status).toBe(404);
    await page.goto("/admin/klasboek");
    await expect(page.getByRole("heading", { name: "Het klasboek staat niet aan" })).toBeVisible();
    await page.context().clearCookies(allButLanguage);

    await db.query('UPDATE "User" SET "platformAdmin" = true WHERE email = $1', [e2e.users.ownerA.email]);
    await login(page, e2e.users.ownerA, "/platform");
    await page.goto("/organizations");
    const row = organizationRow(page, e2e.organizationA.name);
    const rowMenu = row.locator(`summary[aria-label="Meer acties voor ${e2e.organizationA.name}"]`);
    await rowMenu.click();
    await row.getByRole("button", { name: `Klasboek aanzetten: ${e2e.organizationA.name}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Aanzetten", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Klasboek aangezet." })).toBeVisible();
    await expect(row.getByText("Klasboek", { exact: true }).first()).toBeVisible();
    const { rows } = await db.query('SELECT "classbookEnabled" FROM "Organization" WHERE id = $1', [e2e.organizationA.id]);
    expect(rows[0].classbookEnabled).toBe(true);

    await rowMenu.click();
    await row.getByRole("button", { name: `Klasboek uitzetten: ${e2e.organizationA.name}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Uitzetten", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Klasboek uitgezet." })).toBeVisible();
    const audit = await db.query(
      `SELECT action FROM "AuditEvent" WHERE "organizationId" = $1 AND action IN ('CLASSBOOK_ENABLED', 'CLASSBOOK_DISABLED') ORDER BY "createdAt"`,
      [e2e.organizationA.id],
    );
    expect(audit.rows.map((r) => r.action).slice(-2)).toEqual(["CLASSBOOK_ENABLED", "CLASSBOOK_DISABLED"]);
  } finally {
    await db.query('UPDATE "User" SET "platformAdmin" = false WHERE email = $1', [e2e.users.ownerA.email]);
    await db.query('UPDATE "Organization" SET "classbookEnabled" = true WHERE id = $1', [e2e.organizationA.id]);
    await db.end();
  }
});

test("staff add a lesson with a note and homework and take attendance", async ({ page, e2e }) => {
  const db = testDatabase();
  const teamName = `Klas klasboek ${crypto.randomUUID().slice(0, 6)}`;
  const topic = `Sura Al-Fatiha ${crypto.randomUUID().slice(0, 6)}`;
  try {
    await db.query('UPDATE "Organization" SET "classbookEnabled" = true WHERE id = $1', [e2e.organizationA.id]);
    const team = await db.query(
      `INSERT INTO "Team" (id, "organizationId", name, "createdAt", "updatedAt") VALUES (gen_random_uuid(), $1, $2, now(), now()) RETURNING id`,
      [e2e.organizationA.id, teamName],
    );
    const teamId = team.rows[0].id as string;
    await db.query(
      `INSERT INTO "TeamMembership" (id, "organizationId", "teamId", "membershipId", "createdAt")
       SELECT gen_random_uuid(), m."organizationId", $2, m.id, now() FROM "OrganizationMembership" m JOIN "User" u ON u.id = m."userId"
       WHERE m."organizationId" = $1 AND u.email = $3`,
      [e2e.organizationA.id, teamId, e2e.users.memberA.email],
    );
    for (const title of [teamName, `${teamName} B`]) {
      await db.query(
        `WITH c AS (INSERT INTO "Course" (id, "organizationId", title, status, "publishedAt", "createdAt", "updatedAt") VALUES (gen_random_uuid(), $1, $2, 'PUBLISHED', now(), now(), now()) RETURNING id),
           a AS (INSERT INTO "CourseTeamAssignment" ("organizationId", "courseId", "teamId") SELECT $1, id, $3 FROM c)
         INSERT INTO "CourseModule" (id, "organizationId", "courseId", title, position, "createdAt", "updatedAt")
         SELECT gen_random_uuid(), $1, c.id, 'Week ' || n, n, now(), now() FROM c, generate_series(1, 2) n`,
        [e2e.organizationA.id, title, teamId],
      );
    }

    await login(page, e2e.users.adminA);
    await expect(page.getByRole("link", { name: "Klasboek" })).toBeVisible();
    await page.goto(`/admin/klasboek?klas=${teamId}`);
    await expect(page.getByRole("heading", { name: "Klasboek", level: 1 })).toBeVisible();
    await expect(page.getByText(`${teamName} · 1 leerling`, { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Les toevoegen" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Beginuur (optioneel)").fill("10:00");
    await dialog.getByLabel("Onderwerp").fill(topic);
    await dialog.getByLabel("Wat hebben jullie gedaan? (optioneel)").fill("Samen gereciteerd en de betekenis besproken.");
    await dialog.getByLabel("Huiswerk (optioneel)", { exact: true }).fill("Vers 1 tot 3 herhalen.");
    // The own dropdown shows the modules under the title of their course.
    const modulePicker = dialog.getByRole("combobox", { name: "Module bij het huiswerk (optioneel)" });
    await modulePicker.click();
    await dialog.getByRole("group", { name: `${teamName} B`, exact: true }).getByRole("option", { name: "Week 2" }).click();
    await expect(modulePicker).toHaveText("Week 2");
    await dialog.getByRole("button", { name: "Opslaan", exact: true }).click();
    const lesson = page.getByRole("article", { name: topic });
    await expect(lesson).toBeVisible();
    await expect(lesson.getByText("Vers 1 tot 3 herhalen.")).toBeVisible();
    await expect(lesson.getByText("Vandaag · Aanwezigheid nog niet opgenomen")).toBeVisible();
    const linked = await db.query(
      `SELECT m.title, c.title AS course FROM "ClassSession" s JOIN "CourseModule" m ON m.id = s."homeworkModuleId" JOIN "Course" c ON c.id = m."courseId" WHERE s."teamId" = $1`,
      [teamId],
    );
    expect(linked.rows).toEqual([{ title: "Week 2", course: `${teamName} B` }]);
    // The lesson of today also gets the "Vandaag" card with one main button.
    await expect(page.getByRole("region", { name: topic }).getByRole("button", { name: "Aanwezigheid opnemen" })).toBeVisible();

    await lesson.getByRole("button", { name: `Aanwezigheid opnemen: ${topic}` }).click();
    const drawer = page.getByRole("dialog");
    const learner = drawer.getByRole("group", { name: "MEMBER" });
    await learner.getByText("Te laat", { exact: true }).click();
    await learner.getByLabel("Opmerking voor MEMBER").fill("10 minuten te laat");
    await drawer.getByRole("button", { name: "Aanwezigheid opslaan", exact: true }).click();
    await expect(lesson.getByText("1 te laat", { exact: true })).toBeVisible();
    await expect(lesson.getByRole("button", { name: `Aanwezigheid aanpassen: ${topic}` })).toBeVisible();
    const saved = await db.query(
      `SELECT a.status, a.note FROM "ClassAttendance" a JOIN "ClassSession" s ON s.id = a."sessionId" WHERE s."teamId" = $1`,
      [teamId],
    );
    expect(saved.rows).toEqual([{ status: "LATE", note: "10 minuten te laat" }]);

    // A school administrator (adminA) may delete a lesson with attendance, after a warning.
    // Deleting sits in the more menu, under a separator.
    await lesson.locator("summary").click();
    await lesson.getByRole("button", { name: "Les verwijderen…" }).click();
    await expect(page.getByRole("dialog").getByText(/Verwijderen wist ook de aanwezigheid/)).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Verwijderen", exact: true }).click();
    await expect(page.getByRole("article", { name: topic })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Geen lessen deze week" })).toBeVisible();
  } finally {
    await db.query('DELETE FROM "Team" WHERE "organizationId" = $1 AND name = $2', [e2e.organizationA.id, teamName]);
    await db.query('DELETE FROM "Course" WHERE "organizationId" = $1 AND title = ANY($2)', [e2e.organizationA.id, [teamName, `${teamName} B`]]);
    await db.query('UPDATE "Organization" SET "classbookEnabled" = true WHERE id = $1', [e2e.organizationA.id]);
    await db.end();
  }
});

// LMS-165 (#194): the learner (and parents, through the learner account) see the week per klas with only their own attendance.
test("the learner sees the week of the classbook with homework and only their own attendance", async ({ page, e2e }) => {
  const db = testDatabase();
  const teamName = `Klas weekoverzicht ${crypto.randomUUID().slice(0, 6)}`;
  const classmateEmail = `klasgenoot-${crypto.randomUUID().slice(0, 8)}@example.test`;
  try {
    await db.query('UPDATE "Organization" SET "classbookEnabled" = false WHERE id = $1', [e2e.organizationA.id]);
    await login(page, e2e.users.memberA);
    await expect(page.getByRole("link", { name: "Klasboek" })).toHaveCount(0);
    await page.goto("/learn/klasboek");
    await expect(page).toHaveURL(/\/learn$/);
    expect((await apiRequest(page, "/api/learn/classbook", "GET")).status).toBe(404);

    await db.query('UPDATE "Organization" SET "classbookEnabled" = true WHERE id = $1', [e2e.organizationA.id]);
    const team = await db.query(
      `INSERT INTO "Team" (id, "organizationId", name, "createdAt", "updatedAt") VALUES (gen_random_uuid(), $1, $2, now(), now()) RETURNING id`,
      [e2e.organizationA.id, teamName],
    );
    const teamId = team.rows[0].id as string;
    const classmate = await db.query(
      `WITH u AS (INSERT INTO "User" (id, email, name, "createdAt", "updatedAt") VALUES (gen_random_uuid(), $1, 'Klasgenoot', now(), now()) RETURNING id)
       INSERT INTO "OrganizationMembership" (id, "userId", "organizationId", role, "createdAt", "updatedAt") SELECT gen_random_uuid(), u.id, $2, 'MEMBER', now(), now() FROM u RETURNING id`,
      [classmateEmail, e2e.organizationA.id],
    );
    const member = await db.query(
      `SELECT m.id FROM "OrganizationMembership" m JOIN "User" u ON u.id = m."userId" WHERE m."organizationId" = $1 AND u.email = $2`,
      [e2e.organizationA.id, e2e.users.memberA.email],
    );
    const memberId = member.rows[0].id as string;
    const classmateId = classmate.rows[0].id as string;
    for (const id of [memberId, classmateId]) {
      await db.query(
        `INSERT INTO "TeamMembership" (id, "organizationId", "teamId", "membershipId", "createdAt") VALUES (gen_random_uuid(), $1, $2, $3, now())`,
        [e2e.organizationA.id, teamId, id],
      );
    }
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(new Date());
    const lesson = await db.query(
      `INSERT INTO "ClassSession" (id, "organizationId", "teamId", date, "startTime", topic, summary, homework, "createdById", "attendanceTakenAt", "createdAt", "updatedAt")
       SELECT gen_random_uuid(), $1, $2, $3::date, '10:00', 'Sura Al-Ikhlas', 'Samen gereciteerd.', 'Vers 1 tot 4 herhalen. https://www.youtube.com/watch?v=abcdefghijk&list=PLxyz1234567890abcdefghijklmnop', u.id, now(), now(), now()
       FROM "User" u WHERE u.email = $4 RETURNING id`,
      [e2e.organizationA.id, teamId, today, e2e.users.adminA.email],
    );
    await db.query(
      `INSERT INTO "ClassSession" (id, "organizationId", "teamId", date, topic, homework, "createdById", "createdAt", "updatedAt")
       SELECT gen_random_uuid(), $1, $2, $3::date + 7, 'Sura An-Nas', 'Nog geen huiswerk', u.id, now(), now() FROM "User" u WHERE u.email = $4`,
      [e2e.organizationA.id, teamId, today, e2e.users.adminA.email],
    );
    await db.query(
      `INSERT INTO "ClassAttendance" ("sessionId", "organizationId", "membershipId", status, note, "recordedById", "recordedAt", "updatedAt")
       SELECT $1, $2, x.id, x.status::"ClassAttendanceStatus", x.note, u.id, now(), now()
       FROM (VALUES ($3::uuid, 'LATE', '10 minuten te laat'), ($4::uuid, 'ABSENT', 'Geheime opmerking klasgenoot')) AS x(id, status, note), "User" u WHERE u.email = $5`,
      [lesson.rows[0].id, e2e.organizationA.id, memberId, classmateId, e2e.users.adminA.email],
    );

    // The homework points to the second module of a course of the klas.
    const course = await db.query(
      `INSERT INTO "Course" (id, "organizationId", title, status, "publishedAt", "createdAt", "updatedAt") VALUES (gen_random_uuid(), $1, $2, 'PUBLISHED', now(), now(), now()) RETURNING id`,
      [e2e.organizationA.id, teamName],
    );
    await db.query(`INSERT INTO "CourseTeamAssignment" ("organizationId", "courseId", "teamId") VALUES ($1, $2, $3)`, [e2e.organizationA.id, course.rows[0].id, teamId]);
    const modules = await db.query(
      `INSERT INTO "CourseModule" (id, "organizationId", "courseId", title, position, "createdAt", "updatedAt")
       SELECT gen_random_uuid(), $1, $2, 'Week ' || n, n, now(), now() FROM generate_series(1, 2) n RETURNING id, position`,
      [e2e.organizationA.id, course.rows[0].id],
    );
    await db.query(`UPDATE "ClassSession" SET "homeworkModuleId" = $1 WHERE id = $2`, [modules.rows.find(({ position }) => position === 2).id, lesson.rows[0].id]);

    await page.goto("/learn");
    await page.getByRole("link", { name: "Open module: Week 2" }).click();
    await expect(page.locator("details.course-module", { hasText: "Week 2" })).toHaveAttribute("open", "");
    await expect(page.locator("details.course-module", { hasText: "Week 1" })).not.toHaveAttribute("open", "");

    await page.goto("/learn");
    await page.getByRole("link", { name: "Klasboek", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Klasboek", level: 1 })).toBeVisible();
    const klas = page.getByRole("region", { name: teamName });
    const thisWeek = klas.getByRole("article", { name: "Sura Al-Ikhlas" });
    await expect(thisWeek.getByText("Samen gereciteerd.")).toBeVisible();
    await expect(thisWeek.getByText("Vers 1 tot 4 herhalen.")).toBeVisible();
    await expect(thisWeek.getByText("Te laat", { exact: true })).toBeVisible();
    await expect(thisWeek.getByText(/10 minuten te laat/)).toBeVisible();
    await expect(page.getByText("Geheime opmerking klasgenoot")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Jouw aanwezigheid" }).locator(".classbook-tile").filter({ hasText: "Te laat" })).toContainText("1");
    // Homework of the week stands on top of the page.
    await expect(page.getByRole("region", { name: "Huiswerk" })).toContainText("Vers 1 tot 4 herhalen.");

    // With Klasboek as fifth item the header stays on one line, and a long link never widens a phone screen.
    for (const width of [1280, 1024, 800, 700, 641]) {
      await page.setViewportSize({ width, height: 800 });
      expect((await page.locator(".learner-header").boundingBox())?.height ?? 0, `header at ${width}px`).toBeLessThan(100);
    }
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.getByRole("link", { name: "Volgende week" }).click();
    const planned = page.getByRole("region", { name: teamName }).getByRole("article", { name: "Sura An-Nas" });
    await expect(planned.getByText("Gepland")).toBeVisible();
    await expect(planned.getByText("Nog geen huiswerk")).toBeVisible();
    await page.getByRole("link", { name: "Deze week" }).click();
    await expect(page.getByRole("article", { name: "Sura Al-Ikhlas" })).toBeVisible();

    // The API never returns classmates' attendance either.
    const api = await apiRequest(page, "/api/learn/classbook", "GET");
    expect(JSON.stringify(api.body)).not.toContain("Geheime opmerking");

    // LMS-166: the classbook trophies appear in the trophy case (XP sums are covered by the unit and database tests).
    await page.goto("/learn/profile");
    const trophies = page.getByRole("region", { name: "Trofeeën", exact: true });
    await expect(trophies.getByRole("article", { name: "Een jaar lang present" })).toBeVisible();
    await expect(trophies.getByRole("article", { name: "Trouwe leerling" })).toBeVisible();
  } finally {
    await db.query('DELETE FROM "Course" WHERE "organizationId" = $1 AND title = $2', [e2e.organizationA.id, teamName]);
    await db.query('DELETE FROM "Team" WHERE "organizationId" = $1 AND name = $2', [e2e.organizationA.id, teamName]);
    await db.query('DELETE FROM "User" WHERE email = $1', [classmateEmail]);
    await db.query('UPDATE "Organization" SET "classbookEnabled" = true WHERE id = $1', [e2e.organizationA.id]);
    await db.end();
  }
});
