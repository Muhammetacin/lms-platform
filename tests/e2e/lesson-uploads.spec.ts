import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import { expect, test } from "./support/fixtures.ts";
import { assertCurrentDatabase, validateE2EDatabaseUrl } from "./support/database-url.ts";
import { addLesson, addModule, apiRequest, createCourse, lessonCard, login } from "./support/flows.ts";

const tinyPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM1sAAAAASUVORK5CYII=", "base64");
const fixtures = resolve("tests/e2e/fixtures/lesson-media");

/** LMS-183: a video that was uploaded before uploading was switched off. */
async function storeVideo(lessonId: string, name: string, bytes: Buffer) {
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  try {
    const result = await db.query<{ name: string }>("SELECT current_database() AS name");
    assertCurrentDatabase(result.rows[0]?.name ?? "");
    await db.query('INSERT INTO "LessonUpload" ("lessonId", name, "mediaType", bytes) VALUES ($1, $2, $3, $4)', [lessonId, name, "video/webm", bytes]);
  } finally {
    await db.end();
  }
}

test("a course serves uploaded images, playable video and private document downloads", async ({ page, browser, baseURL, e2e }) => {
  test.setTimeout(90_000);
  await login(page, e2e.users.adminA);
  const { courseId } = await createCourse(page, `Uploads ${crypto.randomUUID().slice(0, 8)}`);
  const courseApi = `/api/organizations/courses/${courseId}`;
  await addModule(page, "Lesbestanden");
  const uploads = [
    { type: "IMAGE", title: "Illustratie", filename: "Scherm\u00adafbeelding 2026-11-30 om 18.14.48.png", mimeType: "image/png", bytes: tinyPng },
    { type: "VIDEO", title: "Videoles", filename: "clip.webm", mimeType: "video/webm", bytes: await readFile(resolve(fixtures, "clip.webm")) },
    { type: "PDF", title: "PDF-les", filename: "handout.pdf", mimeType: "application/pdf", bytes: await readFile(resolve(fixtures, "handout.pdf")) },
    { type: "PDF", title: "Word-les", filename: "handout.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes: await readFile(resolve(fixtures, "handout.docx")) },
  ] as const;
  const assets: string[] = [];
  const lessonIds: string[] = [];
  for (const asset of uploads) {
    const id = await addLesson(page, "Lesbestanden", asset.title, asset.type);
    assets.push(`/api/courses/${courseId}/lesson-files/${id}`);
    lessonIds.push(id);
    const lesson = lessonCard(page, asset.title);
    await expect(lesson.getByText("Lesbestand uploaden", { exact: true })).toHaveCount(0);
    await lesson.getByRole("button", { name: "Inhoud bewerken" }).click();
    const dialog = page.getByRole("dialog", { name: /Bron bewerken/ });
    if (asset.type === "VIDEO") {
      // LMS-183 (#262): no new video files, only a link; a stored video keeps working.
      await expect(dialog.getByRole("radio", { name: "Bestand uploaden" })).toHaveCount(0);
      await expect(dialog.getByText("Videobestanden uploaden kan voorlopig niet.")).toBeVisible();
      await expect(dialog.getByLabel("URL van de bron")).toBeVisible();
      const refused = await page.request.put(`${assets.at(-1)}?name=${asset.filename}`, {
        headers: { "Content-Type": "application/octet-stream", Origin: new URL(page.url()).origin }, data: asset.bytes,
      });
      expect([refused.status(), await refused.json()]).toEqual([403, { error: "video_upload_disabled" }]);
      await storeVideo(id, asset.filename, asset.bytes);
      await page.reload();
      await expect(lesson.getByText(asset.filename, { exact: true })).toBeVisible();
      await lesson.getByRole("button", { name: "Inhoud bewerken" }).click();
      await expect(dialog.getByRole("button", { name: "Bestand verwijderen" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      continue;
    }
    if (asset.type === "IMAGE") {
      await dialog.getByLabel("URL van de bron").fill("https://example.test/illustration.png");
      await dialog.getByRole("button", { name: "Lesinhoud opslaan" }).click();
      await expect(lesson.getByRole("link", { name: "Bron openen" })).toHaveAttribute("href", "https://example.test/illustration.png");
      await lesson.getByRole("button", { name: "Inhoud bewerken" }).click();
    }
    await dialog.getByRole("radio", { name: "Bestand uploaden" }).check();
    await expect(dialog.getByLabel("URL van de bron")).toHaveCount(0);
    const input = dialog.getByLabel("Bestand", { exact: true });
    const save = dialog.getByRole("button", { name: "Lesinhoud opslaan" });
    if (asset.type === "IMAGE") {
      await dialog.getByLabel("Alternatieve tekst").fill("Demobeeld");
      await input.setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("unrecognized image content") });
      await save.click();
      await expect(dialog.getByRole("alert")).toContainText("toegestaan formaat");
    }
    await input.setInputFiles({ name: asset.filename, mimeType: asset.mimeType, buffer: asset.bytes });
    await save.click();
    await expect(dialog).toHaveCount(0);
    await expect(lesson.getByText(asset.filename.replace("\u00ad", ""), { exact: true })).toBeVisible();
  }
  await page.goto(`/courses/${courseId}/preview`);
  await expect(page.getByRole("img", { name: "Demobeeld" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Document downloaden" })).toHaveCount(2);
  expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(200);

  const learnerContext = await browser.newContext({ baseURL });
  const otherContext = await browser.newContext({ baseURL });
  try {
    const learner = await learnerContext.newPage();
    await login(learner, e2e.users.memberA);
    expect((await learner.request.get(assets[0]!)).status()).toBe(404);
    const list = await apiRequest(page, "/api/organizations/employees", "GET");
    const employees = (list.body as { employees: { id: string; email: string }[] }).employees;
    const member = employees.find(({ email }) => email === e2e.users.memberA.email)!;
    expect((await apiRequest(page, `${courseApi}/assignments`, "PUT", { type: "member", targetId: member.id })).status).toBe(200);
    // v1.4.11 (#210): every lesson has its own screen.
    const lessonPath = (index: number) => `/learn/courses/${courseId}/lessons/${lessonIds[index]}`;
    await learner.goto(lessonPath(0));
    await expect.poll(() => learner.getByRole("img", { name: "Demobeeld" }).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
    await learner.goto(lessonPath(1));
    const video = learner.locator("video");
    await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThan(0);
    const partial = await learner.request.get(assets[1]!, { headers: { Range: "bytes=0-17" } });
    expect(partial.status()).toBe(206);
    expect(await partial.body()).toEqual(uploads[1].bytes.subarray(0, 18));
    await learner.goto(lessonPath(2));
    await learner.getByRole("button", { name: "Document bekijken" }).click();
    const viewer = learner.getByRole("dialog", { name: "handout.pdf" });
    await expect(viewer.getByText("Bladzijde 1 van 1")).toBeVisible();
    // De tekst komt pas na het tekenen; er moet ook echt inkt op het blad staan.
    await expect(viewer.locator(".pdf-viewer__page .visually-hidden")).not.toBeEmpty();
    expect(await viewer.locator("canvas").evaluate((canvas: HTMLCanvasElement) =>
      canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data.some((value, index) => index % 4 === 0 && value < 128))).toBe(true);
    await viewer.getByRole("button", { name: "Groter" }).click();
    await expect(viewer.getByRole("status")).toHaveText("150%");
    await learner.keyboard.press("Escape");
    await expect(viewer).toHaveCount(0);
    await expect(learner.getByRole("link", { name: "Document downloaden" })).toHaveCount(1);
    // De leraar zet downloaden uit terwijl de cursus gepubliceerd is.
    await page.goto(`/admin/courses/${courseId}`);
    const allowDownload = page.getByRole("switch", { name: "Leerlingen mogen downloaden" });
    await expect(allowDownload).toHaveCount(1);
    await allowDownload.click();
    await expect(allowDownload).toHaveAttribute("aria-checked", "false");
    await learner.reload();
    await expect(learner.getByRole("button", { name: "Document bekijken" })).toBeVisible();
    await expect(learner.getByRole("link", { name: "Document downloaden" })).toHaveCount(0);
    expect((await learner.request.get(`${assets[2]}?download=1`)).status()).toBe(403);
    expect((await learner.request.get(assets[2]!, { headers: { "Sec-Fetch-Dest": "document" } })).status()).toBe(403);
    expect((await learner.request.get(assets[2]!)).status()).toBe(200);
    expect((await page.request.get(`${assets[2]}?download=1`)).status()).toBe(200);
    await learner.goto(lessonPath(3));
    const downloads = learner.getByRole("link", { name: "Document downloaden" });
    await expect(downloads).toHaveCount(1);
    const downloadPromise = learner.waitForEvent("download");
    await downloads.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("handout.docx");
    expect(await readFile((await download.path())!)).toEqual(uploads[3].bytes);

    const outside = await otherContext.newPage();
    await login(outside, e2e.users.ownerB);
    expect((await outside.request.get(assets[2]!)).status()).toBe(404);
    expect((await apiRequest(page, assets[0]!, "DELETE", {})).status).toBe(409);
    expect((await apiRequest(page, `${courseApi}/publish`, "DELETE", {})).status).toBe(200);
    expect((await learner.request.get(assets[0]!)).status()).toBe(404);
    expect((await apiRequest(page, assets[0]!, "DELETE", {})).status).toBe(204);
    expect((await page.request.get(assets[0]!)).status()).toBe(404);
  } finally {
    await learnerContext.close();
    await otherContext.close();
  }
});

test("a teacher formats a text lesson with an image and only learners of the course see it", async ({ page, browser, baseURL, e2e }) => {
  test.setTimeout(90_000);
  await login(page, e2e.users.adminA);
  const { courseId } = await createCourse(page, `Opmaak ${crypto.randomUUID().slice(0, 8)}`);
  const courseApi = `/api/organizations/courses/${courseId}`;
  await addModule(page, "Opmaak");
  const lessonId = await addLesson(page, "Opmaak", "Opgemaakte les", "TEXT");
  await lessonCard(page, "Opgemaakte les").getByRole("button", { name: "Inhoud bewerken" }).click();
  const dialog = page.getByRole("dialog", { name: "Lesinhoud bewerken" });
  const content = dialog.getByRole("textbox", { name: "Lesinhoud", exact: true });
  await expect(content).toBeFocused();
  await dialog.getByRole("button", { name: "Kop", exact: true }).click();
  await page.keyboard.type("De zee");
  await expect(content.getByRole("heading", { name: "De zee" })).toBeVisible();
  await page.keyboard.press("Enter");

  await dialog.getByRole("button", { name: "Afbeelding", exact: true }).click();
  await dialog.getByLabel("Bestand", { exact: true }).setInputFiles({ name: "zee.png", mimeType: "image/png", buffer: tinyPng });
  await dialog.getByRole("button", { name: "Invoegen" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Beschrijf de afbeelding");
  await dialog.getByLabel("Wat is er te zien?").fill("Golven op zee");
  await dialog.getByRole("button", { name: "Invoegen" }).click();
  await expect(content.getByRole("img", { name: "Golven op zee" })).toBeVisible();

  // Escape in de werkbalk gaat terug naar de tekst en sluit de lade niet.
  await page.keyboard.press("Alt+F10");
  await expect(dialog.getByRole("button", { name: "Kop", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(content).toBeFocused();
  await dialog.getByRole("button", { name: "Lesinhoud opslaan" }).click();
  await expect(dialog).toHaveCount(0);
  expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(200);

  const learnerContext = await browser.newContext({ baseURL });
  try {
    const learner = await learnerContext.newPage();
    await login(learner, e2e.users.memberA);
    await page.goto(`/courses/${courseId}/preview`);
    const source = (await page.getByRole("img", { name: "Golven op zee" }).getAttribute("src"))!;
    expect((await learner.request.get(source)).status()).toBe(404);
    const list = await apiRequest(page, "/api/organizations/employees", "GET");
    const member = (list.body as { employees: { id: string; email: string }[] }).employees.find(({ email }) => email === e2e.users.memberA.email)!;
    expect((await apiRequest(page, `${courseApi}/assignments`, "PUT", { type: "member", targetId: member.id })).status).toBe(200);
    await learner.goto(`/learn/courses/${courseId}/lessons/${lessonId}`);
    await expect(learner.getByRole("heading", { name: "De zee", level: 2 })).toBeVisible();
    await expect.poll(() => learner.getByRole("img", { name: "Golven op zee" }).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
    // Ook in een gepubliceerde tekstles kan de leraar nog een afbeelding verbeteren.
    const added = await page.request.post(`/api/courses/${courseId}/lesson-images/${lessonId}`, {
      headers: { "Content-Type": "application/octet-stream", Origin: new URL(page.url()).origin }, data: tinyPng,
    });
    expect(added.status()).toBe(201);
    // De browser bewaart de afbeelding, maar de server kijkt telkens opnieuw of deze gebruiker ze mag zien.
    const first = await learner.request.get(source);
    const etag = first.headers().etag;
    expect([first.status(), first.headers()["cache-control"], Boolean(etag)]).toEqual([200, "private, no-cache", true]);
    expect((await learner.request.get(source, { headers: { "If-None-Match": etag } })).status()).toBe(304);
    const visitor = await browser.newContext({ baseURL: new URL(page.url()).origin });
    expect((await visitor.request.get(source, { headers: { "If-None-Match": etag } })).status()).toBe(401);
    await visitor.close();
  } finally {
    await learnerContext.close();
  }
});
