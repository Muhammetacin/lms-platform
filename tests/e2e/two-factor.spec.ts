import { Pool } from "pg";
import { totpCode, totpStep } from "../../src/lib/two-factor-core.ts";
import { assertCurrentDatabase, validateE2EDatabaseUrl } from "./support/database-url.ts";
import { expect, test } from "./support/fixtures.ts";
import { apiRequest, login } from "./support/flows.ts";

function base32Decode(text: string) {
  const bits = [...text].map((letter) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(letter).toString(2).padStart(5, "0")).join("");
  return Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
}

// LMS-189 (#268): the platform administrator turns on the second step and signs in with a code and a recovery code.
test("the platform administrator signs in with a second step", async ({ page, browser, baseURL, e2e }) => {
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  const admin = e2e.users.ownerA;
  const context = await browser.newContext({ baseURL });
  try {
    assertCurrentDatabase((await db.query<{ name: string }>("SELECT current_database() AS name")).rows[0]?.name ?? "");
    await login(page, admin);
    await db.query('UPDATE "User" SET "platformAdmin" = true WHERE email = $1', [admin.email]);

    await page.goto("/platform");
    await page.getByRole("link", { name: "Instellen" }).click();
    await page.getByLabel("Je wachtwoord").fill("verkeerd wachtwoord");
    await page.getByRole("button", { name: "Beginnen" }).click();
    await expect(page.getByText("Dat wachtwoord klopt niet.")).toBeVisible();
    await page.getByLabel("Je wachtwoord").fill(admin.password);
    await page.getByRole("button", { name: "Beginnen" }).click();
    await expect(page.getByRole("img", { name: "QR-code voor je app" })).toBeVisible();
    const secret = base32Decode((await page.locator(".security-secret").innerText()).replaceAll(" ", ""));
    await page.getByLabel("De 6 cijfers uit de app").fill(totpCode(secret, totpStep(new Date())));
    await page.getByRole("button", { name: "Aanzetten" }).click();
    await expect(page.getByRole("heading", { name: "Gelukt. Bewaar nu je reservecodes" })).toBeFocused();
    const codes = await page.locator(".security-codes code").allInnerTexts();
    expect(codes).toHaveLength(8);
    await page.getByRole("button", { name: "Ik heb ze bewaard" }).click();
    await expect(page.getByRole("heading", { name: "Tweestapslogin staat aan" })).toBeVisible();

    const other = await context.newPage();
    await other.goto("/login");
    await other.getByLabel("E-mailadres").fill(admin.email);
    await other.getByLabel("Wachtwoord").fill(admin.password);
    await other.getByRole("button", { name: "Aanmelden" }).click();
    await expect(other.getByRole("heading", { name: "Code van je telefoon" })).toBeVisible();
    expect((await context.cookies()).some(({ name }) => name.includes("lms_session")), "no session before the code").toBe(false);
    await other.getByLabel("Code", { exact: true }).fill("AAAAA-AAAAA");
    await other.getByRole("button", { name: "Verder" }).click();
    await expect(other.getByRole("alert").filter({ hasText: "Die code klopt niet" })).toBeVisible();
    await other.getByLabel("Code", { exact: true }).fill(codes[0]!);
    await other.getByRole("button", { name: "Verder" }).click();
    await other.waitForURL("**/platform");
    await expect(other.getByText("Tweestapslogin staat aan")).toBeVisible();

    await page.getByText("Uitzetten of een andere telefoon instellen").click();
    await page.getByLabel("Je wachtwoord").fill(admin.password);
    await page.getByLabel("Code uit de app of een reservecode").fill(codes[1]!);
    await page.getByRole("button", { name: "Tweestapslogin uitzetten" }).click();
    await expect(page.getByRole("heading", { name: "Tweestapslogin staat uit" })).toBeVisible();
  } finally {
    await db.query('DELETE FROM "TwoFactorCredential" WHERE "userId" = (SELECT id FROM "User" WHERE email = $1)', [admin.email]);
    await db.query('UPDATE "User" SET "platformAdmin" = false WHERE email = $1', [admin.email]);
    await db.end();
    await context.close();
  }
});

