import type { Page } from "@playwright/test";
import { Pool } from "pg";
import { assertCurrentDatabase, validateE2EDatabaseUrl } from "./support/database-url.ts";
import { expect, test } from "./support/fixtures.ts";
import { apiRequest, assertNoHorizontalOverflow, createCourse, login } from "./support/flows.ts";

function organizationRow(page: Page, name: string) {
  return page.getByRole("row").filter({ has: page.getByText(name, { exact: true }) });
}

async function testDatabase() {
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  try {
    const { rows } = await db.query<{ name: string }>("SELECT current_database() AS name");
    assertCurrentDatabase(rows[0]?.name ?? "");
    return db;
  } catch (error) {
    await db.end();
    throw error;
  }
}

test("organization selection respects active memberships and rejects changes from an old tab", async ({ page, context, e2e }) => {
  const db = await testDatabase();
  const membershipId = crypto.randomUUID();
  const renamed = `${e2e.organizationA.name} gewijzigd`;
  const courseTitle = `Schoolproef ${crypto.randomUUID().slice(0, 8)}`;
  const staleTitle = `${courseTitle} oud tabblad`;
  const staleTab = await context.newPage();
  try {
    await login(page, e2e.users.adminA);
    await page.getByRole("link", { name: "Scholen", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Scholen", exact: true })).toBeVisible();
    await expect(organizationRow(page, e2e.organizationB.name)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "School aanmaken" })).toHaveCount(0);
    const original = organizationRow(page, e2e.organizationA.name);
    await original.getByRole("button", { name: `Naam wijzigen: ${e2e.organizationA.name}` }).click();
    const rename = page.getByRole("dialog", { name: "Naam wijzigen" });
    await rename.getByRole("textbox", { name: "Schoolnaam" }).fill(renamed);
    await rename.getByRole("button", { name: "Naam opslaan" }).click();
    await expect(page.getByRole("status")).toHaveText("Schoolnaam opgeslagen.");

    await db.query(`
      INSERT INTO "OrganizationMembership" (id, "userId", "organizationId", role, active, "updatedAt")
      SELECT $1, id, $2, 'ADMIN', false, NOW() FROM "User" WHERE email = $3
    `, [membershipId, e2e.organizationB.id, e2e.users.adminA.email]);
    await page.reload();
    await expect(organizationRow(page, e2e.organizationB.name)).toHaveCount(0);
    await db.query('UPDATE "OrganizationMembership" SET active = true WHERE id = $1', [membershipId]);

    await staleTab.goto("/admin/courses/new");
    await staleTab.getByLabel("Titel").fill(staleTitle);
    await staleTab.getByLabel("Beschrijving").fill("Mag niet in de nieuwe school worden opgeslagen.");
    await page.reload();
    await page.getByRole("button", { name: `Beheren: ${e2e.organizationB.name}` }).click();
    await expect(page).toHaveURL("/admin");
    await expect(page.locator("body")).toHaveAttribute("data-organization-id", e2e.organizationB.id);
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-organization-id", e2e.organizationB.id);

    const blocked = staleTab.waitForResponse((response) =>
      response.url().endsWith("/api/organizations/courses") && response.request().method() === "POST");
    await staleTab.getByRole("button", { name: "Cursus aanmaken" }).click();
    expect((await blocked).status()).toBe(403);
    expect((await apiRequest(page, "/api/organizations/courses", "POST", { title: staleTitle, description: staleTitle })).status).toBe(403);

    await createCourse(page, courseTitle);
    const { rows } = await db.query('SELECT title, "organizationId" FROM "Course" WHERE title IN ($1, $2)', [courseTitle, staleTitle]);
    expect(rows).toEqual([{ title: courseTitle, organizationId: e2e.organizationB.id }]);

    await db.query('UPDATE "OrganizationMembership" SET active = false WHERE id = $1', [membershipId]);
    await page.goto("/organizations");
    await expect(organizationRow(page, e2e.organizationB.name)).toHaveCount(0);
    await expect(organizationRow(page, renamed).getByText("Huidige school").filter({ visible: true })).toBeVisible();

    await db.query('UPDATE "OrganizationMembership" SET active = true, role = \'MEMBER\' WHERE id = $1', [membershipId]);
    await page.goto("/");
    await expect(page).toHaveURL("/learn");
    await expect(page.locator("body")).toHaveAttribute("data-organization-id", e2e.organizationB.id);
  } finally {
    await db.query('DELETE FROM "Course" WHERE title IN ($1, $2)', [courseTitle, staleTitle]);
    await db.query('UPDATE "Organization" SET name = $1 WHERE id = $2', [e2e.organizationA.name, e2e.organizationA.id]);
    await db.query('DELETE FROM "OrganizationMembership" WHERE id = $1', [membershipId]);
    await db.end();
  }
});

