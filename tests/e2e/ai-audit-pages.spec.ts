import { Pool } from "pg";
import { validateE2EDatabaseUrl } from "./support/database-url.ts";
import { expect, test } from "./support/fixtures.ts";
import { apiRequest, assertNoHorizontalOverflow, login } from "./support/flows.ts";

// v1.4.27 (#215d): AI-assistent en auditlog in Kademe 2.0-stijl.
test("a school administrator switches the AI assistant on and saves the budget", async ({ page, e2e }) => {
  await login(page, e2e.users.adminA);
  const before = (await apiRequest(page, "/api/organizations/ai-settings", "GET")).body as { settings: { enabled: boolean; monthlyBudgetCents: number; dailyLimitPerMember: number } };
  try {
    await page.goto("/admin/ai");
    await expect(page.getByRole("heading", { name: "AI-assistent", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Zo werkt het" })).toBeVisible();
    const toggle = page.getByRole("switch", { name: "AI-assistent inschakelen voor leraren" });
    if ((await toggle.getAttribute("aria-checked")) === "true") await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await page.getByLabel("Maandbudget voor de school (in dollar)").fill("5");
    await page.getByRole("button", { name: "Opslaan" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Instellingen opgeslagen." })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("switch", { name: "AI-assistent inschakelen voor leraren" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("progressbar", { name: "Verbruik van het maandbudget" })).toHaveAttribute("aria-valuemax", "500");
    await page.setViewportSize({ width: 375, height: 812 });
    await assertNoHorizontalOverflow(page);
  } finally {
    expect((await apiRequest(page, "/api/organizations/ai-settings", "PUT", before.settings)).status).toBe(200);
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
