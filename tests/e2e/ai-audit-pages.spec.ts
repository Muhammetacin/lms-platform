import { Pool } from "pg";
import { validateE2EDatabaseUrl } from "./support/database-url.ts";
import { expect, test } from "./support/fixtures.ts";
import { apiRequest, assertNoHorizontalOverflow, login } from "./support/flows.ts";

// v1.4.27 (#215d): AI-assistent en auditlog in Kademe 2.0-stijl.
test("only the platform administrator switches the AI on and sees the budget; the directeur sees on or off", async ({ page, browser, baseURL, e2e }) => {
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  try {
    await db.query('UPDATE "User" SET "platformAdmin" = true WHERE email = $1', [e2e.users.ownerA.email]);
    await login(page, e2e.users.ownerA, "/platform");
    await page.goto("/admin/ai");
    await expect(page.getByRole("heading", { name: "AI-assistent", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Zo werkt het" })).toBeVisible();
    const toggle = page.getByRole("switch", { name: "AI-assistent inschakelen voor leraren" });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await page.getByLabel("Maandbudget voor de school (in dollar)").fill("5");
    await page.getByLabel("AI-model").selectOption("claude-haiku-5-5");
    await page.getByRole("button", { name: "Opslaan" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Instellingen opgeslagen." })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("switch", { name: "AI-assistent inschakelen voor leraren" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("progressbar", { name: "Verbruik van het maandbudget" })).toHaveAttribute("aria-valuemax", "500");
    await expect(page.getByLabel("AI-model")).toHaveValue("claude-haiku-5-5");
    await page.setViewportSize({ width: 375, height: 812 });
    await assertNoHorizontalOverflow(page);

    // Dezelfde persoon als gewone directeur, en een schoolbeheerder: geen budget, verbruik, model of schakelaar.
    await db.query('UPDATE "User" SET "platformAdmin" = false WHERE email = $1', [e2e.users.ownerA.email]);
    const admin = await (await browser.newContext({ baseURL })).newPage();
    await login(admin, e2e.users.adminA);
    for (const staff of [page, admin]) {
      const response = await staff.goto("/admin/ai");
      await expect(staff.getByRole("heading", { name: "Zo werkt het" })).toBeVisible();
      await expect(staff.getByText("AI voor leraren")).toBeVisible();
      await expect(staff.getByRole("switch")).toHaveCount(0);
      // v1.6.0: at most the usage as a percentage, never the budget.
      await expect(staff.getByRole("progressbar", { name: "Verbruik van het maandbudget" })).toHaveCount(0);
      // Ook niet verstopt in de broncode van de pagina.
      expect(await response!.text()).not.toMatch(/budget|bütçe|claude-/i);
      expect((await apiRequest(staff, "/api/organizations/ai-settings", "PUT", { enabled: false, monthlyBudgetCents: 0, dailyLimitPerMember: 1 })).status).toBe(403);
      await staff.setViewportSize({ width: 375, height: 812 });
      await assertNoHorizontalOverflow(staff);
    }
    await admin.context().close();
  } finally {
    await db.query('UPDATE "User" SET "platformAdmin" = false WHERE email = $1', [e2e.users.ownerA.email]);
    await db.query('DELETE FROM "OrganizationAiSettings" WHERE "organizationId" = $1', [e2e.organizationA.id]);
    await db.end();
  }
});

test("the directeur sees who created a class in the audit list", async ({ page, e2e }) => {
  const name = `Auditklas ${crypto.randomUUID().slice(0, 8)}`;
  await login(page, e2e.users.ownerA);
  const created = await apiRequest(page, "/api/organizations/teams", "POST", { name });
  expect(created.status).toBe(201);
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  try {
    await page.goto("/admin/audit?action=TEAM_CREATED");
    const event = page.getByRole("list", { name: "Auditlog" }).getByRole("listitem").filter({ hasText: name });
    await expect(event).toContainText("Klas aangemaakt");
    await expect(event).toContainText("Klassen");
    await expect(event.locator("time")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}T/);
    await page.setViewportSize({ width: 375, height: 812 });
    await assertNoHorizontalOverflow(page);
  } finally {
    // Andere tests verwachten een school zonder klassen (een klas wordt in de app gearchiveerd, niet verwijderd).
    await db.query('DELETE FROM "Team" WHERE "organizationId" = $1 AND name = $2', [e2e.organizationA.id, name]);
    await db.end();
  }
});
