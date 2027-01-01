import { test, expect } from "./support/fixtures.ts";
import {
  addLesson,
  addModule,
  apiRequest,
  assertControlReachable,
  assertNoHorizontalOverflow,
  createCourse,
  createCourseThroughUI,
  lessonAction,
  lessonCard,
  lessonContentInput,
  lessonResourceInput,
  login,
  moduleAction,
  moduleCard,
  saveLessonText,
  selectLessonType,
  signOutThroughMenu,
} from "./support/flows.ts";

test("001 authentication, protected pages, and credential handling", async ({ page, e2e }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Aanmelden" })).toBeVisible();
  await page.getByLabel("E-mailadres").fill(e2e.users.ownerA.email);
  await page.getByLabel("Wachtwoord").fill("incorrect-e2e-password");
  await page.getByRole("button", { name: "Aanmelden" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByText("E-mailadres of wachtwoord is onjuist.", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page).not.toHaveURL(new RegExp(e2e.users.ownerA.password));

  await page.goto("/admin/courses");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fcourses$/);
  await login(page, e2e.users.ownerA);
  await expect(page.getByRole("heading", { name: "Welkom terug" })).toBeVisible();
  await expect(page.getByRole("banner").getByText(e2e.organizationA.name)).toBeVisible();
  const clientState = await page.evaluate(() => [...Object.values(localStorage), ...Object.values(sessionStorage)].join("\n"));
  expect(clientState).not.toContain(e2e.users.ownerA.password);
  expect(page.url()).not.toContain(e2e.users.ownerA.password);
  const cookies = await page.context().cookies();
  expect(cookies.some((cookie) => /session/i.test(cookie.name))).toBe(true);
});

test("002 create, update, persist, list, and count a course", async ({ page, e2e }, testInfo) => {
  await login(page, e2e.users.ownerA);
  await page.goto("/admin");
  const courseCount = page.getByRole("region", { name: "Cursusoverzicht van de school" })
    .getByRole("article").filter({ has: page.getByRole("heading", { name: "Cursussen", exact: true }) })
    .getByRole("paragraph");
  await expect(courseCount).toHaveText(/^\d+$/);
  const countBeforeCreate = Number(await courseCount.textContent());

  const course = await createCourse(page, `LMS-087 ${testInfo.title} ${crypto.randomUUID().slice(0, 8)}`);
  await expect(page.getByRole("heading", { name: course.title, exact: true })).toBeVisible();
  await expect(page.getByText("Concept", { exact: true }).first()).toBeVisible();
  await page.getByRole("tab", { name: "Instellingen" }).click();
  await page.getByLabel("Titel").fill(`${course.title} updated`);
  await page.getByRole("textbox", { name: "Beschrijving" }).fill("Description survives a refresh.");
  await page.getByRole("button", { name: "Wijzigingen opslaan" }).click();
  await expect(page.getByRole("status")).toContainText("Wijzigingen opgeslagen.");
  await page.reload();
  await expect(page.getByRole("heading", { name: `${course.title} updated`, exact: true })).toBeVisible();
  await expect(page.getByText("Description survives a refresh.", { exact: true }).first()).toBeVisible();
  await page.goto("/admin/courses");
  const row = page.getByRole("row").filter({ hasText: `${course.title} updated` });
  await expect(row.getByRole("heading", { name: `${course.title} updated`, exact: true })).toBeVisible();
  for (const width of [320, 375, 768]) {
    await page.setViewportSize({ width, height: 812 });
    await assertNoHorizontalOverflow(page);
    await expect(row).toHaveCSS("display", "grid");
    await expect(row.getByRole("link", { name: /^Verwijderen:/ })).toBeVisible();
  }
  await row.getByRole("link", { name: /^Bewerken:/ }).click();
  await expect(page.getByRole("tab", { name: "Instellingen" })).toHaveAttribute("aria-selected", "true");
  await page.goto("/admin");
  await expect(courseCount).toHaveText(String(countBeforeCreate + 1));
});

test("003 module create, edit, reorder, boundary controls, and delete confirmation", async ({ page, e2e }, testInfo) => {
  await createCourseThroughUI(page, e2e.users.ownerA, testInfo);
  await addModule(page, "Module Alpha");
  await addModule(page, "Module Beta");
  const alpha = moduleCard(page, "Module Alpha");
  await alpha.getByRole("button", { name: "Meer acties voor Module Alpha" }).click();
  await expect(alpha.getByRole("button", { name: "Verplaats Module Alpha omhoog" })).toBeDisabled();
  await alpha.getByRole("button", { name: "Meer acties voor Module Alpha" }).click();
  const moduleMove = page.waitForResponse((response) => response.url().includes("/modules/") && response.url().endsWith("/move") && response.request().method() === "POST");
  await moduleAction(page, "Module Beta", "Move up");
  expect((await moduleMove).ok()).toBe(true);
  await expect(page.locator(".course-module-card h3")).toHaveText(["Module Beta", "Module Alpha"]);
  const beta = moduleCard(page, "Module Beta");
  await beta.getByRole("button", { name: "Meer acties voor Module Beta" }).click();
  await expect(beta.getByRole("button", { name: "Verplaats Module Beta omhoog" })).toBeDisabled();
  await beta.getByRole("button", { name: "Meer acties voor Module Beta" }).click();
  await alpha.getByRole("button", { name: "Meer acties voor Module Alpha" }).click();
  await expect(alpha.getByRole("button", { name: "Verplaats Module Alpha omlaag" })).toBeDisabled();
  await alpha.getByRole("button", { name: "Meer acties voor Module Alpha" }).click();
  await moduleAction(page, "Module Beta", "Module bewerken");
  await page.getByLabel("Moduletitel").fill("Module Beta edited");
  await page.getByLabel("Beschrijving (optioneel)").fill("Edited module description.");
  await page.getByRole("button", { name: "Module opslaan" }).click();
  await expect(page.getByRole("heading", { name: "Module Beta edited" })).toBeVisible();
  await expect(page.getByText("Edited module description.")).toBeVisible();
  await moduleAction(page, "Module Alpha", "Module verwijderen");
  const deleteModuleDialog = page.getByRole("dialog", { name: "Module verwijderen?" });
  await expect(deleteModuleDialog).toBeVisible();
  await deleteModuleDialog.getByRole("button", { name: "Annuleren" }).click();
  await expect(moduleCard(page, "Module Alpha")).toBeVisible();
  await moduleAction(page, "Module Alpha", "Module verwijderen");
  await page.getByRole("dialog", { name: "Module verwijderen?" }).getByRole("button", { name: "Module verwijderen", exact: true }).click();
  await expect(moduleCard(page, "Module Alpha")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Module Beta edited" })).toBeVisible();
});

test("004 lesson types, content persistence, ordering, and delete confirmation", async ({ page, e2e }, testInfo) => {
  await createCourseThroughUI(page, e2e.users.ownerA, testInfo);
  await addModule(page, "Lesson module");
  await addLesson(page, "Lesson module", "Text lesson", "TEXT");
  await addLesson(page, "Lesson module", "Video lesson", "VIDEO");
  await saveLessonText(page, "Text lesson", "First line\nSecond line");
  await lessonCard(page, "Text lesson").getByRole("button", { name: "Les bewerken" }).click();
  await page.getByLabel("Lestitel").fill("Text lesson renamed");
  await page.getByRole("button", { name: "Les opslaan" }).click();
  await expect(lessonCard(page, "Text lesson renamed")).toBeVisible();
  const video = lessonCard(page, "Video lesson");
  await video.getByRole("button", { name: "Inhoud bewerken" }).click();
  await lessonResourceInput(page).fill("https://media.example.test/intro.mp4");
  const videoSave = page.waitForResponse((response) => response.url().includes("/content") && response.request().method() === "PUT");
  await video.getByRole("button", { name: "Lesinhoud opslaan" }).click();
  expect((await videoSave).ok()).toBe(true);
  await page.reload();
  const videoAfterReload = lessonCard(page, "Video lesson");
  await videoAfterReload.getByRole("button", { name: "Inhoud bewerken" }).click();
  await expect(lessonResourceInput(page)).toHaveValue("https://media.example.test/intro.mp4");
  await page.getByRole("button", { name: "Annuleren" }).click();
  const lessonMoveUp = page.waitForResponse((response) => response.url().endsWith("/move") && response.request().method() === "POST");
  await lessonAction(page, "Video lesson", "Move up");
  expect((await lessonMoveUp).ok()).toBe(true);
  await expect(page.locator(".lesson-editor-card h4")).toHaveText(["Video lesson", "Text lesson renamed"]);
  const lessonMoveDown = page.waitForResponse((response) => response.url().endsWith("/move") && response.request().method() === "POST");
  await lessonAction(page, "Video lesson", "Move down");
  expect((await lessonMoveDown).ok()).toBe(true);
  await expect(page.locator(".lesson-editor-card h4")).toHaveText(["Text lesson renamed", "Video lesson"]);
  await addLesson(page, "Lesson module", "Temporary lesson", "TEXT");
  const temporary = lessonCard(page, "Temporary lesson");
  await lessonAction(page, "Temporary lesson", "Les verwijderen");
  await page.getByRole("dialog", { name: "Les verwijderen?" }).getByRole("button", { name: "Annuleren" }).click();
  await expect(temporary).toBeVisible();
  await lessonAction(page, "Temporary lesson", "Les verwijderen");
  await page.getByRole("dialog", { name: "Les verwijderen?" }).getByRole("button", { name: "Les verwijderen", exact: true }).click();
  await expect(temporary).toHaveCount(0);
  await page.reload();
  const textAfterReload = lessonCard(page, "Text lesson renamed");
  await textAfterReload.getByRole("button", { name: "Inhoud bewerken" }).click();
  await expect(lessonContentInput(page)).toContainText(/First line\s*Second line/);
  await page.getByRole("button", { name: "Annuleren" }).click();
  await videoAfterReload.getByRole("button", { name: "Inhoud bewerken" }).click();
  await expect(lessonResourceInput(page)).toHaveValue("https://media.example.test/intro.mp4");
});

test("005 lesson type confirmation cancels safely and accepts exactly one metadata mutation", async ({ page, e2e }, testInfo) => {
  const { courseId } = await createCourseThroughUI(page, e2e.users.ownerA, testInfo);
  const moduleId = await addModule(page, "Type module");
  const lessonId = await addLesson(page, "Type module", "Type lesson", "TEXT");
  await saveLessonText(page, "Type lesson", "Keep this text until acceptance.");
  const typeLesson = lessonCard(page, "Type lesson");
  const mutationPath = `/api/organizations/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}`;
  const patches: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "PATCH" && request.url().includes(mutationPath)) patches.push(request.postData() ?? "");
  });
  await typeLesson.getByRole("button", { name: "Les bewerken" }).click();
  await selectLessonType(typeLesson, "VIDEO");
  await page.getByRole("button", { name: "Les opslaan" }).click();
  await expect(page.getByRole("heading", { name: "Lestype wijzigen?" })).toBeVisible();
  await page.getByRole("dialog", { name: "Lestype wijzigen?" }).getByRole("button", { name: "Annuleren", exact: true }).click();
  await expect(typeLesson.getByRole("combobox", { name: "Type", exact: true })).toHaveText("Tekst");
  await page.getByRole("button", { name: "Annuleren", exact: true }).click();
  await typeLesson.getByRole("button", { name: "Inhoud bewerken" }).click();
  await expect(lessonContentInput(page)).toHaveText("Keep this text until acceptance.");
  await page.getByRole("button", { name: "Annuleren" }).click();
  expect(patches).toHaveLength(0);

  await typeLesson.getByRole("button", { name: "Les bewerken" }).click();
  await selectLessonType(typeLesson, "VIDEO");
  await page.getByRole("button", { name: "Les opslaan" }).click();
  const response = page.waitForResponse((candidate) => candidate.url().includes(mutationPath) && candidate.request().method() === "PATCH");
  await page.getByRole("button", { name: "Type wijzigen", exact: true }).click();
  expect((await response).ok()).toBe(true);
  await lessonCard(page, "Type lesson").getByRole("button", { name: "Inhoud bewerken" }).click();
  await expect(page.getByRole("dialog", { name: "Bron bewerken · Video" })).toBeVisible();
  await expect(lessonResourceInput(page)).toBeVisible();
  expect(patches).toHaveLength(1);
  await page.reload();
  await lessonCard(page, "Type lesson").getByRole("button", { name: "Inhoud bewerken" }).click();
  await expect(lessonResourceInput(page)).toHaveValue("");
  await expect(lessonContentInput(page)).toHaveCount(0);
});

