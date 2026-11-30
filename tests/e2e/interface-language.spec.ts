import { expect, test } from "./support/fixtures.ts";

test("the language choice persists across authentication and sidebar scrolling", async ({ page, e2e }) => {
  await page.setViewportSize({ width: 1100, height: 325 });
  await page.goto("/login");
  await expect(page.locator("html")).toHaveAttribute("lang", "nl-BE");
  await page.getByRole("button", { name: "Türkçe" }).press("Enter");
  await expect(page.locator("html")).toHaveAttribute("lang", "tr-TR");
  await expect(page.getByRole("button", { name: "Türkçe" })).toHaveAttribute("aria-pressed", "true");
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
  await expect(sidebar.getByRole("button", { name: "Nederlands" })).toBeInViewport();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr-TR");
  await page.setViewportSize({ width: 375, height: 667 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(sidebar.getByRole("button", { name: "Çıkış yap" })).toBeInViewport();
  await expect(sidebar.getByRole("button", { name: "Nederlands" })).toBeInViewport();
  await sidebar.getByRole("button", { name: "Çıkış yap" }).click();
  await expect(page.getByRole("button", { name: "Oturum aç", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Nederlands" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "nl-BE");
});
