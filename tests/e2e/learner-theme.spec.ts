import { expect, test } from "./support/fixtures.ts";
import { assertNoHorizontalOverflow, login } from "./support/flows.ts";

test("learners pick a colour theme that persists across pages and reloads", async ({ page, e2e }) => {
  await login(page, e2e.users.memberA);
  await expect(page).toHaveTitle("Mijn cursussen | Kademe");
  await expect(page.getByRole("link", { name: "Kademe — Mijn cursussen" }).locator(".kademe-mark")).toBeVisible();
  const shell = page.locator(".learner-shell");
  const picker = page.locator(".theme-picker summary");
  await expect(shell).toHaveAttribute("data-theme", "light");
  await expect(shell).toHaveAttribute("data-theme-mode", "light");
  await expect(picker).toHaveAccessibleName("Thema: Licht");

  await picker.press("Enter");
  const options = page.getByRole("group", { name: "Thema's" });
  await expect(options.getByRole("button")).toHaveCount(4);
  for (const name of ["Licht", "Gece & Altın", "Lacivert & Turkuaz", "Mor & Nar"]) {
    await expect(options.getByRole("button", { name, exact: true })).toHaveAttribute("title", name);
  }
  await expect(options.getByRole("button", { name: "Licht" })).toHaveAttribute("aria-pressed", "true");
  await options.getByRole("button", { name: "Lacivert & Turkuaz" }).press("Enter");
  await expect(shell).toHaveAttribute("data-theme", "lacivert");
  await expect(shell).toHaveAttribute("data-theme-mode", "dark");
  await expect(picker).toBeFocused();
  await expect(picker).toHaveAccessibleName("Thema: Lacivert & Turkuaz");
  await expect(page.getByRole("heading", { name: "Mijn cursussen", level: 1 })).toHaveCSS("color", "rgb(240, 249, 255)");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(10, 17, 40)");

  for (const path of ["/learn/catalog", "/learn/profile", "/learn/leaderboard"]) {
    await page.goto(path);
    await expect(shell).toHaveAttribute("data-theme", "lacivert");
  }
  await page.reload();
  await expect(shell).toHaveAttribute("data-theme", "lacivert");
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(picker).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await picker.click();
  await page.getByRole("button", { name: "Mor & Nar" }).click();
  await expect(shell).toHaveAttribute("data-theme", "mor");
  await picker.click();
  await page.getByRole("button", { name: "Gece & Altın" }).click();
  await expect(shell).toHaveAttribute("data-theme", "gece");

  await page.locator(".language-picker summary").click();
  await page.getByRole("button", { name: "Türkçe" }).click();
  await expect(page.locator(".theme-picker summary")).toHaveAccessibleName("Tema: Gece & Altın");
  await page.locator(".theme-picker summary").click();
  await page.getByRole("button", { name: "Açık" }).click();
  await expect(shell).toHaveAttribute("data-theme-mode", "light");
  await expect(page.locator("body")).not.toHaveCSS("background-color", "rgb(10, 20, 16)");
});
