import { Pool } from "pg";
import { assertCurrentDatabase, validateE2EDatabaseUrl } from "./support/database-url.ts";
import { expect, test } from "./support/fixtures.ts";
import { apiRequest, login } from "./support/flows.ts";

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

// LMS-146: the platform administrator filters the queue, groups tickets in an epic and marks a duplicate.
test("the platform administrator triages tickets in the queue", async ({ page, browser, e2e }) => {
  const db = await testDatabase();
  const tag = crypto.randomUUID().slice(0, 6);
  const staff = await browser.newContext();
  try {
    const staffPage = await staff.newPage();
    await login(staffPage, e2e.users.adminA);
    await staffPage.goto("/admin");
    const organizationId = await staffPage.evaluate(() => document.body.dataset.organizationId ?? "");
    const numbers: number[] = [];
    for (const title of [`Tablet knoppen ${tag}`, `Tablet knoppen opnieuw ${tag}`]) {
      const created = await apiRequest(staffPage, "/api/feedback", "POST", { category: "UX", title, description: "Te klein op de iPad." }, { "x-lms-organization": organizationId });
      expect(created.status).toBe(201);
      numbers.push(created.body.ticket.number);
    }
    // Staff never reach the queue.
    expect((await apiRequest(staffPage, "/api/platform/feedback", "GET")).status).toBe(403);

    await db.query('UPDATE "User" SET "platformAdmin" = true WHERE email = $1', [e2e.users.ownerA.email]);
    await login(page, e2e.users.ownerA, "/platform");
    await page.goto(`/feedback?q=${tag}`);
    await expect(page.getByRole("heading", { name: "Wachtrij" })).toBeVisible();
    await expect(page.getByText("2 melding(en) met deze filters")).toBeVisible();

    await page.getByRole("button", { name: "＋ Epic" }).click();
    const epicDialog = page.getByRole("dialog", { name: "Nieuwe epic" });
    await epicDialog.getByLabel("Naam").fill(`Tablet ${tag}`);
    await epicDialog.getByRole("button", { name: "Opslaan" }).click();
    await expect(page.getByRole("link", { name: new RegExp(`Tablet ${tag}`) })).toBeVisible();

    await page.getByLabel("Alles op deze pagina selecteren").check();
    await expect(page.getByRole("heading", { name: "2 melding(en) geselecteerd" })).toBeVisible();
    await page.locator(".tr-bulk select").first().selectOption({ label: `Tablet ${tag}` });
    await page.getByRole("button", { name: "Koppelen" }).click();
    await expect(page.getByRole("status")).toHaveText("Epic bijgewerkt.");
    await expect(page.getByRole("cell", { name: `Tablet ${tag}` })).toHaveCount(2);

    const original = `KD-${String(numbers[0]).padStart(4, "0")}`;
    await page.getByRole("button", { name: `Tablet knoppen opnieuw ${tag}` }).click();
    const ticketDialog = page.getByRole("dialog", { name: new RegExp(`Tablet knoppen opnieuw ${tag}`) });
    // #160: the fields are really visible and the lower part is reachable by scrolling the dialog itself
    // (Playwright scrolls elements into view on its own, so check sizes and the wheel explicitly).
    const fields = ticketDialog.locator(".fb-fields select");
    await expect(fields).toHaveCount(4);
    for (let index = 0; index < 4; index += 1) {
      const box = await fields.nth(index).boundingBox();
      expect(box?.height ?? 0, `keuzelijst ${index + 1} heeft hoogte`).toBeGreaterThan(24);
    }
    await fields.nth(1).selectOption("HIGH");
    await expect(ticketDialog.getByText("Prioriteit: geen → Hoog")).toBeVisible();
    const scrolled = await ticketDialog.locator(".fb-dialog-body").evaluate((body) => {
      body.scrollTop = body.scrollHeight;
      const dialog = body.closest("dialog")!.getBoundingClientRect();
      const button = body.querySelector(".tr-comment button[type=submit]")!.getBoundingClientRect();
      return { inView: button.bottom <= dialog.bottom && button.top >= dialog.top };
    });
    expect(scrolled.inView).toBe(true);
    await ticketDialog.getByLabel("Reactie aan de indiener").fill("We kijken ernaar.");
    await ticketDialog.getByRole("button", { name: "Reageren" }).click();
    await expect(ticketDialog.getByText("We kijken ernaar.")).toBeVisible();
    await ticketDialog.getByPlaceholder("KD-0042").fill(original);
    await ticketDialog.getByRole("button", { name: "Markeren" }).click();
    await expect(ticketDialog.getByLabel("Status")).toHaveValue("DUPLICATE");
    await ticketDialog.getByRole("button", { name: "Sluiten" }).click();

    await page.goto(`/feedback?q=${tag}&status=DUPLICATE`);
    await expect(page.getByText("1 melding(en) met deze filters")).toBeVisible();
    await expect(page.getByText(`duplicaat van ${original}`)).toBeVisible();

    // v1.5.4: a school administrator follows their own reports, not those of the school.
    expect((await apiRequest(staffPage, "/api/feedback", "GET")).status).toBe(200);
    expect((await apiRequest(staffPage, "/api/feedback?scope=school", "GET")).status).toBe(403);
  } finally {
    await db.query('UPDATE "User" SET "platformAdmin" = false WHERE email = $1', [e2e.users.ownerA.email]);
    await db.end();
    await staff.close();
  }
});
