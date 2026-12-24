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
});
