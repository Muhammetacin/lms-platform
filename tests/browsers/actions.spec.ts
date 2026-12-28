import { readFile } from "node:fs/promises";
import type { Locator, Page } from "@playwright/test";
import { readVisualEnvironment } from "../visual/support/environment.ts";
import { visualRoles } from "../visual/support/pages.ts";
import { expect, signedInAs, test } from "./support/browser-test.ts";

/** Klikken met de muis, of tikken met de vinger op een telefoon of tablet. Nooit het toetsenbord. */
async function press(target: Locator, hasTouch: boolean | undefined) {
  if (hasTouch) await target.tap();
  else await target.click();
}

/** Taal, kleur en weergave: in het gebruikersmenu, of op een telefoon onderaan het menu. */
async function openSettings(page: Page, hasTouch: boolean | undefined) {
  const menuButton = page.locator(".mobile-menu-button");
  if (await menuButton.isVisible()) {
    await press(menuButton, hasTouch);
    return page.locator(".menu-settings");
  }
  await press(page.locator(".user-menu summary"), hasTouch);
  return page.locator(".user-menu-panel");
}

test.describe("niet aangemeld", () => {
  test.use({ storageState: signedInAs("publiek") });

  test("taal kiezen op de aanmeldpagina en daarna aanmelden", async ({ page, hasTouch }) => {
    await page.goto("/login");
    const html = page.locator("html");
    const picker = page.locator(".language-picker");
    await expect(html).toHaveAttribute("lang", "nl-BE");
    await press(picker.locator("summary"), hasTouch);
    await press(picker.getByRole("button", { name: "Türkçe" }), hasTouch);
    await expect(html).toHaveAttribute("lang", "tr-TR");
    await expect(picker).not.toHaveAttribute("open");
    await page.reload();
    await expect(html).toHaveAttribute("lang", "tr-TR");

    // Een tik naast het menu sluit het zonder iets te kiezen.
    await press(picker.locator("summary"), hasTouch);
    await expect(picker).toHaveAttribute("open");
    await press(page.getByRole("heading", { level: 1 }), hasTouch);
    await expect(picker).not.toHaveAttribute("open");

    await page.getByLabel("E-posta adresi").fill(visualRoles.leerling);
    await page.getByLabel("Parola").fill(readVisualEnvironment(process.env).password);
    await press(page.getByRole("button", { name: "Oturum aç", exact: true }), hasTouch);
    await expect(page).toHaveURL(/\/learn$/);
    await expect(html).toHaveAttribute("lang", "tr-TR");
  });
});

test.describe("leerling", () => {
  test.use({ storageState: signedInAs("leerling") });

  test("taal, weergave en kleur kiezen in het menu", async ({ page, hasTouch }) => {
    await page.goto("/learn");
    const html = page.locator("html");
    const settings = await openSettings(page, hasTouch);
    await press(settings.getByRole("button", { name: "Türkçe" }), hasTouch);
    await expect(html).toHaveAttribute("lang", "tr-TR");
    await press(settings.getByRole("button", { name: "Karanlık mod" }), hasTouch);
    await expect(html).toHaveAttribute("data-theme-mode", "dark");
    const otherTheme = settings.locator(".user-menu-themes button[aria-pressed=false]").first();
    const before = await html.getAttribute("data-theme");
    await press(otherTheme, hasTouch);
    await expect(html).not.toHaveAttribute("data-theme", before!);
  });
});

