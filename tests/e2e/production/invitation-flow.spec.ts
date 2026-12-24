import type { BrowserContext } from "@playwright/test";
import { readFile, rm } from "node:fs/promises";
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
  const dialog = page.getByRole("dialog", { name: "Leerlingen importeren" });
  await dialog.getByLabel("CSV-bestand").setInputFiles({
    name: "employees.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`email,name\n${email},First sign-in employee\n`),
  });
  await dialog.getByRole("button", { name: "Leerlingen importeren", exact: true }).click();
  await expect(page.getByText(email, { exact: true })).toBeVisible();

  const learnerContext = await browser.newContext({ baseURL, ignoreHTTPSErrors: true, httpCredentials: gatewayCredentials });
  try {
    const learner = await learnerContext.newPage();
    await learner.goto("/login");
    await learner.getByRole("link", { name: "Account activeren" }).click();
    await learner.getByLabel("E-mailadres", { exact: true }).fill(email);
    await learner.getByRole("button", { name: "Activatielink aanvragen" }).click();
    await expect(learner.getByRole("status")).toContainText("Als je account klaarstaat");
    await expect.poll(() => readFile(messagePath, "utf8").then(() => true, () => false)).toBe(true);
    const message = JSON.parse(await readFile(messagePath, "utf8")) as { to: string; textContent: string };
    expect(message.to).toBe(email);
    // Someone who asks for the link gets the mail only in the language of their own app.
    expect(message.textContent).toContain("Open de link");
    expect(message.textContent).not.toContain("Bağlantıyı açın");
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
  // The school does not know the language of the recipient: both, starting with the language of the sender.
  expect(message.textContent.indexOf("Open de link")).toBeGreaterThan(-1);
  expect(message.textContent.indexOf("Bağlantıyı açın")).toBeGreaterThan(message.textContent.indexOf("Open de link"));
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
    // v1.4.11 (#210): the lesson has its own screen; finishing it goes on to the quiz.
    await expect(learner.getByText("0 van 2 lessen af", { exact: true })).toBeVisible();
    await learner.getByRole("link", { name: "Begin met les 1" }).click();
    await learner.getByRole("button", { name: "Les afronden en verder" }).click();
    await expect(learner).toHaveURL(/\/quizzes\//);
    await learner.getByRole("button", { name: "Start de quiz" }).click();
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

test("a learner resets a forgotten password once, and the school can send a reset link (LMS-152)", async ({ page, browser, baseURL, e2e }) => {
  const id = crypto.randomUUID().replaceAll("-", "");
  const email = `lms116-${id}@example.test`;
  const firstPassword = `Ci-only-${crypto.randomUUID()}`;
  const newPassword = `Ci-reset-${crypto.randomUUID()}`;
  const directory = process.env.E2E_MAIL_DIRECTORY;
  if (!directory) throw new Error("CI fixture mailbox is unavailable.");
  const messagePath = join(directory, `${id}.json`);
  const nextLink = async () => {
    await expect.poll(() => readFile(messagePath, "utf8").then(() => true, () => false)).toBe(true);
    const message = JSON.parse(await readFile(messagePath, "utf8")) as { to: string; textContent: string };
    await rm(messagePath);
    expect(message.to).toBe(email);
    const link = message.textContent.split("\n").find((line) => line.startsWith("https://"));
    if (!link) throw new Error("The captured email did not contain a link.");
    return link;
  };

  await login(page, e2e.users.adminA);
  const created = await apiRequest(page, "/api/organizations/employees", "POST", { name: "Reset learner", email });
  expect(created.status).toBe(201);
  const employeeId = (created.body as { employee: { id: string } }).employee.id;
  expect((await apiRequest(page, `/api/organizations/employees/${employeeId}/invitation`, "POST", {})).status).toBe(201);

  let guestContext: BrowserContext | undefined;
  const learnerContext = await browser.newContext({ baseURL, ignoreHTTPSErrors: true, httpCredentials: gatewayCredentials });
  try {
    const learner = await learnerContext.newPage();
    await learner.goto(await nextLink());
    await learner.getByLabel("Wachtwoord", { exact: true }).fill(firstPassword);
    await learner.getByLabel("Bevestig je wachtwoord", { exact: true }).fill(firstPassword);
    await learner.getByRole("button", { name: "Account activeren" }).click();
    await expect(learner.getByRole("status").filter({ hasText: "Je account is actief" })).toBeVisible();
    await login(learner, { email, password: firstPassword, role: "MEMBER" });

    // Self-service from the sign-in page; an unknown address gets the same answer.
    // A fresh browser without a session, because /login redirects signed-in people.
    guestContext = await browser.newContext({ baseURL, ignoreHTTPSErrors: true, httpCredentials: gatewayCredentials });
    const other = await guestContext.newPage();
    await other.goto("/login");
    const unknown = await apiRequest(other, "/api/auth/password-reset/request", "POST", { email: "missing@example.test" });
    expect(unknown).toEqual({ status: 202, body: { accepted: true } });
    await other.getByRole("link", { name: "Wachtwoord vergeten?" }).click();
    await other.getByLabel("E-mailadres", { exact: true }).fill(email);
    await other.getByRole("button", { name: "Herstellink aanvragen" }).click();
    await expect(other.getByRole("status")).toContainText("Als dit adres bij een account hoort");
    const resetLink = await nextLink();
    expect(new URL(resetLink).pathname).toBe("/auth/reset-password");
    await other.goto(resetLink);
    await other.getByLabel("Nieuw wachtwoord", { exact: true }).fill(newPassword);
    await other.getByLabel("Bevestig je wachtwoord", { exact: true }).fill(newPassword);
    await other.getByRole("button", { name: "Wachtwoord opslaan" }).click();
    await expect(other.getByRole("status").filter({ hasText: "Je wachtwoord is gewijzigd" })).toBeVisible();

    // The old session is gone, the link works once, and the new password signs in.
    await learner.goto("/learn");
    await expect(learner).toHaveURL(/\/login/);
    const reuse = await guestContext.newPage();
    await reuse.goto(resetLink);
    await expect(reuse.getByRole("alert").filter({ hasText: "al gebruikt" })).toBeVisible();
    await login(learner, { email, password: newPassword, role: "MEMBER" });

    // Sent by the school.
    await page.goto(`/admin/employees/${employeeId}`);
    await page.locator(".person-hero summary").click();
    await page.getByRole("button", { name: "Herstellink sturen" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Herstellink verstuurd" })).toBeVisible();
    expect(new URL(await nextLink()).pathname).toBe("/auth/reset-password");
  } finally {
    await guestContext?.close();
    await learnerContext.close();
  }
});