test("Lesson Type selector exposes all values and supports keyboard, pointer, and responsive use", async ({ page, e2e }, testInfo) => {
  await createCourseThroughUI(page, e2e.users.ownerA, testInfo);
  await addModule(page, "Selector module");
  const courseModule = moduleCard(page, "Selector module");
  await courseModule.getByRole("button", { name: "Les toevoegen" }).click();

  const title = courseModule.getByLabel("Lestitel");
  const trigger = courseModule.getByRole("combobox", { name: "Type", exact: true });
  await page.mouse.move(0, 0);
  await expect(trigger).toHaveText("Tekst");
  await title.focus();
  await page.keyboard.press("Tab");
  await expect(trigger).toBeFocused();
  expect(await trigger.evaluate((element) => element.matches(":focus-visible"))).toBe(true);

  await trigger.press("Enter");
  const listbox = page.getByRole("listbox", { name: "Type", exact: true });
  const options = listbox.getByRole("option");
  await expect(listbox).toBeVisible();
  await expect(options).toHaveCount(7);
  for (const label of ["Tekst", "Video", "Document (PDF/Word)", "Afbeelding", "Link", "Quiz", "Taak"]) {
    await expect(listbox.getByRole("option", { name: label, exact: true })).toBeVisible();
  }
  await expect(listbox.getByRole("option", { name: "Tekst", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");

  await page.keyboard.press("Escape");
  await expect(listbox).toHaveCount(0);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toHaveText("Tekst");
  await expect(trigger).toBeFocused();

  await trigger.press("ArrowDown");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toHaveText("Tekst");
  await expect(trigger).toBeFocused();

  await trigger.press("Space");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toHaveText("Tekst");

  await page.keyboard.press("Tab");
  await expect(listbox).toHaveCount(0);
  await expect(courseModule.getByRole("button", { name: "Annuleren", exact: true })).toBeFocused();
  await trigger.focus();

  await trigger.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  const videoOption = listbox.getByRole("option", { name: "Video", exact: true });
  await expect(trigger).toBeFocused();
  expect(await trigger.getAttribute("aria-activedescendant")).toBe(await videoOption.getAttribute("id"));
  await page.keyboard.press("Escape");
  await expect(trigger).toHaveText("Tekst");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");

  for (const width of [1440, 768, 375]) {
    await page.setViewportSize({ width, height: 812 });
    await trigger.click();
    const bounds = await page.getByRole("listbox", { name: "Type", exact: true }).evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
    });
    expect(bounds.left).toBeGreaterThanOrEqual(0);
    expect(bounds.right).toBeLessThanOrEqual(width);
    expect(bounds.top).toBeGreaterThanOrEqual(0);
    expect(bounds.bottom).toBeLessThanOrEqual(812);
    await page.keyboard.press("Escape");
  }

  await trigger.click();
  await title.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");

  await trigger.click();
  await videoOption.click();
  await expect(trigger).toHaveText("Video");
  await expect(trigger).toBeFocused();
  await title.fill("Mouse-selected lesson");
  const createResponse = page.waitForResponse((response) => response.request().method() === "POST" && /\/lessons$/.test(response.url()));
  await page.getByRole("dialog", { name: "Les toevoegen" }).getByRole("button", { name: "Les toevoegen", exact: true }).click();
  const created = await (await createResponse).json() as { lesson?: { type?: string } };
  expect(created.lesson?.type).toBe("VIDEO");

  const lesson = lessonCard(page, "Mouse-selected lesson");
  await lesson.getByRole("button", { name: "Les bewerken" }).click();
  await selectLessonType(lesson, "PDF");
  await expect(lesson.getByRole("combobox", { name: "Type", exact: true })).toHaveText("Document (PDF/Word)");
  const updateResponse = page.waitForResponse((response) => response.request().method() === "PATCH" && /\/lessons\//.test(response.url()));
  await lesson.getByRole("button", { name: "Les opslaan" }).click();
  const updated = await (await updateResponse).json() as { lesson?: { type?: string } };
  expect(updated.lesson?.type).toBe("PDF");
  await expect(lesson.getByText("Les 1 · Document (PDF/Word)", { exact: true })).toBeVisible();
});

test.describe("Lesson Type touch interaction", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 } });

  test("touch tap selects the requested lesson type", async ({ page, e2e }, testInfo) => {
    await createCourseThroughUI(page, e2e.users.ownerA, testInfo);
    await addModule(page, "Touch selector module");
    const courseModule = moduleCard(page, "Touch selector module");
    await courseModule.getByRole("button", { name: "Les toevoegen" }).tap();
    await courseModule.getByLabel("Lestitel").fill("Touch-selected lesson");

    const trigger = courseModule.getByRole("combobox", { name: "Type", exact: true });
    await trigger.tap();
    await page.getByRole("option", { name: "Afbeelding", exact: true }).tap();
    await expect(trigger).toHaveText("Afbeelding");
    await expect(trigger).toBeFocused();

    const createResponse = page.waitForResponse((response) => response.request().method() === "POST" && /\/lessons$/.test(response.url()));
    await page.getByRole("dialog", { name: "Les toevoegen" }).getByRole("button", { name: "Les toevoegen", exact: true }).tap();
    const created = await (await createResponse).json() as { lesson?: { type?: string } };
    expect(created.lesson?.type).toBe("IMAGE");
  });
});

