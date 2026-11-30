import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "../support/fixtures.ts";
import { addLesson, addModule, apiRequest, createCourse, login, saveLessonText } from "../support/flows.ts";

const gatewayCredentials = { username: "activation-test", password: "gateway-credential" };

test("a CSV-imported employee requests their first password from the sign-in page", async ({ page, browser, baseURL, e2e }) => {
  const invitationId = crypto.randomUUID().replaceAll("-", "");
  const email = `lms116-${invitationId}@example.test`;
  const password = `Ci-only-${crypto.randomUUID()}`;
  const directory = process.env.E2E_MAIL_DIRECTORY;
  if (!directory) throw new Error("CI fixture mailbox is unavailable.");
  const messagePath = join(directory, `${invitationId}.json`);

  await login(page, e2e.users.adminA);
  await page.goto("/admin/employees");
  await page.getByRole("button", { name: "CSV importeren" }).click();
  const dialog = page.getByRole("dialog", { name: "Medewerkers importeren" });
  await dialog.getByLabel("CSV-bestand").setInputFiles({
    name: "employees.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`email,name\n${email},First sign-in employee\n`),
  });
  await dialog.getByRole("button", { name: "Medewerkers importeren", exact: true }).click();
  await expect(page.getByText(email, { exact: true })).toBeVisible();

  const learnerContext = await browser.newContext({ baseURL, ignoreHTTPSErrors: true, httpCredentials: gatewayCredentials });
  try {
    const learner = await learnerContext.newPage();
    await learner.goto("/login");
    await learner.getByRole("link", { name: "Eerste keer aanmelden?" }).click();
    await learner.getByLabel("E-mailadres", { exact: true }).fill(email);
    await learner.getByRole("button", { name: "Activatielink aanvragen" }).click();
    await expect(learner.getByRole("status")).toContainText("Als je account klaarstaat");
    await expect.poll(() => readFile(messagePath, "utf8").then(() => true, () => false)).toBe(true);
    const message = JSON.parse(await readFile(messagePath, "utf8")) as { to: string; textContent: string };
    expect(message.to).toBe(email);
    const link = message.textContent.split("\n").find((line) => line.startsWith("https://"));
    if (!link) throw new Error("The captured first sign-in email did not contain an activation link.");

    const unknown = await apiRequest(learner, "/api/auth/invitations/request", "POST", { email: "missing@example.test" });
    expect(unknown.status).toBe(202);
    expect(unknown.body).toEqual({ accepted: true });

    await learner.goto(link);
    await learner.getByLabel("Wachtwoord", { exact: true }).fill(password);
    await learner.getByLabel("Bevestig je wachtwoord", { exact: true }).fill(password);
    await learner.getByRole("button", { name: "Account activeren" }).click();
    await expect(learner.getByRole("status")).toContainText("Je account is actief");
    await login(learner, { email, password, role: "MEMBER" });
  } finally {
    await learnerContext.close();
  }
});

test("a newly invited employee activates once and completes a course visible in reporting", async ({ page, browser, baseURL, e2e }) => {
  const invitationId = crypto.randomUUID().replaceAll("-", "");
  const email = `lms116-${invitationId}@example.test`;
  const name = `Invited employee ${invitationId.slice(0, 8)}`;
  const password = `Ci-only-${crypto.randomUUID()}`;

  await login(page, e2e.users.adminA);
  const created = await apiRequest(page, "/api/organizations/employees", "POST", { name, email });
  expect(created.status).toBe(201);
  const employeeId = (created.body as { employee: { id: string } }).employee.id;
  await page.goto(`/admin/employees/${employeeId}`);
  await page.getByRole("button", { name: "Activatie-uitnodiging versturen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Uitnodigingsmail geaccepteerd" })).toBeVisible();

  const directory = process.env.E2E_MAIL_DIRECTORY;
  if (!directory) throw new Error("CI fixture mailbox is unavailable.");
  const message = JSON.parse(await readFile(join(directory, `${invitationId}.json`), "utf8")) as {
    to: string;
    htmlContent: string;
    textContent: string;
  };
  expect(message.to).toBe(email);
  const link = message.textContent.split("\n").find((line) => line.startsWith("https://"));
  if (!link) throw new Error("The captured invitation did not contain an activation link.");
  const activationUrl = new URL(link);
  expect(activationUrl.origin).toBe(baseURL);
  expect(activationUrl.pathname).toBe("/auth/activate");
  expect(activationUrl.search).toBe("");
  expect(new URLSearchParams(activationUrl.hash.slice(1)).get("token")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(message.htmlContent.includes(`href="${link}"`)).toBe(true);

  const learnerContext = await browser.newContext({ baseURL, ignoreHTTPSErrors: true, httpCredentials: gatewayCredentials });
  try {
    const learner = await learnerContext.newPage();
    await learner.goto(link);
    await learner.getByLabel("Wachtwoord", { exact: true }).fill(password);
    await learner.getByLabel("Bevestig je wachtwoord", { exact: true }).fill(password);
    await learner.getByRole("button", { name: "Account activeren" }).click();
    await expect(learner.getByRole("status").filter({ hasText: "Je account is actief" })).toBeVisible();

    const secondUse = await learnerContext.newPage();
    await secondUse.goto(link);
    await expect(secondUse.getByRole("alert").filter({ hasText: "Deze activatielink is al gebruikt." })).toBeVisible();
    await secondUse.close();

    const title = `Invitation flow ${invitationId.slice(0, 8)}`;
    const { courseId } = await createCourse(page, title);
    const courseApi = `/api/organizations/courses/${courseId}`;
    const moduleTitle = "Getting started";
    const lessonTitle = "Introduction";
    const quizTitle = "Knowledge check";
    await addModule(page, moduleTitle);
    await addLesson(page, moduleTitle, lessonTitle);
    await saveLessonText(page, lessonTitle, "Read this lesson before taking the quiz.");
    const quizId = await addLesson(page, moduleTitle, quizTitle, "QUIZ");
    expect((await apiRequest(page, `${courseApi}/quizzes/${quizId}`, "PUT", {
      questions: [{ prompt: "What should you do after reading?", options: ["Take the quiz", "Close the course"], correctIndex: 0 }],
    })).status).toBe(200);
    expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(200);
    expect((await apiRequest(page, `${courseApi}/assignments`, "PUT", {
      type: "member", targetId: employeeId,
    })).status).toBe(200);

    await login(learner, { email, password, role: "MEMBER" });
    await learner.getByRole("link", { name: title, exact: true }).click();
    await learner.getByRole("button", { name: "Markeer als afgerond" }).click();
    await expect(learner.getByText("1 van 2 lessen afgerond")).toBeVisible();
    await learner.getByRole("link", { name: "Quiz maken" }).click();
    await learner.getByRole("radio", { name: "Take the quiz" }).check();
    await learner.getByRole("button", { name: "Quiz indienen" }).click();
    await expect(learner.getByRole("status").filter({ hasText: /1 van 1/ })).toBeVisible();

    await page.goto(`/admin/reports/${courseId}`);
    const row = page.getByRole("row").filter({ hasText: email });
    await expect(row.getByRole("cell", { name: "Afgerond", exact: true })).toBeVisible();
    await expect(row.getByText("2 van 2 lessen afgerond")).toBeVisible();
    await expect(row.getByText("Knowledge check · 1 van 1")).toBeVisible();
  } finally {
    await learnerContext.close();
  }
});