test("only platform administrators can create, remove and restore organizations", async ({ page, browser, baseURL, e2e }) => {
  const db = await testDatabase();
  const name = `Proefschool ${crypto.randomUUID().slice(0, 8)}`;
  const courseName = `Bewaar ${name}`;
  const memberContext = await browser.newContext({ baseURL });
  try {
    await db.query('UPDATE "User" SET "platformAdmin" = true WHERE email = $1', [e2e.users.ownerA.email]);
    await login(page, e2e.users.ownerA);
    await page.goto("/organizations");
    const external = organizationRow(page, e2e.organizationB.name);
    await expect(external).toBeVisible();
    await expect(external.getByRole("button", { name: `Beheren: ${e2e.organizationB.name}` })).toBeVisible();
    await expect(page.getByRole("table", { name: "Actieve scholen" })).toBeVisible();
    const sidebar = page.getByRole("complementary", { name: "Beheeromgeving" });
    await expect(sidebar.getByRole("link", { name: "Scholen" })).toHaveAttribute("aria-current", "page");
    await expect(sidebar.getByRole("button", { name: "Uitloggen" })).toBeVisible();
    const current = organizationRow(page, e2e.organizationA.name);
    for (const language of ["tr", "nl"]) {
      await page.context().addCookies([{ name: "lms-interface-language", value: language, url: page.url() }]);
      await page.reload();
      for (const width of [1100, 1440, 320]) {
        await page.setViewportSize({ width, height: 812 });
        await assertNoHorizontalOverflow(page);
        const actions = current.locator(".organization-action");
        await expect(actions).toHaveCount(4);
        await expect(current).toHaveCSS("display", width === 320 ? "grid" : "table-row");
        const actionTops = await actions.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().top));
        expect(Math.max(...actionTops) - Math.min(...actionTops)).toBeLessThan(1);
        const badge = current.locator(".status-badge").filter({ visible: true });
        await expect(badge).toHaveText(language === "tr" ? "Mevcut okul" : "Huidige school");
        expect(await badge.evaluate((element) => {
          const text = document.createRange();
          text.selectNodeContents(element);
          return text.getClientRects().length;
        })).toBe(1);
      }
    }
    await page.setViewportSize({ width: 320, height: 640 });
    await expect(external).toHaveCSS("display", "grid");
    await expect(external.getByRole("rowheader")).toContainText("Actief");
    await assertNoHorizontalOverflow(page);
    const add = page.getByRole("button", { name: "School aanmaken" });
    await add.press("Enter");
    const create = page.getByRole("dialog", { name: "School aanmaken" });
    await expect(create.getByRole("textbox", { name: "Schoolnaam" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(add).toBeFocused();
    await add.click();
    await create.getByRole("textbox", { name: "Schoolnaam" }).fill(name);
    await create.getByRole("button", { name: "Aanmaken", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("School aangemaakt.");
    const card = organizationRow(page, name);
    await expect(card.getByText("Huidige school").filter({ visible: true })).toBeVisible();
    await card.getByRole("link", { name: `Beheren: ${name}` }).click();
    await expect(page).toHaveURL("/admin");
    const { courseId } = await createCourse(page, courseName);

    const member = await memberContext.newPage();
    await login(member, e2e.users.memberA);
    await expect(member.getByRole("link", { name: "Scholen", exact: true })).toHaveCount(0);
    await member.goto("/organizations");
    await expect(member).toHaveURL("/learn");

    await page.goto("/organizations");
    await card.getByRole("button", { name: `School inactief zetten: ${name}` }).click();
    await page.getByRole("dialog", { name: "School inactief zetten" })
      .getByRole("button", { name: "Inactief zetten", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("School inactief gezet.");
    const inactive = page.getByRole("table", { name: "Inactieve scholen" });
    await expect(inactive.getByText(name, { exact: true })).toBeVisible();
    // The platform administrator keeps access to an inactive school.
    await expect(inactive.getByRole("link", { name: `Beheren: ${name}` })).toBeVisible();
    expect((await apiRequest(page, `/api/organizations/courses/${courseId}`, "GET")).status).toBe(200);

    await inactive.getByRole("button", { name: `School heractiveren: ${name}` }).click();
    await page.getByRole("dialog", { name: "School heractiveren" })
      .getByRole("button", { name: "Heractiveren", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("School opnieuw actief.");
    await expect(inactive).toHaveCount(0);
    expect((await apiRequest(page, `/api/organizations/courses/${courseId}`, "GET")).status).toBe(200);

    await card.getByRole("button", { name: `School verwijderen: ${name}` }).click();
    const remove = page.getByRole("dialog", { name: "School verwijderen" });
    const confirm = remove.getByRole("textbox", { name: "Typ de schoolnaam ter bevestiging" });
    await confirm.fill("Verkeerde naam");
    await remove.getByRole("button", { name: "Verwijderen bevestigen" }).click();
    await expect(remove.getByRole("alert")).toHaveText("Typ de huidige schoolnaam exact over.");
    await confirm.fill(name);
    await remove.getByRole("button", { name: "Verwijderen bevestigen" }).click();
    await expect(page.getByRole("status")).toHaveText("School verwijderd. Je kunt ze herstellen.");
    const archived = page.getByRole("region", { name: "Verwijderde scholen" });
    await expect(archived.getByRole("table").getByText(name, { exact: true })).toBeVisible();
    expect((await apiRequest(page, `/api/organizations/courses/${courseId}`, "GET")).status).toBe(404);

    await archived.getByRole("button", { name: `School herstellen: ${name}` }).click();
    await page.getByRole("dialog", { name: "School herstellen" }).getByRole("button", { name: "Herstellen", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("School hersteld.");
    await expect(page.locator("body")).toHaveAttribute("data-organization-id", await db.query<{ id: string }>(
      'SELECT id FROM "Organization" WHERE name = $1', [name],
    ).then(({ rows }) => rows[0]!.id));
    await page.goto(`/admin/courses/${courseId}`);
    await expect(page.getByRole("heading", { name: courseName, exact: true })).toBeVisible();

    const events = await db.query(`
      SELECT a.action FROM "AuditEvent" a JOIN "Organization" o ON o.id = a."organizationId"
      WHERE o.name = $1 ORDER BY a."createdAt"
    `, [name]);
    expect(events.rows.map(({ action }) => action)).toEqual([
      "ORGANIZATION_CREATED", "ORGANIZATION_DEACTIVATED", "ORGANIZATION_REACTIVATED",
      "ORGANIZATION_ARCHIVED", "ORGANIZATION_RESTORED",
    ]);

    await page.goto("/organizations");
    await page.getByRole("button", { name: "Menu openen" }).click();
    await page.locator(".language-picker summary").click();
    await page.getByRole("button", { name: "Türkçe" }).click();
    await expect(page.getByRole("table", { name: "Etkin okullar" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Okul oluştur" })).toBeVisible();
    await assertNoHorizontalOverflow(page);
  } finally {
    await memberContext.close();
    await db.query('DELETE FROM "Organization" WHERE name = $1', [name]);
    await db.query('UPDATE "User" SET "platformAdmin" = false WHERE email = $1', [e2e.users.ownerA.email]);
    await db.end();
  }
});

test("the platform administrator opens every school as directeur without a membership", async ({ page, e2e }) => {
  const db = await testDatabase();
  try {
    await db.query('UPDATE "User" SET "platformAdmin" = true WHERE email = $1', [e2e.users.ownerA.email]);
    const { rows } = await db.query(`
      SELECT count(*)::int AS count FROM "OrganizationMembership" m JOIN "User" u ON u.id = m."userId"
      WHERE u.email = $1 AND m."organizationId" = $2
    `, [e2e.users.ownerA.email, e2e.organizationB.id]);
    expect(rows[0].count).toBe(0);
    await login(page, e2e.users.ownerA);
    await page.goto("/organizations");
    await organizationRow(page, e2e.organizationB.name).getByRole("button", { name: `Beheren: ${e2e.organizationB.name}` }).click();
    await expect(page).toHaveURL("/admin");
    await expect(page.locator("body")).toHaveAttribute("data-organization-id", e2e.organizationB.id);
    await expect(page.locator(".admin-role")).toHaveText("Platformbeheerder");
    const employees = await apiRequest(page, "/api/organizations/employees", "GET");
    expect(employees.status).toBe(200);
    expect(JSON.stringify(employees.body)).not.toContain(e2e.users.ownerA.email);
  } finally {
    await db.query('UPDATE "User" SET "platformAdmin" = false WHERE email = $1', [e2e.users.ownerA.email]);
    await db.end();
  }
});
