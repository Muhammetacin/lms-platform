import { Pool } from "pg";
import type { Page } from "@playwright/test";
import { expect, test } from "./support/fixtures.ts";
import { apiRequest, login } from "./support/flows.ts";
import { assertCurrentDatabase, validateE2EDatabaseUrl } from "./support/database-url.ts";

/**
 * LMS-156 (#166): rolproef. One account switches through the four school roles and tries what
 * docs/REGELS.md §1.2 allows and forbids. The server must refuse, not only hide the button.
 */
type Role = "MEMBER" | "COACH" | "ADMIN" | "OWNER";
const rank: Record<Role, number> = { MEMBER: 1, COACH: 2, ADMIN: 3, OWNER: 4 };
const atLeast = (role: Role, minimum: Role) => rank[role] >= rank[minimum];

async function database() {
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  const result = await db.query<{ name: string }>("SELECT current_database() AS name");
  assertCurrentDatabase(result.rows[0]?.name ?? "");
  return db;
}

async function status(page: Page, path: string, method = "GET", body?: unknown, headers?: Record<string, string>) {
  return (await apiRequest(page, path, method, body, headers)).status;
}

test("each school role gets exactly the rights of the rules document", async ({ page, e2e }) => {
  test.setTimeout(120_000);
  const db = await database();
  const email = e2e.users.memberA.email;
  const setRole = (role: Role) => db.query(
    'UPDATE "OrganizationMembership" SET role = $1 WHERE "userId" = (SELECT id FROM "User" WHERE email = $2)',
    [role, email],
  );
  try {
    await login(page, e2e.users.memberA);
    for (const role of ["MEMBER", "COACH", "ADMIN", "OWNER"] as const) {
      await setRole(role);
      const allowed = (minimum: Role, ok = 200) => (atLeast(role, minimum) ? ok : 403);
      await test.step(role, async () => {
        // Ledenlijst: de school ziet iedereen, een leerling alleen zichzelf (LMS-156), een leraar ook zijn klassen (hier geen).
        const list = await apiRequest(page, "/api/organizations/employees", "GET");
        expect(list.status, "employees").toBe(200);
        const emails = (list.body as { employees: Array<{ email: string }> }).employees.map(({ email: address }) => address);
        if (role === "MEMBER" || role === "COACH") expect(emails, "a learner, or a teacher without a class, sees only themselves").toEqual([email]);
        else expect(emails.length, "staff see the school").toBeGreaterThan(1);
        // Klassen en leden beheren: schoolbeheerder en hoger. Het gearchiveerd-filter vraagt hetzelfde recht.
        expect(await status(page, "/api/organizations/teams?status=archived"), "archived classes").toBe(allowed("ADMIN"));
        expect(await status(page, "/api/organizations/employees", "POST", {}), "add member").toBe(allowed("ADMIN", 400));
        // Cursussen beheren en klasbadges: leraar en hoger.
        expect(await status(page, "/api/organizations/courses"), "courses").toBe(allowed("COACH"));
        expect(await status(page, "/api/organizations/class-badges"), "class badges").toBe(allowed("COACH"));
        // Schoolnaam wijzigen: alleen de directeur (v1.2.13). Same name, so nothing changes.
        expect(await status(page, "/api/organizations/settings", "PATCH", { name: e2e.organizationA.name }), "settings").toBe(allowed("OWNER"));
        // AI-instellingen: personeel ziet alleen of de assistent aanstaat; budget, model en wijzigen zijn alleen voor de platformbeheerder.
        const ai = await apiRequest(page, "/api/organizations/ai-settings", "GET");
        expect(ai.status, "ai settings").toBe(allowed("COACH"));
        if (ai.status === 200) expect(ai.body, "ai: on or off and a usage percentage, never budget or model").toEqual({ canManage: false, enabled: expect.any(Boolean), usagePercent: expect.any(Number) });
        expect(await status(page, "/api/organizations/ai-settings", "PUT", { enabled: true, monthlyBudgetCents: 100, dailyLimitPerMember: 5 }), "ai manage").toBe(403);
        // Eigen meldingen: personeel (v1.5.4). Meldingen van de school: alleen de directeur. Triage: alleen de platformbeheerder.
        expect(await status(page, "/api/feedback"), "own feedback").toBe(allowed("COACH"));
        expect(await status(page, "/api/feedback?scope=school"), "school feedback").toBe(allowed("OWNER"));
        expect(await status(page, "/api/platform/feedback"), "platform triage").toBe(403);
        // Een andere school: altijd geweigerd, ook als directeur.
        expect(await status(page, "/api/organizations/employees", "GET", undefined, { "x-lms-organization": e2e.organizationB.id }), "foreign school").toBe(403);
      });

      // Pagina's: rapporten (schoolbeheerder+) en auditlog (directeur). A learner is sent to /learn.
      if (role !== "MEMBER") {
        await page.goto("/admin/reports");
        await expect(page.getByRole("heading", { name: "Geen toegang" }), `reports ${role}`).toHaveCount(atLeast(role, "ADMIN") ? 0 : 1);
        await page.goto("/admin/audit");
        await expect(page.getByRole("heading", { name: "Geen toegang" }), `audit ${role}`).toHaveCount(atLeast(role, "OWNER") ? 0 : 1);
        // De scholenpagina is alleen voor de platformbeheerder (v1.2.13); de directeur wijzigt de naam op het dashboard.
        await page.goto("/organizations");
        await expect(page, `schools ${role}`).toHaveURL("/admin");
        await expect(page.getByRole("link", { name: "Scholen", exact: true }), `schools link ${role}`).toHaveCount(0);
        await expect(page.getByRole("textbox", { name: "Schoolnaam" }), `school name ${role}`).toHaveCount(role === "OWNER" ? 1 : 0);
      } else {
        await page.goto("/organizations");
        await expect(page, "schools MEMBER").toHaveURL("/learn");
      }
    }
  } finally {
    await setRole("MEMBER");
    await db.end();
  }
});

test("without a session every protected API answers 401 and never data", async ({ request }) => {
  for (const path of [
    "/api/organizations/employees",
    "/api/organizations/courses",
    "/api/organizations/ai-settings",
    "/api/feedback",
    "/api/platform/feedback",
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(401);
  }
});

test("a directeur of another school cannot open school A by id", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerB);
  for (const path of ["/api/organizations/employees", "/api/organizations/courses", "/api/organizations/teams"]) {
    expect(await status(page, path, "GET", undefined, { "x-lms-organization": e2e.organizationA.id }), path).toBe(403);
  }
});
