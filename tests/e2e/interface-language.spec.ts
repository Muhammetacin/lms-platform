import type { Locator } from "@playwright/test";
import { RELEASE_VERSION } from "../../src/lib/release-version.ts";
import { expect, test } from "./support/fixtures.ts";

async function expectVersionNextToLanguage(controls: Locator) {
  const version = controls.getByText(RELEASE_VERSION, { exact: true });
  const language = controls.locator(".language-picker summary");
  await expect(version).toBeInViewport();
  const dropdown = (await language.boundingBox())!;
  const label = (await version.boundingBox())!;
  expect(label.x).toBeGreaterThanOrEqual(dropdown.x + dropdown.width);
  expect(Math.abs(label.y + label.height / 2 - (dropdown.y + dropdown.height / 2))).toBeLessThan(2);
}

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
  await expect(page.getByRole("heading", { name: "Tekrar hoş geldiniz" })).toBeVisible();

  const sidebar = page.getByRole("complementary", { name: "Yönetim alanı" });
  const menu = sidebar.locator(".admin-sidebar-scroll");
  await expect.poll(() => menu.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeGreaterThan(0);
  await menu.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await expect(sidebar.getByRole("button", { name: "Çıkış yap" })).toBeInViewport();
  await expect(sidebar.locator(".language-picker summary")).toBeInViewport();
  await expectVersionNextToLanguage(sidebar);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr-TR");
  await page.setViewportSize({ width: 375, height: 667 });
  await expect(sidebar.getByRole("button", { name: "Çıkış yap" })).toBeHidden();
  await page.getByRole("button", { name: "Menüyü aç" }).click();
  await expect(sidebar.getByRole("button", { name: "Çıkış yap" })).toBeInViewport();
  await expect(sidebar.locator(".language-picker summary")).toBeInViewport();
  await expectVersionNextToLanguage(sidebar);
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
  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await signIn(e2e.users.memberA);
  await expect(page).toHaveURL(/\/learn$/);
  const header = page.locator(".learner-header-actions");
  await expectVersionNextToLanguage(header);
  await page.setViewportSize({ width: 375, height: 667 });
  await page.getByRole("button", { name: "Menüyü aç" }).click();
  await expectVersionNextToLanguage(header);
  await page.getByRole("navigation", { name: "Öğrenme alanı" }).getByRole("link", { name: "Katalog", exact: true }).click();
  await expect(page).toHaveURL(/\/learn\/catalog$/);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr-TR");
  await expect(page.locator(".language-picker summary")).toContainText("Türkçe");
  await page.goto("/learn/profiles/not-found");
  await expect(page.getByRole("heading", { name: "Sayfa bulunamadı" })).toBeVisible();
});