// v2.0.35: per school verplicht voor directeur en schoolbeheerder, met een onthouden toestel.
test("a school that requires the second step holds its schoolbeheerder until it is on", async ({ page, browser, baseURL, e2e }) => {
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  const { ownerA: platform, adminA: staff } = e2e.users;
  const school = e2e.organizationA;
  const context = await browser.newContext({ baseURL });
  try {
    assertCurrentDatabase((await db.query<{ name: string }>("SELECT current_database() AS name")).rows[0]?.name ?? "");
    const work = await context.newPage();
    await login(work, staff); // not required yet
    await db.query('UPDATE "User" SET "platformAdmin" = true WHERE email = $1', [platform.email]);
    await login(page, platform, "/platform");
    await page.goto("/organizations");
    const row = page.getByRole("row").filter({ has: page.getByText(school.name, { exact: true }) });
    await row.locator(`summary[aria-label="Meer acties voor ${school.name}"]`).click();
    await row.getByRole("button", { name: `Tweestapslogin verplichten: ${school.name}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Verplichten", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Tweestapslogin is nu verplicht voor deze school." })).toBeVisible();

    expect((await apiRequest(work, "/api/organizations/employees", "GET")).status, "the API is closed too").toBe(403);
    await work.goto("/admin");
    await work.waitForURL("**/security");
    await expect(work.getByRole("heading", { name: "Beveilig je account" })).toBeVisible();
    await work.getByLabel("Je wachtwoord").fill(staff.password);
    await work.getByRole("button", { name: "Beginnen" }).click();
    const secret = base32Decode((await work.locator(".security-secret").innerText()).replaceAll(" ", ""));
    await work.getByLabel("De 6 cijfers uit de app").fill(totpCode(secret, totpStep(new Date())));
    await work.getByRole("button", { name: "Aanzetten" }).click();
    await expect(work.locator(".security-codes code")).toHaveCount(8);
    const codes = await work.locator(".security-codes code").allInnerTexts();
    await work.getByRole("button", { name: "Ik heb ze bewaard" }).click();
    await work.waitForURL("**/admin");

    const signIn = async (code?: string) => {
      // Signing out keeps the remembered device; only the session goes.
      await context.clearCookies({ name: /lms_session$/ });
      await work.goto("/login");
      await work.getByLabel("E-mailadres").fill(staff.email);
      await work.getByLabel("Wachtwoord").fill(staff.password);
      await work.getByRole("button", { name: "Aanmelden" }).click();
      if (!code) return;
      await work.getByLabel("Code", { exact: true }).fill(code);
      await work.getByRole("checkbox", { name: /Onthoud dit toestel 7 dagen/ }).check();
      await work.getByRole("button", { name: "Verder" }).click();
    };
    await signIn(codes[0]);
    await work.waitForURL("**/admin");
    await signIn();
    await work.waitForURL("**/admin");

    // Phone lost: the platform administrator resets it, the person is signed out and sets it up again.
    const { rows } = await db.query<{ id: string }>('SELECT m.id FROM "OrganizationMembership" m JOIN "User" u ON u.id = m."userId" WHERE u.email = $1 AND m."organizationId" = $2', [staff.email, school.id]);
    await row.getByRole("button", { name: `Beheren: ${school.name}` }).or(row.getByRole("link", { name: `Beheren: ${school.name}` })).click();
    await page.waitForURL("**/admin");
    await page.goto(`/admin/employees/${rows[0]!.id}`);
    await page.locator("summary[aria-label^='Meer acties']").click();
    await page.getByRole("button", { name: "Tweestapslogin terugzetten…" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Terugzetten", exact: true }).click();
    await expect(page.getByText("Tweestapslogin teruggezet")).toBeVisible();
    await signIn();
    await work.waitForURL("**/security");
    const audit = await db.query<{ action: string }>(`SELECT action FROM "AuditEvent" WHERE "organizationId" = $1 AND action::text LIKE 'TWO_FACTOR%' ORDER BY "createdAt"`, [school.id]);
    expect(audit.rows.map(({ action }) => action)).toEqual(["TWO_FACTOR_REQUIRED_ENABLED", "TWO_FACTOR_RESET"]);
  } finally {
    await db.query('UPDATE "Organization" SET "twoFactorRequired" = NULL WHERE id = $1', [school.id]);
    await db.query('DELETE FROM "TwoFactorCredential" WHERE "userId" = (SELECT id FROM "User" WHERE email = $1)', [staff.email]);
    await db.query('UPDATE "User" SET "platformAdmin" = false WHERE email = $1', [platform.email]);
    await db.end();
    await context.close();
  }
});
