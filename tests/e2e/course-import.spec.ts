import { expect, test } from "./support/fixtures.ts";
import { apiRequest, login } from "./support/flows.ts";

test("a course file becomes a draft course that can be published after approval", async ({ page, e2e }) => {
  const title = `Kurs ${crypto.randomUUID().slice(0, 8)}`;
  const file = {
    format: "kademe-course", version: 1, title, description: "Elif ve besmele", award: "BADGE", aiContent: true,
    modules: [{ title: "Gün 1", lessons: [
      { title: "Elif dimdik durur", type: "TEXT", text: "Elif harf sırasının ilk harfidir. ا" },
      { title: "Üç selam", type: "TASK", text: "Üç kişiye selam ver.", criteria: ["Üç selam verdi"] },
      { title: "Günün quizi", type: "QUIZ", quiz: { questions: [{ prompt: "Bu harfin adı nedir? ا", options: ["Be", "Elif"], correctIndex: 1 }] } },
    ] }],
  };
  const upload = (content: unknown) => page.getByLabel("Cursusbestand (.json, tot 2 MB)").setInputFiles({
    name: "kurs.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(content)),
  });
  await login(page, e2e.users.adminA);
  await page.goto("/admin/courses/new");
  await page.getByText("Cursus uit een bestand laden", { exact: true }).click();

  await upload({ ...file, modules: [{ title: "Gün 1", lessons: [{ title: "Leeg", type: "TEXT", text: "" }] }] });
  await expect(page.getByRole("alert").filter({ hasText: "modules[1].lessons[1].text" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Deze cursus aanmaken" })).toHaveCount(0);

  await upload(file);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("Modules: 1 · Lessen: 3 · Quizzen: 1 (vragen: 1) · Opdrachten: 1")).toBeVisible();
  await page.getByRole("button", { name: "Deze cursus aanmaken" }).click();
  await page.waitForURL(/\/admin\/courses\/[0-9a-f-]{36}$/i);
  await expect(page.getByRole("heading", { name: "Elif dimdik durur", exact: true })).toBeVisible();

  const courseApi = `/api/organizations/courses/${new URL(page.url()).pathname.split("/").at(-1)}`;
  expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(409);
  expect((await apiRequest(page, `${courseApi}/ai-approval`, "POST", {})).status).toBe(200);
  expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(200);
});