test("006 preview preserves order and plain text while keeping resources as safe external links", async ({ page, e2e }, testInfo) => {
  const { courseId } = await createCourseThroughUI(page, e2e.users.ownerA, testInfo);
  await addModule(page, "Preview module one");
  await addModule(page, "Preview module two");
  await addLesson(page, "Preview module one", "Plain text lesson", "TEXT");
  const unsafeText = `Line one\n<script>window.__lms087Xss = true</script>\n${"<img src=x onerror=alert(1)>"}`;
  await saveLessonText(page, "Plain text lesson", unsafeText);
  await addLesson(page, "Preview module two", "External video", "VIDEO");
  const resource = lessonCard(page, "External video");
  await resource.getByRole("button", { name: "Inhoud bewerken" }).click();
  await lessonResourceInput(page).fill("https://media.example.test/course.mp4");
  const resourceSave = page.waitForResponse((response) => response.url().includes("/content") && response.request().method() === "PUT");
  await page.getByRole("button", { name: "Lesinhoud opslaan" }).click();
  expect((await resourceSave).ok()).toBe(true);
  await expect(page.getByRole("status").filter({ hasText: "Lesinhoud opgeslagen" })).toBeVisible();
  const externalRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith("https://")) externalRequests.push(request.url());
  });
  await page.getByRole("link", { name: "Voorbeeld bekijken" }).last().click();
  await expect(page.getByText("Conceptvoorbeeld")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Preview module one" })).toBeVisible();
  await expect(page.locator(".preview-module h3").nth(0)).toContainText("Preview module one");
  await expect(page.locator(".preview-module h3").nth(1)).toContainText("Preview module two");
  for (const line of unsafeText.split("\n")) await expect(page.locator(".lesson-rich-text").first()).toContainText(line);
  expect(await page.evaluate(() => (window as Window & { __lms087Xss?: boolean }).__lms087Xss)).toBeUndefined();
  await expect(page.locator(".lesson-rich-text script, .lesson-rich-text img")).toHaveCount(0);
  const external = page.getByRole("link", { name: "Open bron" });
  await expect(external).toHaveAttribute("href", "https://media.example.test/course.mp4");
  await expect(external).toHaveAttribute("target", "_blank");
  await expect(external).toHaveAttribute("rel", "noopener noreferrer");
  await expect(external).toHaveAttribute("referrerpolicy", "no-referrer");
  expect(externalRequests).toEqual([]);

  const backLink = page.getByRole("link", { name: "← Terug naar cursusbeheer" });
  await expect(backLink).toHaveAttribute("href", `/admin/courses/${courseId}`);
  const directPreview = await page.context().newPage();
  await directPreview.goto(`/courses/${courseId}/preview`);
  await expect(directPreview.getByText("Conceptvoorbeeld")).toBeVisible();
  await directPreview.getByRole("link", { name: "← Terug naar cursusbeheer" }).click();
  await expect(directPreview).toHaveURL(new RegExp(`/admin/courses/${courseId}$`));
  await directPreview.close();
});

