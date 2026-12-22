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
    expect((await apiRequest(page, "/api/platform/two-factor", "POST", { action: "start", password: admin.password })).status, "only the platformbeheerder").toBe(403);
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
