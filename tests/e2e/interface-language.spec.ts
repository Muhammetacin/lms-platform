import type { Page } from "@playwright/test";
import { RELEASE_VERSION } from "../../src/lib/release-version.ts";
import { expect, test } from "./support/fixtures.ts";

/** Opens the user menu in the top bar (language, colour, mode, sign out). */
async function openUserMenu(page: Page) {
  const menu = page.locator(".user-menu");
  if (!await menu.evaluate((element) => (element as HTMLDetailsElement).open)) await menu.locator("summary").click();
  await expect(menu.locator(".user-menu-panel")).toBeInViewport();
  return menu;
}

test.describe("without a language choice", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the app opens in Turkish and keeps Dutch once chosen", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator("html")).toHaveAttribute("lang", "tr-TR");
    await expect(page.getByRole("button", { name: "Oturum aç", exact: true })).toBeVisible();
    await page.locator(".language-picker summary").click();
    await page.getByRole("button", { name: "Nederlands" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "nl-BE");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "nl-BE");
  });
});

test("the language choice persists across authentication and sidebar scrolling", async ({ page, e2e }) => {
  await page.setViewportSize({ width: 1100, height: 325 });
  await page.goto("/login");
  await expect(page.locator("html")).toHaveAttribute("lang", "nl-BE");
  await page.locator(".language-picker summary").press("Enter");
  await page.getByRole("button", { name: "Türkçe" }).press("Enter");
  await expect(page.locator("html")).toHaveAttribute("lang", "tr-TR");
  await expect(page.locator(".language-picker summary")).toContainText("Türkçe");
  await page.getByLabel("E-posta adresi").fill(e2e.users.ownerA.email);
  await page.getByLabel("Parola").fill(e2e.users.ownerA.password);
  await page.getByRole("button", { name: "Oturum aç", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  // v1.4.13 (#215a): the dashboard greets the teacher by first name.
  await expect(page.getByRole("heading", { name: /^Tekrar hoş geldin/, level: 1 })).toBeVisible();

  const sidebar = page.getByRole("complementary", { name: "Yönetim alanı" });
  const menu = sidebar.locator(".admin-sidebar-scroll");
  await expect.poll(() => menu.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeGreaterThan(0);
  await menu.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await expect(sidebar.getByText(RELEASE_VERSION, { exact: true })).toBeInViewport();
  await expect(sidebar.getByRole("button", { name: "Çıkış yap" })).toHaveCount(0);
  await expect((await openUserMenu(page)).getByRole("button", { name: "Türkçe" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr-TR");
  await page.setViewportSize({ width: 375, height: 667 });
  await expect(sidebar.getByText(RELEASE_VERSION, { exact: true })).toBeHidden();
  await page.getByRole("button", { name: "Menüyü aç" }).click();
  // v1.3.5: het menu vult het scherm en scrolt zelf; onderaan staan instellingen en versie.
  await expect.poll(() => sidebar.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeGreaterThan(0);
  await sidebar.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await expect(sidebar.getByText(RELEASE_VERSION, { exact: true })).toBeInViewport();
  await expect(sidebar.getByRole("button", { name: "Türkçe" })).toHaveAttribute("aria-pressed", "true");
  await expect(sidebar.getByRole("button", { name: "Çıkış yap" })).toBeInViewport();
  // v1.3.6: op een telefoon staat de naam alleen nog onderaan het menu, niet meer in de kop.
  await expect(sidebar.locator(".menu-identity")).toContainText("Müdür");
  await expect(page.getByRole("banner").locator(".user-menu")).toBeHidden();
  await sidebar.getByRole("button", { name: "Çıkış yap" }).click();
  await expect(page.getByRole("button", { name: "Oturum aç", exact: true })).toBeVisible();
  await page.locator(".language-picker summary").click();
  await page.getByRole("button", { name: "Nederlands" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "nl-BE");
});

test("Turkish course validation and learner navigation use the selected language", async ({ page, e2e }) => {
  await page.goto("/login");
  await page.locator(".language-picker summary").click();
  await page.getByRole("button", { name: "Türkçe" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr-TR");

  const signIn = async (user: typeof e2e.users.ownerA) => {
    await page.getByLabel("E-posta adresi").fill(user.email);
    await page.getByLabel("Parola").fill(user.password);
    await page.getByRole("button", { name: "Oturum aç", exact: true }).click();
  };

  await signIn(e2e.users.ownerA);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/courses/new");
  await page.getByRole("button", { name: "Kurs oluştur", exact: true }).click();
  await expect(page.getByLabel("Başlık", { exact: true })).toHaveAccessibleDescription(/En az 2 karakterlik bir başlık girin/);
  await (await openUserMenu(page)).getByRole("button", { name: "Çıkış yap" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await signIn(e2e.users.memberA);
  await expect(page).toHaveURL(/\/learn$/);
  const header = page.locator(".learner-header");
  await expect(header.getByText(RELEASE_VERSION, { exact: true })).toBeInViewport();
  await expect((await openUserMenu(page)).getByRole("button", { name: "Türkçe" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 375, height: 667 });
  await expect(page.locator(".user-menu summary")).toBeHidden();
  await page.getByRole("button", { name: "Menüyü aç" }).click();
  const learnerMenu = page.locator("#learner-menu");
  await learnerMenu.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await expect(header.getByText(RELEASE_VERSION, { exact: true })).toBeInViewport();
  await learnerMenu.evaluate((element) => { element.scrollTop = 0; });
  await page.getByRole("navigation", { name: "Öğrenme alanı" }).getByRole("link", { name: "Katalog", exact: true }).click();
  await expect(page).toHaveURL(/\/learn\/catalog$/);
  await page.reload();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator("html")).toHaveAttribute("lang", "tr-TR");
  await expect(page.locator(".user-menu summary")).toHaveAccessibleName(/^Ayarlar: /);
  await page.goto("/learn/profiles/not-found");
  await expect(page.getByRole("heading", { name: "Sayfa bulunamadı" })).toBeVisible();
});