test("007 publishing reports progressively incomplete module, lesson, text, and quiz states", async ({ page, e2e }, testInfo) => {
  await createCourseThroughUI(page, e2e.users.ownerA, testInfo);
  await page.getByRole("button", { name: "Cursus publiceren" }).click();
  await page.getByRole("button", { name: "Cursus publiceren", exact: true }).last().click();
  await expect(page.getByRole("list", { name: "Publicatievereisten" })).toContainText("Voeg minstens één module toe.");
  await expect(page.getByText("Concept", { exact: true }).first()).toBeVisible();
  await addModule(page, "Incomplete module");
  await page.getByRole("button", { name: "Cursus publiceren" }).click();
  await page.getByRole("button", { name: "Cursus publiceren", exact: true }).last().click();
  await expect(page.getByRole("list", { name: "Publicatievereisten" })).toContainText("Voeg minstens één les toe aan “Incomplete module”.");
  await addLesson(page, "Incomplete module", "Empty text", "TEXT");
  await page.getByRole("button", { name: "Cursus publiceren" }).click();
  await page.getByRole("button", { name: "Cursus publiceren", exact: true }).last().click();
  await expect(page.getByRole("list", { name: "Publicatievereisten" })).toContainText("Voeg inhoud toe aan “Empty text”.");
  await saveLessonText(page, "Empty text", "Content now configured.");
  await addLesson(page, "Incomplete module", "Quiz awaiting builder", "QUIZ");
  await page.getByRole("button", { name: "Cursus publiceren" }).click();
  await page.getByRole("button", { name: "Cursus publiceren", exact: true }).last().click();
  await expect(page.getByRole("list", { name: "Publicatievereisten" })).toContainText(/Stel de quiz in of verwijder/);
  await expect(page.getByText("Concept", { exact: true }).first()).toBeVisible();
});

