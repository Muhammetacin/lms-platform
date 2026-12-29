import { Pool } from "pg";
import { validateE2EDatabaseUrl } from "./support/database-url.ts";
import { expect, test } from "./support/fixtures.ts";
import { apiRequest, assertNoHorizontalOverflow, login, chooseOption } from "./support/flows.ts";

// v1.4.27 (#215d): AI-assistent en auditlog in Kademe 2.0-stijl.
test("only the platform administrator switches the AI on and sees the budget; the directeur sees on or off", async ({ page, browser, baseURL, e2e }) => {
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  try {
    await db.query('UPDATE "User" SET "platformAdmin" = true WHERE email = $1', [e2e.users.ownerA.email]);
    await login(page, e2e.users.ownerA, "/platform");
    await page.goto("/admin/ai");
    await expect(page.getByRole("heading", { name: "AI-assistent", level: 1 })).toBeVisible();
    // v1.6.1: the workplace says the AI is off and leads the platform administrator to the settings tab.
    await expect(page.getByRole("heading", { name: "De AI-assistent staat nog niet aan voor jullie school" })).toBeVisible();
    await page.getByRole("link", { name: "Naar Instellingen" }).click();
    await expect(page).toHaveURL(/tab=instellingen/);
    const toggle = page.getByRole("switch", { name: "AI-assistent inschakelen voor leraren" });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await page.getByLabel("Maandbudget voor de school (in dollar)").fill("5");
    await chooseOption(page.getByLabel("AI-model"), "Snel en zuinig");
    await page.getByRole("button", { name: "Opslaan" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Instellingen opgeslagen." })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("switch", { name: "AI-assistent inschakelen voor leraren" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("progressbar", { name: "Verbruik van het maandbudget" })).toHaveAttribute("aria-valuemax", "500");
    await expect(page.getByLabel("AI-model")).toHaveText("Snel en zuinig");
    await page.setViewportSize({ width: 375, height: 812 });
    await assertNoHorizontalOverflow(page);

    // Dezelfde persoon als gewone directeur, en een schoolbeheerder: geen budget, verbruik, model of schakelaar.
    await db.query('UPDATE "User" SET "platformAdmin" = false WHERE email = $1', [e2e.users.ownerA.email]);
    const admin = await (await browser.newContext({ baseURL })).newPage();
    await login(admin, e2e.users.adminA);
    for (const staff of [page, admin]) {
      const response = await staff.goto("/admin/ai");
      // Ook niet verstopt in de broncode van de pagina.
      expect(await response!.text()).not.toMatch(/budget|bütçe|claude-/i);
      // AI is on but the e2e server has no API key, so the school sees the off card, never the settings.
      await expect(staff.getByRole("heading", { name: "De AI-assistent staat nog niet aan voor jullie school" })).toBeVisible();
      await expect(staff.getByRole("link", { name: "Instellingen" })).toHaveCount(0);
      const settingsTab = await staff.goto("/admin/ai?tab=instellingen");
      expect(await settingsTab!.text()).not.toMatch(/budget|bütçe|claude-/i);
      await expect(staff.getByRole("switch")).toHaveCount(0);
      // v1.6.0: at most the usage as a percentage, never the budget.
      await expect(staff.getByRole("progressbar", { name: "Verbruik van het maandbudget" })).toHaveCount(0);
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

// v1.6.1: AI-werkplek, "Eerder gemaakt". A proposal opens in the normal quiz builder and can be thrown away.
test("an AI proposal is reviewed in the quiz builder from Eerder gemaakt and can be thrown away", async ({ page, e2e }) => {
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  let courseId: string | null = null;
  try {
    await login(page, e2e.users.ownerA);
    const created = await apiRequest(page, "/api/organizations/courses", "POST", { title: `AI-werkplek ${crypto.randomUUID().slice(0, 6)}`, description: "Voorstel nakijken" });
    expect(created.status).toBe(201);
    courseId = (created.body as { course: { id: string } }).course.id;
    const courseModule = (await apiRequest(page, `/api/organizations/courses/${courseId}/modules`, "POST", { title: "Module", description: null })).body as { module: { id: string } };
    const quiz = (await apiRequest(page, `/api/organizations/courses/${courseId}/modules/${courseModule.module.id}/lessons`, "POST", { title: "Letters", type: "QUIZ" })).body as { lesson: { id: string } };
    const owner = (await db.query<{ id: string }>('SELECT id FROM "User" WHERE email = $1', [e2e.users.ownerA.email])).rows[0];
    const question = "Hoeveel letters heeft het Turkse alfabet?";
    await db.query(
      `INSERT INTO "AiGeneration" (id, "organizationId", "userId", kind, status, model, "sourceLessonIds", request, output, "updatedAt")
       VALUES (gen_random_uuid(), $1, $2, 'QUIZ', 'DRAFT', 'claude-sonnet-5-5', '{}', $3, $4, now())`,
      [e2e.organizationA.id, owner.id, JSON.stringify({ quizLessonId: quiz.lesson.id, questionCount: 1 }),
        JSON.stringify([{ type: "SINGLE", prompt: question, options: ["29", "26", "31"], correctIndex: 0 }])],
    );

    await page.goto("/admin/ai?tab=eerder");
    const row = page.getByRole("listitem").filter({ hasText: "Quiz · Letters" });
    await expect(row).toContainText("Nog nakijken");
    await page.setViewportSize({ width: 375, height: 812 });
    await assertNoHorizontalOverflow(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await row.getByRole("link", { name: /Openen/ }).click();
    await expect(page).toHaveURL(/voorstel=/);
    await expect(page.getByRole("heading", { name: "Voorstel van de AI nakijken" })).toBeVisible();
    await expect(page.getByLabel("Vraagtekst").first()).toHaveValue(question);
    await page.getByRole("button", { name: "Weggooien" }).click();
    await expect(page).not.toHaveURL(/voorstel=/);
    await expect(page.getByRole("heading", { name: "Voorstel van de AI nakijken" })).toHaveCount(0);
    const stored = await db.query<{ status: string; output: unknown }>('SELECT status, output FROM "AiGeneration" WHERE "organizationId" = $1', [e2e.organizationA.id]);
    expect(stored.rows).toEqual([{ status: "DISCARDED", output: null }]);
    await page.goto("/admin/ai?tab=eerder");
    await expect(page.getByRole("listitem").filter({ hasText: "Quiz · Letters" })).toContainText("Weggegooid");
  } finally {
    await db.query('DELETE FROM "AiGeneration" WHERE "organizationId" = $1', [e2e.organizationA.id]);
    if (courseId) await db.query('DELETE FROM "Course" WHERE id = $1', [courseId]);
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
