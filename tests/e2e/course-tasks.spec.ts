import { expect, test } from "./support/fixtures.ts";
import { addLesson, addModule, apiRequest, createCourse, lessonCard, login } from "./support/flows.ts";

test("a required task counts after approval and returned work can be resubmitted", async ({ page, browser, baseURL, e2e }) => {
  test.setTimeout(60_000);
  await login(page, e2e.users.adminA);
  const title = `LMS-119 ${crypto.randomUUID().slice(0, 8)}`;
  const { courseId } = await createCourse(page, title);
  const courseApi = `/api/organizations/courses/${courseId}`;
  await addModule(page, "Praktijk");
  const lessonId = await addLesson(page, "Praktijk", "Praktijktaak", "TASK");
  const taskPath = `/learn/courses/${courseId}/tasks/${lessonId}`;
  const submissions = `/api${taskPath}/submissions`;
  expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(409);
  await lessonCard(page, "Praktijktaak").getByRole("button", { name: "Inhoud bewerken" }).click();
  await page.getByRole("textbox", { name: "Taakinstructies" }).fill("Beschrijf je aanpak.");
  await page.getByRole("button", { name: "Lesinhoud opslaan" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Lesinhoud opgeslagen" })).toBeVisible();
  expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(200);

  const employees = (await apiRequest(page, "/api/organizations/employees", "GET")).body as {
    employees: Array<{ id: string; email: string }>;
  };
  const assignment = { type: "member", targetId: employees.employees.find(({ email }) => email === e2e.users.memberA.email)!.id };
  const learnerContext = await browser.newContext({ baseURL });
  const foreignContext = await browser.newContext({ baseURL });
  try {
    const learner = await learnerContext.newPage();
    await login(learner, e2e.users.memberA);
    expect((await learner.goto(taskPath))?.status()).toBe(404);
    expect((await apiRequest(learner, submissions, "POST", { requestId: crypto.randomUUID(), text: "Niet toegewezen" })).status).toBe(404);
    expect((await apiRequest(page, `${courseApi}/assignments`, "PUT", assignment)).status).toBe(200);
    await learner.goto(`/learn/courses/${courseId}`);
    await learner.getByRole("link", { name: "Begin met les 1" }).click();
    await expect(learner.getByText("Beschrijf je aanpak.")).toBeVisible();
    expect((await apiRequest(learner, `/api/learn/courses/${courseId}/lessons/${lessonId}/completion`, "PUT", {})).status).toBe(404);

    await learner.getByRole("textbox", { name: "Jouw antwoord" }).fill("Eerste antwoord.");
    await learner.getByRole("button", { name: "Taak indienen" }).click();
    await expect(learner.getByRole("heading", { name: "Wacht op beoordeling" })).toBeVisible();
    expect((await apiRequest(learner, submissions, "POST", { requestId: crypto.randomUUID(), text: "Dubbele inzending" })).status).toBe(409);

    await page.goto(`/admin/reports/${courseId}`);
    await expect(page.getByText("0 van 1 les afgerond", { exact: true })).toBeVisible();
    await page.goto(`/admin/courses/${courseId}`);
    await page.getByRole("link", { name: "Inzendingen beoordelen" }).click();
    const reviewPath = new URL(page.url()).pathname;
    const foreign = await foreignContext.newPage();
    await login(foreign, e2e.users.ownerB);
    expect((await foreign.goto(reviewPath))?.status()).toBe(404);

    await page.getByRole("button", { name: "Terugsturen" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Voeg geldige feedback toe" })).toBeVisible();
    await page.getByRole("textbox", { name: "Feedback" }).fill("Geef een concreet voorbeeld.");
    await page.getByRole("button", { name: "Terugsturen" }).click();
    await expect(page.getByText("Teruggestuurd", { exact: true })).toBeVisible();

    await learner.reload();
    await expect(learner.getByText(/Geef een concreet voorbeeld/)).toBeVisible();
    await learner.getByRole("textbox", { name: "Jouw antwoord" }).fill("Herwerkt antwoord met voorbeeld.");
    await learner.getByRole("button", { name: "Taak indienen" }).click();
    await expect(learner.getByRole("heading", { name: "Wacht op beoordeling" })).toBeVisible();
    // v1.4.13 (#215a): the teacher reviews from Nakijken, with a counter in the sidebar and one-click feedback.
    await page.goto("/admin");
    await expect(page.getByRole("region", { name: "Te doen" })).toBeVisible();
    await page.getByRole("navigation", { name: "Beheer" }).getByRole("link", { name: /^Nakijken \(\d+ wachten\)$/ }).click();
    await expect(page).toHaveURL(/\/admin\/nakijken$/);
    const item = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: title, exact: true }) });
    await expect(item).toHaveCount(1);
    await expect(item.getByText("Herwerkt antwoord met voorbeeld.")).toBeVisible();
    // The suggestions follow the chosen interface language only.
    await expect(item.getByRole("group", { name: "Snelle feedback" }).getByRole("button")).toHaveText(["Goed gedaan!", "Netjes gewerkt.", "Lees de opdracht nog eens goed.", "Schrijf nog wat meer."]);
    await item.getByRole("button", { name: "Goed gedaan!" }).click();
    await expect(item.getByRole("textbox", { name: "Feedback" })).toHaveValue("Goed gedaan!");
    await item.getByRole("button", { name: "Goedkeuren" }).click();
    // Reviewed work leaves the list Te beoordelen.
    await expect(item).toHaveCount(0);
    await page.getByRole("link", { name: "Goedgekeurd", exact: true }).click();
    await expect(page.getByRole("listitem").filter({ has: page.getByRole("link", { name: title, exact: true }) }).first()).toBeVisible();
    await page.goto(reviewPath);
    await expect(page.getByText("Goedgekeurd", { exact: true })).toBeVisible();

    await learner.reload();
    await expect(learner.getByRole("heading", { name: "Goedgekeurd" })).toBeVisible();
    // v1.4.11 (#210): earlier submissions are collapsed.
    await learner.getByText("Eerdere inzendingen (1)").click();
    await expect(learner.getByRole("heading", { name: "Teruggestuurd" })).toBeVisible();
    await expect(learner.getByRole("button", { name: "Taak indienen" })).toHaveCount(0);
    await page.goto(`/admin/reports/${courseId}`);
    await expect(page.getByText("1 van 1 les afgerond", { exact: true })).toBeVisible();
  } finally {
    await learnerContext.close();
    await foreignContext.close();
    await apiRequest(page, `${courseApi}/assignments`, "DELETE", assignment);
  }
});
