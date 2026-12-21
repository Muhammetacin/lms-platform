import { Pool } from "pg";
import { expect, test } from "./support/fixtures.ts";
import { apiRequest } from "./support/flows.ts";
import { assertCurrentDatabase, validateE2EDatabaseUrl } from "./support/database-url.ts";
import { PRIVACY_VERSION } from "../../src/lib/privacy-consent-core.ts";

/** LMS-179 (#228): nobody uses Kademe before confirming the current privacy statement. */
async function database() {
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  const result = await db.query<{ name: string }>("SELECT current_database() AS name");
  assertCurrentDatabase(result.rows[0]?.name ?? "");
  return db;
}

test("a learner confirms the privacy statement before the learning environment opens, and again after a change", async ({ page, e2e }) => {
  const db = await database();
  const { email, password } = e2e.users.memberA;
  try {
    await db.query('UPDATE "User" SET "privacyAcceptedVersion" = NULL, "privacyAcceptedAt" = NULL WHERE email = $1', [email]);

    await page.goto("/login");
    await page.getByLabel("E-mailadres").fill(email);
    await page.getByLabel("Wachtwoord").fill(password);
    await page.getByRole("button", { name: "Aanmelden" }).click();
    await page.waitForURL((url) => url.pathname === "/privacy/accept");
    await expect(page.getByRole("heading", { name: "Bevestigen dat je dit gelezen hebt" })).toBeVisible();

    // No way around the screen: pages send you back, and the API wants an explicit yes.
    for (const path of ["/learn", "/learn/profile", "/admin", "/"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/privacy\/accept$/);
    }
    expect((await apiRequest(page, "/api/auth/privacy-consent", "POST", { version: PRIVACY_VERSION })).status).toBe(400);
    expect((await apiRequest(page, "/api/auth/privacy-consent", "POST", { version: "2026-01-01", accepted: true })).status).toBe(409);

    await page.getByRole("button", { name: "Akkoord en verder" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Vink eerst aan" })).toBeVisible();
    await page.getByRole("checkbox", { name: /privacyverklaring gelezen/ }).check();
    await page.getByRole("button", { name: "Akkoord en verder" }).click();
    await page.waitForURL((url) => url.pathname === "/learn");

    const saved = await db.query<{ privacyAcceptedVersion: string | null; privacyAcceptedAt: Date | null }>(
      'SELECT "privacyAcceptedVersion", "privacyAcceptedAt" FROM "User" WHERE email = $1', [email]);
    expect(saved.rows[0]?.privacyAcceptedVersion).toBe(PRIVACY_VERSION);
    expect(saved.rows[0]?.privacyAcceptedAt).toBeInstanceOf(Date);
    await page.goto("/privacy/accept");
    await expect(page).toHaveURL(/\/learn$/);

    // The export shows when the statement was confirmed.
    const exported = await (await page.request.get("/api/learn/export")).json() as { person: { privacyStatementConfirmed: { version: string } | null } };
    expect(exported.person.privacyStatementConfirmed?.version).toBe(PRIVACY_VERSION);

    // A confirmation of an older statement no longer counts.
    await db.query('UPDATE "User" SET "privacyAcceptedVersion" = $2 WHERE email = $1', [email, "2026-12-15"]);
    await page.goto("/learn");
    await expect(page).toHaveURL(/\/privacy\/accept$/);

    // Not agreeing signs you out.
    await page.getByRole("button", { name: "Niet akkoord, uitloggen" }).click();
    await page.waitForURL((url) => url.pathname === "/login");
  } finally {
    await db.query('UPDATE "User" SET "privacyAcceptedVersion" = $2, "privacyAcceptedAt" = NOW() WHERE email = $1', [email, PRIVACY_VERSION]);
    await db.end();
  }
});

test("staff confirm too, and the public statement stays readable without signing in", async ({ page, e2e }) => {
  const db = await database();
  const { email, password } = e2e.users.adminA;
  try {
    await db.query('UPDATE "User" SET "privacyAcceptedVersion" = NULL, "privacyAcceptedAt" = NULL WHERE email = $1', [email]);
    await page.goto("/privacy/accept");
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/privacy");
    await expect(page.getByRole("link", { name: "Terug naar aanmelden" })).toBeVisible();

    await page.goto("/login");
    await page.getByLabel("E-mailadres").fill(email);
    await page.getByLabel("Wachtwoord").fill(password);
    await page.getByRole("button", { name: "Aanmelden" }).click();
    await page.waitForURL((url) => url.pathname === "/privacy/accept");
    await page.goto("/admin/courses");
    await expect(page).toHaveURL(/\/privacy\/accept$/);
    await page.getByRole("checkbox", { name: /privacyverklaring gelezen/ }).check();
    await page.getByRole("button", { name: "Akkoord en verder" }).click();
    await page.waitForURL((url) => url.pathname === "/admin");
  } finally {
    await db.query('UPDATE "User" SET "privacyAcceptedVersion" = $2, "privacyAcceptedAt" = NOW() WHERE email = $1', [email, PRIVACY_VERSION]);
    await db.end();
  }
});