test.describe("schoolbeheerder", () => {
  test.use({ storageState: signedInAs("schoolbeheerder") });

  for (const path of ["/admin/employees", "/admin/reports"]) {
    test(`een filter aanvinken op ${path}`, async ({ page, hasTouch }) => {
      await page.goto(path, { waitUntil: "networkidle" });
      const picker = page.locator(".filter-picker").first();
      await press(picker.locator("summary"), hasTouch);
      const options = picker.locator("label");
      await press(options.nth(0), hasTouch);
      await press(options.nth(1), hasTouch);
      await expect(picker).toHaveAttribute("open");
      await expect(picker.getByRole("checkbox").nth(0)).toBeChecked();
      await expect(picker.getByRole("checkbox").nth(1)).toBeChecked();
      await press(page.getByRole("heading", { level: 1 }), hasTouch);
      await expect(picker).not.toHaveAttribute("open");
    });
  }

  test("een PDF lezen in een venster boven de les", async ({ page, hasTouch, baseURL }) => {
    const headers = { Origin: new URL(baseURL!).origin };
    const create = async (path: string, data: object) => {
      const response = await page.request.post(`/api/organizations/courses${path}`, { headers, data });
      expect(response.status()).toBe(201);
      return response.json();
    };
    const { course } = await create("", { title: `PDF lezen ${crypto.randomUUID().slice(0, 8)}`, description: null });
    const { module } = await create(`/${course.id}/modules`, { title: "Slides", description: null });
    const { lesson } = await create(`/${course.id}/modules/${module.id}/lessons`, { title: "Les 1", type: "PDF" });
    const upload = await page.request.put(`/api/courses/${course.id}/lesson-files/${lesson.id}?name=slides.pdf`, {
      headers: { ...headers, "Content-Type": "application/octet-stream" }, data: await readFile("tests/e2e/fixtures/lesson-media/handout.pdf"),
    });
    expect(upload.status()).toBe(204);

    await page.goto(`/courses/${course.id}/preview`, { waitUntil: "networkidle" });
    await press(page.getByRole("button", { name: "Document bekijken" }), hasTouch);
    const viewer = page.getByRole("dialog", { name: "slides.pdf" });
    await expect(viewer.getByText("Bladzijde 1 van 1")).toBeVisible();
    await expect(viewer.locator(".pdf-viewer__page .visually-hidden")).toHaveText("LMS lesson");
    expect(await viewer.locator("canvas").evaluate((canvas: HTMLCanvasElement) =>
      canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data.some((value, index) => index % 4 === 0 && value < 128))).toBe(true);
    await press(viewer.getByRole("button", { name: "Sluit slides.pdf" }), hasTouch);
    await expect(viewer).toHaveCount(0);
  });
});

/** Opent een menu met de knop onderaan en bovenaan het scherm: de hele lijst moet in beeld en aanklikbaar zijn. */
async function expectMenuFullyVisible(page: Page, menu: Locator, hasTouch: boolean | undefined) {
  const list = menu.locator("> [popover]");
  for (const block of ["end", "start"] as const) {
    await menu.evaluate((element, position) => element.scrollIntoView({ block: position }), block);
    await press(menu.locator("summary"), hasTouch);
    await expect(list).toBeInViewport({ ratio: 1 });
    const covered = await list.locator("a, button, label").evaluateAll((items) => items.filter((item) => {
      const box = item.getBoundingClientRect();
      // Een lange filterlijst scrolt in zichzelf; wat daar onder de rand valt, telt niet mee.
      if (box.bottom > item.closest("[popover]")!.getBoundingClientRect().bottom) return false;
      return !item.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
    }).length);
    expect(covered).toBe(0);
    await press(menu.locator("summary"), hasTouch);
    await expect(list).toBeHidden();
  }
}

for (const { name, role, path, menu } of [
  { name: "het meer-menu in de scholentabel", role: "platformbeheerder", path: "/organizations", menu: ".k-data-list .k-more-menu" },
  { name: "het meer-menu bij het personeel", role: "schoolbeheerder", path: "/admin/employees", menu: ".k-data-list .k-more-menu" },
  { name: "een filter", role: "schoolbeheerder", path: "/admin/employees", menu: ".filter-picker" },
] as const) {
  test.describe(name, () => {
    test.use({ storageState: signedInAs(role) });

    test("staat na een klik volledig in beeld", async ({ page, hasTouch }) => {
      await page.goto(path, { waitUntil: "networkidle" });
      await expectMenuFullyVisible(page, page.locator(menu).last(), hasTouch);
    });
  });
}

test.describe("het menu van een module in de cursusbouwer", () => {
  test.use({ storageState: signedInAs("schoolbeheerder") });

  test("staat na een klik volledig in beeld", async ({ page, hasTouch, baseURL }) => {
    const headers = { Origin: new URL(baseURL!).origin };
    const created = await page.request.post("/api/organizations/courses", { headers, data: { title: `Menu ${crypto.randomUUID().slice(0, 8)}`, description: null } });
    expect(created.status()).toBe(201);
    const { course } = await created.json();
    const added = await page.request.post(`/api/organizations/courses/${course.id}/modules`, { headers, data: { title: "Module 1", description: null } });
    expect(added.status()).toBe(201);
    await page.goto(`/admin/courses/${course.id}`, { waitUntil: "networkidle" });
    await expectMenuFullyVisible(page, page.locator(".course-builder-actions-menu").last(), hasTouch);
  });
});
