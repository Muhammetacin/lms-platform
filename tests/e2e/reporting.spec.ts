import { expect, test } from "./support/fixtures.ts";
import { addLesson, addModule, apiRequest, assertNoHorizontalOverflow, createCourse, login } from "./support/flows.ts";

test("administrators filter course reports and see the latest quiz score for current assignees", async ({ page, browser, baseURL, e2e }) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const title = `LMS-113 course ${suffix}`;
  const teamName = `LMS-113 klas ${suffix}`;
  await login(page, e2e.users.adminA);
  const { courseId } = await createCourse(page, title);
  const courseApi = `/api/organizations/courses/${courseId}`;
  const reportPath = `/admin/reports/${courseId}`;
  await addModule(page, "Report module");
  const quizId = await addLesson(page, "Report module", "Report quiz", "QUIZ");
  expect((await apiRequest(page, `${courseApi}/quizzes/${quizId}`, "PUT", {
    questions: [{ prompt: "Choose yes", options: ["Yes", "No"], correctIndex: 0 }],
  })).status).toBe(200);
  expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(200);

  const { employees } = (await apiRequest(page, "/api/organizations/employees", "GET")).body as {
    employees: Array<{ id: string; email: string }>;
  };
  const member = employees.find(({ email }) => email === e2e.users.memberA.email)!;
  const created = await apiRequest(page, "/api/organizations/teams", "POST", { name: teamName });
  expect(created.status).toBe(201);
  const { team } = created.body as { team: { id: string } };
  const teamApi = `/api/organizations/teams/${team.id}`;
  const direct = { type: "member", targetId: member.id };
  const group = { type: "team", targetId: team.id };
  const viewerContext = await browser.newContext({ baseURL });
  try {
    expect((await apiRequest(page, `${teamApi}/members`, "POST", { employeeId: member.id })).status).toBe(201);
    expect((await apiRequest(page, `${courseApi}/assignments`, "PUT", direct)).status).toBe(200);
    expect((await apiRequest(page, `${courseApi}/assignments`, "PUT", group)).status).toBe(200);

    await page.getByRole("link", { name: "Rapportage", exact: true }).click();
    const courseRow = page.getByRole("row").filter({ hasText: title });
    await page.getByLabel("Cursusnaam").fill(title.toUpperCase());
    const apply = page.getByRole("button", { name: "Filters toepassen" });
    await apply.click();
    await expect(page).toHaveURL((url) => url.searchParams.get("course") === title.toUpperCase());
    // v1.4.25 (#215d): leerlingen, gem. voortgang, nog niet gestart, bezig, afgerond, quizscore.
    await expect(courseRow.getByRole("cell")).toHaveText(["1", "0 %", "1", "0", "0", /Nog geen quizpogingen/]);
    await page.getByLabel("Klasnaam").fill(teamName);
    const status = page.locator(".filter-picker summary").filter({ hasText: "Voortgangsstatus" });
    const filterBoxes = await page.locator(".report-filters").locator("input[name='course'], input[name='team'], .filter-picker-value, .report-filter-actions a, .report-filter-actions button")
      .evaluateAll((controls) => controls.map((control) => {
        const { top, bottom } = control.getBoundingClientRect();
        return { top, bottom };
      }));
    expect(filterBoxes).toHaveLength(5);
    for (const box of filterBoxes) {
      expect(box.top).toBeCloseTo(filterBoxes[0].top, 0);
      expect(box.bottom).toBeCloseTo(filterBoxes[0].bottom, 0);
    }
    await status.click();
    const searchOptions = page.getByRole("searchbox", { name: "Zoek opties" });
    await searchOptions.fill("afger");
    await expect(page.getByRole("checkbox")).toHaveCount(1);
    const completedStatus = page.getByRole("checkbox", { name: "Afgerond" });
    await expect(completedStatus).toHaveCSS("appearance", "none");
    await expect(completedStatus).toHaveCSS("width", "18px");
    const uncheckedBackground = await completedStatus.evaluate((element) => getComputedStyle(element).backgroundColor);
    await completedStatus.focus();
    await completedStatus.press("Space");
    await expect(completedStatus).toBeChecked();
    await expect(completedStatus).not.toHaveCSS("background-color", uncheckedBackground);
    await searchOptions.fill("");
    await page.getByRole("checkbox", { name: "Bezig" }).check();
    await searchOptions.press("Escape");
    await expect(status).toContainText("Afgerond");
    await apply.click();
    await expect(page.getByText("Geen gepubliceerde cursussen voor deze filters.")).toBeVisible();

    const viewer = await viewerContext.newPage();
    await login(viewer, e2e.users.memberA);
    await viewer.goto(reportPath);
    await expect(viewer.getByRole("heading", { name: "Geen toegang" })).toBeVisible();
    const attemptPath = `/api/learn/courses/${courseId}/quizzes/${quizId}/attempts`;
    for (const choice of [0, 1]) {
      expect((await apiRequest(viewer, attemptPath, "POST", {
        submissionId: crypto.randomUUID(), selections: [choice],
      })).status).toBe(200);
    }

    await page.reload();
    await expect(courseRow.getByRole("cell")).toHaveText(["1", "100 %", "0", "0", "1", /^100 %\s*1 deelnemer$/]);
    // v1.4.25 (#215d): downloaden als CSV met dezelfde filters; een leerling krijgt geen bestand.
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Downloaden (CSV)" }).click();
    const csv = await (await download).createReadStream().then(async (stream) => {
      const chunks: Buffer[] = [];
      for await (const chunk of stream) chunks.push(Buffer.from(chunk));
      return Buffer.concat(chunks).toString("utf8");
    });
    expect(csv.startsWith("\uFEFF\"Cursus\";")).toBe(true);
    expect(csv).toContain(`"${title}";"1";"0";"0";"1";"100";"100";"1"`);
    expect((await viewer.request.get(`/admin/reports/export`)).status()).toBe(403);
    const courseDetail = courseRow.getByRole("link", { name: title });
    for (const width of [320, 375, 768]) {
      await page.setViewportSize({ width, height: 812 });
      await assertNoHorizontalOverflow(page);
      await expect(courseRow).toHaveCSS("display", "grid");
      const completed = courseRow.locator('td[data-column="completed"]');
      await completed.scrollIntoViewIfNeeded();
      await expect(completed).toBeInViewport();
      await expect(completed).toHaveAttribute("data-label", "Afgerond");
    }
    await courseDetail.focus();
    await courseDetail.press("Enter");
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await expect(page.getByLabel("Klasnaam")).toHaveValue(teamName);
    const learner = page.getByRole("row").filter({ hasText: member.email });
    await expect(learner.getByRole("cell")).toHaveText(["Afgerond", "1 van 1 les afgerond", "Report quiz · 0 van 1"]);
    await page.setViewportSize({ width: 375, height: 812 });
    await assertNoHorizontalOverflow(page);
    await expect(learner).toHaveCSS("display", "grid");
    await learner.scrollIntoViewIfNeeded();
    await expect(learner.getByText("Afgerond", { exact: true })).toBeInViewport();
    await expect(learner.getByText("Report quiz · 0 van 1")).toBeVisible();

    expect((await apiRequest(page, `${courseApi}/assignments`, "DELETE", group)).status).toBe(200);
    await page.reload();
    await expect(learner).toBeVisible();
    expect((await apiRequest(page, `${courseApi}/assignments`, "DELETE", direct)).status).toBe(200);
    await page.reload();
    await expect(page.getByText("Geen leerlingen met toegang voor deze filters.")).toBeVisible();

    expect((await apiRequest(viewer, "/api/auth/logout", "POST", {})).status).toBe(200);
    await login(viewer, e2e.users.ownerB);
    expect((await viewer.goto(reportPath))?.status()).toBe(404);
    await viewer.goto("/admin/reports");
    await expect(viewer.getByText(title, { exact: true })).toHaveCount(0);
  } finally {
    await viewerContext.close();
    await apiRequest(page, `${courseApi}/assignments`, "DELETE", direct);
    await apiRequest(page, teamApi, "DELETE", {});
  }
});