test("008 publish confirmation locks structure while metadata and preview remain available", async ({ page, e2e }, testInfo) => {
  const { courseId } = await createCourseThroughUI(page, e2e.users.ownerA, testInfo);
  await addModule(page, "Ready module");
  await addLesson(page, "Ready module", "Ready text", "TEXT");
  await saveLessonText(page, "Ready text", "Complete course content.");
  await page.getByRole("button", { name: "Cursus publiceren" }).click();
  await expect(page.getByRole("heading", { name: "Cursus publiceren?" })).toBeVisible();
  await page.getByRole("button", { name: "Cursus publiceren", exact: true }).last().click();
  await expect(page.getByRole("status").filter({ hasText: "Cursus gepubliceerd" })).toBeVisible();
  await expect(page.getByText("Gepubliceerd", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Module toevoegen" })).toHaveCount(0);
  await expect(moduleCard(page, "Ready module").getByRole("button", { name: "Meer acties voor Ready module" })).toHaveCount(0);
  await expect(lessonCard(page, "Ready text").getByRole("button", { name: "Les bewerken" })).toHaveCount(0);
  // A mistake in a title or text can be fixed while the course stays published.
  await lessonCard(page, "Ready text").getByRole("button", { name: "Titel wijzigen" }).click();
  await page.getByRole("dialog").getByLabel("Lestitel").fill("Fixed text");
  await page.getByRole("dialog").getByRole("button", { name: "Les opslaan", exact: true }).click();
  await expect(lessonCard(page, "Fixed text")).toBeVisible();
  await saveLessonText(page, "Fixed text", "Corrected course content.");
  await expect(moduleCard(page, "Ready module").getByRole("button", { name: "Module bewerken", exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Type", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cursus verwijderen" })).toHaveCount(0);
  await page.getByRole("tab", { name: "Instellingen" }).click();
  await expect(page.getByText("Gepubliceerd op", { exact: true }).locator("..")).not.toContainText("—");
  await page.getByLabel("Titel").fill("Published metadata update");
  await page.getByRole("button", { name: "Wijzigingen opslaan" }).click();
  await expect(page.getByText("Wijzigingen opgeslagen.", { exact: true })).toBeVisible();
  const moduleResult = await apiRequest(page, `/api/organizations/courses/${courseId}/modules`, "POST", { title: "Blocked after publishing", description: null });
  expect(moduleResult.status).toBe(409);
  const deleteResult = await apiRequest(page, `/api/organizations/courses/${courseId}`, "DELETE", {});
  expect(deleteResult.status).toBe(409);
  await page.getByRole("link", { name: "Voorbeeld bekijken" }).click();
  await expect(page.getByText("Gepubliceerd", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Published metadata update" })).toBeVisible();
  const backLink = page.getByRole("link", { name: "← Terug naar cursusbeheer" });
  await expect(backLink).toHaveAttribute("href", `/admin/courses/${courseId}`);
  const directPreview = await page.context().newPage();
  await directPreview.goto(`/courses/${courseId}/preview`);
  await expect(directPreview.getByText("Gepubliceerd", { exact: true })).toBeVisible();
  await directPreview.getByRole("link", { name: "← Terug naar cursusbeheer" }).click();
  await expect(directPreview).toHaveURL(new RegExp(`/admin/courses/${courseId}$`));
  await directPreview.close();
});

test("009 draft course deletion is cancelable and updates list and dashboard", async ({ page, e2e }, testInfo) => {
  await login(page, e2e.users.ownerA);
  await page.goto("/admin");
  const before = Number((await page.getByRole("region", { name: "Cursusoverzicht van de school" }).locator("article").nth(1).locator("p").textContent()) ?? 0);
  const course = await createCourse(page, `LMS-087 deletable ${testInfo.title} ${crypto.randomUUID().slice(0, 8)}`);
  await page.getByRole("tab", { name: "Instellingen" }).click();
  await page.getByRole("button", { name: "Cursus verwijderen" }).click();
  await expect(page.getByRole("heading", { name: "Cursus verwijderen?" })).toBeVisible();
  await page.getByRole("button", { name: "Annuleren" }).click();
  await expect(page.getByRole("heading", { name: course.title, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Cursus verwijderen" }).click();
  await page.getByRole("button", { name: "Definitief verwijderen" }).click();
  await page.waitForURL("**/admin/courses");
  await expect(page.getByRole("heading", { name: course.title, exact: true })).toHaveCount(0);
  await page.goto("/admin");
  const after = Number((await page.getByRole("region", { name: "Cursusoverzicht van de school" }).locator("article").nth(1).locator("p").textContent()) ?? 0);
  expect(after).toBe(before);
});

test("010 logout invalidates access to admin and previously visited course pages", async ({ page, e2e }, testInfo) => {
  const course = await createCourseThroughUI(page, e2e.users.ownerA, testInfo);
  await signOutThroughMenu(page);
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(`/admin/courses/${course.courseId}`);
  await expect(page).toHaveURL(new RegExp(`/login\\?next=%2Fadmin%2Fcourses%2F${course.courseId}$`));
  await expect(page.getByText(e2e.organizationA.name)).toHaveCount(0);
});

test("011 role permissions and tenant isolation resist foreign IDs and organization overrides", async ({ page, e2e }, testInfo) => {
  await login(page, e2e.users.ownerA);
  const courseA = await createCourse(page, `Tenant A ${testInfo.title} ${crypto.randomUUID().slice(0, 8)}`);
  await signOutThroughMenu(page);
  await login(page, e2e.users.ownerB);
  const courseB = await createCourse(page, `Tenant B ${testInfo.title} ${crypto.randomUUID().slice(0, 8)}`);
  await page.goto("/admin/courses");
  await expect(page.getByText(courseB.title)).toBeVisible();
  await expect(page.getByText(courseA.title)).toHaveCount(0);

  await signOutThroughMenu(page);
  await login(page, e2e.users.ownerA);
  await page.goto("/admin/courses");
  await expect(page.getByText(courseA.title)).toBeVisible();
  await expect(page.getByText(courseB.title)).toHaveCount(0);
  const foreignPage = await page.goto(`/admin/courses/${courseB.courseId}`);
  expect(foreignPage?.status()).toBe(404);
  const foreignApi = await apiRequest(page, `/api/organizations/courses/${courseB.courseId}`, "GET");
  expect(foreignApi.status).toBe(404);
  const overridden = await apiRequest(page, `/api/organizations/courses?organizationId=${e2e.organizationB.id}`, "GET", undefined, { "x-organization-id": e2e.organizationB.id });
  expect(JSON.stringify(overridden.body)).toContain(courseA.title);
  expect(JSON.stringify(overridden.body)).not.toContain(courseB.title);

  await page.goto("/admin");
  await signOutThroughMenu(page);
  await login(page, e2e.users.memberA);
  await page.goto("/admin/courses");
  await expect(page.getByRole("heading", { name: "Geen toegang" })).toBeVisible();
  await page.goto(`/admin/courses/${courseA.courseId}`);
  await expect(page.getByRole("heading", { name: "Geen toegang" })).toBeVisible();

  expect((await apiRequest(page, "/api/auth/logout", "POST", {})).status).toBe(200);
  await login(page, e2e.users.adminA);
  await page.goto("/admin/courses");
  await expect(page.getByText(courseA.title)).toBeVisible();
  await createCourse(page, `Admin A ${testInfo.title} ${crypto.randomUUID().slice(0, 8)}`);
  await expect(page.getByRole("heading", { name: "Cursusinhoud" })).toBeVisible();
});

test("012 mobile layout, keyboard navigation, labels, and error visibility", async ({ page, e2e }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/login");
  await assertNoHorizontalOverflow(page);
  await page.keyboard.press("Tab");
  await expect(page.locator(".language-picker summary")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("E-mailadres")).toBeFocused();
  // v1.4.19: "Wachtwoord vergeten?" staat naast het label, dus tussen de twee velden.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Wachtwoord vergeten?" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Wachtwoord", { exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Toon wat je typt" })).toBeFocused();
  await page.getByLabel("E-mailadres").fill("nobody@example.test");
  await page.getByLabel("Wachtwoord", { exact: true }).fill("wrong-password-e2e");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toBeVisible();
  await login(page, e2e.users.ownerA);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/admin/courses/new");
  await assertNoHorizontalOverflow(page);
  await assertControlReachable(page, page.getByRole("button", { name: "Cursus aanmaken" }));
  const course = await createCourse(page, `Mobile ${testInfo.title} ${crypto.randomUUID().slice(0, 8)}`);
  const sections = page.getByRole("tablist", { name: "Cursusbeheer" });
  await expect(page.getByRole("link", { name: "Voorbeeld bekijken" })).toHaveCount(1);
  const content = sections.getByRole("tab", { name: "Inhoud" });
  const settings = sections.getByRole("tab", { name: "Instellingen" });
  await expect(content).toHaveAttribute("aria-selected", "true");
  await content.press("ArrowRight");
  await expect(settings).toBeFocused();
  await expect(settings).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Instellingen", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cursusinhoud" })).toBeHidden();
  await page.reload();
  await expect(settings).toHaveAttribute("aria-selected", "true");
  await settings.press("Home");
  await expect(content).toBeFocused();
  await expect(page.getByRole("heading", { name: "Cursusinhoud" })).toBeVisible();
  await expect(sections.getByRole("tab", { name: "Deelnemers" })).toHaveCount(0);
  await addModule(page, "Mobile module");
  await addLesson(page, "Mobile module", "Mobile lesson", "TEXT");
  await assertNoHorizontalOverflow(page);
  await expect(page.getByRole("heading", { name: "Cursusinhoud" })).toBeVisible();
  await expect(lessonCard(page, "Mobile lesson").getByText("Inhoud ontbreekt")).toBeVisible();
  await lessonCard(page, "Mobile lesson").getByRole("button", { name: "Inhoud bewerken" }).click();
  const drawer = page.getByRole("dialog", { name: "Lesinhoud bewerken" });
  await expect(drawer).toBeVisible();
  const drawerBounds = await drawer.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  });
  expect(drawerBounds.left).toBe(0);
  expect(drawerBounds.top).toBe(0);
  expect(drawerBounds.width).toBe(375);
  expect(drawerBounds.height).toBe(812);
  await expect(lessonContentInput(page)).toBeFocused();
  await drawer.getByRole("button", { name: "Annuleren" }).click();
  await expect(page.getByRole("button", { name: "Cursus publiceren" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Voorbeeld bekijken" }).last()).toBeVisible();
  await assertControlReachable(page, page.getByRole("button", { name: "Module toevoegen" }));
  await assertControlReachable(page, lessonCard(page, "Mobile lesson").getByRole("button", { name: "Inhoud bewerken" }));
  await assertControlReachable(page, page.getByRole("button", { name: "Cursus publiceren" }));
  await assertControlReachable(page, page.getByRole("link", { name: "Voorbeeld bekijken" }).last());
  for (const width of [1440, 768, 375]) {
    await page.setViewportSize({ width, height: 812 });
    await assertNoHorizontalOverflow(page);
    if (width === 375) continue;
    const mobileLesson = lessonCard(page, "Mobile lesson");
    await mobileLesson.getByRole("button", { name: "Inhoud bewerken" }).click();
    const desktopDrawer = page.getByRole("dialog", { name: "Lesinhoud bewerken" });
    const bounds = await desktopDrawer.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, width: rect.width, height: rect.height };
    });
    expect(bounds.right).toBe(width);
    expect(bounds.left).toBeGreaterThan(0);
    expect(bounds.width).toBeGreaterThan(600);
    expect(bounds.height).toBe(812);
    await desktopDrawer.getByRole("button", { name: "Annuleren" }).click();
  }
  expect(course.courseId).toMatch(/^[0-9a-f-]+$/i);
});

test("013 accessible dialogs protect unsaved changes and content save reports one toast", async ({ page, e2e }, testInfo) => {
  await createCourseThroughUI(page, e2e.users.ownerA, testInfo);

  const addModuleTrigger = page.getByRole("button", { name: "Module toevoegen" });
  await addModuleTrigger.click();
  const addModuleDialog = page.getByRole("dialog", { name: "Module toevoegen" });
  const moduleTitle = addModuleDialog.getByLabel("Moduletitel");
  await expect(moduleTitle).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(addModuleDialog.getByRole("button", { name: "Sluit Module toevoegen" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(addModuleDialog.getByRole("button", { name: "Module toevoegen", exact: true })).toBeFocused();
  await expect(addModuleDialog).toHaveClass(/course-builder-dialog--drawer/);
  await moduleTitle.fill("Unsaved module");
  await page.mouse.click(2, 2);
  const discardModuleDialog = page.getByRole("dialog", { name: "Wijzigingen verwerpen?" });
  await expect(discardModuleDialog.locator(".course-builder-dialog__body")).not.toHaveCSS("padding-left", "0px");
  await discardModuleDialog.getByRole("button", { name: "Verder bewerken" }).click();
  await expect(moduleTitle).toHaveValue("Unsaved module");
  await moduleTitle.press("Escape");
  await page.getByRole("dialog", { name: "Wijzigingen verwerpen?" }).getByRole("button", { name: "Wijzigingen verwerpen", exact: true }).click();
  await expect(addModuleDialog).toHaveCount(0);
  await expect(addModuleTrigger).toBeFocused();

  await addModule(page, "Dialog module");
  const dialogModule = moduleCard(page, "Dialog module");
  await expect(dialogModule.getByRole("button", { name: "Inklappen" })).toHaveAttribute("aria-expanded", "true");
  await dialogModule.getByRole("button", { name: "Inklappen" }).click();
  await expect(dialogModule.locator(".course-module-lessons")).toBeHidden();
  await expect(dialogModule.getByRole("button", { name: "Les toevoegen" })).toBeVisible();
  await dialogModule.getByRole("button", { name: "Uitklappen" }).click();
  const addLessonTrigger = dialogModule.getByRole("button", { name: "Les toevoegen" });
  await addLessonTrigger.click();
  const addLessonDialog = page.getByRole("dialog", { name: "Les toevoegen" });
  await expect(addLessonDialog).toHaveClass(/course-builder-dialog--drawer/);
  await addLessonDialog.getByLabel("Lestitel").fill("Unsaved lesson");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Wijzigingen verwerpen?" }).getByRole("button", { name: "Wijzigingen verwerpen", exact: true }).click();
  await expect(addLessonDialog).toHaveCount(0);
  await expect(addLessonTrigger).toBeFocused();

  await addLesson(page, "Dialog module", "Dialog lesson", "TEXT");
  const lesson = lessonCard(page, "Dialog lesson");
  await lesson.getByRole("button", { name: "Les bewerken" }).click();
  const editLessonDialog = page.getByRole("dialog", { name: "Les bewerken" });
  const editedTitle = editLessonDialog.getByLabel("Lestitel");
  await editedTitle.fill("Unsaved metadata");
  await editLessonDialog.getByRole("button", { name: "Sluit Les bewerken" }).click();
  await page.getByRole("dialog", { name: "Wijzigingen verwerpen?" }).getByRole("button", { name: "Verder bewerken" }).click();
  await expect(editedTitle).toHaveValue("Unsaved metadata");
  await editLessonDialog.getByRole("button", { name: "Annuleren" }).click();
  await page.getByRole("dialog", { name: "Wijzigingen verwerpen?" }).getByRole("button", { name: "Wijzigingen verwerpen", exact: true }).click();
  await expect(lesson.getByRole("heading", { name: "Dialog lesson" })).toBeVisible();

  await lesson.getByRole("button", { name: "Les bewerken" }).click();
  await page.getByLabel("Lestitel").fill("Saved metadata");
  const metadataSave = page.waitForResponse((response) => response.request().method() === "PATCH" && /\/lessons\//.test(response.url()));
  await page.getByRole("button", { name: "Les opslaan" }).click();
  expect((await metadataSave).ok()).toBe(true);
  await expect(lessonCard(page, "Saved metadata")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Leswijzigingen opgeslagen" })).toHaveCount(1);

  const savedLesson = lessonCard(page, "Saved metadata");
  await savedLesson.getByRole("button", { name: "Inhoud bewerken" }).click();
  const contentDialog = page.getByRole("dialog", { name: "Lesinhoud bewerken" });
  const content = lessonContentInput(page);
  await expect(content).toBeFocused();
  await content.fill("This content must survive a failed save.");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Wijzigingen verwerpen?" }).getByRole("button", { name: "Verder bewerken" }).click();
  await expect(content).toHaveText("This content must survive a failed save.");
  await contentDialog.getByRole("button", { name: "Annuleren" }).click();
  await page.getByRole("dialog", { name: "Wijzigingen verwerpen?" }).getByRole("button", { name: "Verder bewerken" }).click();
  await expect(content).toHaveText("This content must survive a failed save.");

  await page.context().setOffline(true);
  await contentDialog.getByRole("button", { name: "Lesinhoud opslaan" }).click();
  await expect(contentDialog.getByRole("alert")).toBeVisible();
  await expect(content).toHaveText("This content must survive a failed save.");
  await expect(page.getByRole("status").filter({ hasText: "Lesinhoud opgeslagen" })).toHaveCount(0);
  await page.context().setOffline(false);

  const contentSave = page.waitForResponse((response) => response.request().method() === "PUT" && response.url().includes("/content"));
  await contentDialog.getByRole("button", { name: "Lesinhoud opslaan" }).click();
  expect((await contentSave).ok()).toBe(true);
  await expect(contentDialog).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Lesinhoud opgeslagen" })).toHaveCount(1);
  await expect(savedLesson.getByRole("button", { name: "Inhoud bewerken" })).toBeFocused();
  await expect(savedLesson.locator(".lesson-content-summary")).toContainText("This content must survive a failed save.");
});
