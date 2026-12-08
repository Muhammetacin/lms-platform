import { expect, test } from "./support/fixtures.ts";
import { assertNoHorizontalOverflow, login } from "./support/flows.ts";

test("learners pick a colour and a light or dark mode that persist across pages and reloads", async ({ page, e2e }) => {
  await login(page, e2e.users.memberA);
  await expect(page).toHaveTitle("Mijn cursussen | Kademe");
  await expect(page.getByRole("link", { name: "Kademe — Mijn cursussen" }).locator(".kademe-mark")).toBeVisible();
  const shell = page.locator(".learner-shell");
  const picker = page.locator(".theme-picker summary");
  const modeToggle = page.getByRole("button", { name: "Donkere modus" });
  const heading = page.getByRole("heading", { name: "Mijn cursussen", level: 1 });
  await expect(shell).toHaveAttribute("data-theme", "gece");
  await expect(shell).toHaveAttribute("data-theme-mode", "light");
  await expect(picker).toHaveAccessibleName("Thema: Gece & Altın");
  await expect(modeToggle).toHaveAttribute("aria-pressed", "false");

  await picker.press("Enter");
  const options = page.getByRole("group", { name: "Thema's" });
  await expect(options.getByRole("button")).toHaveCount(3);
  for (const name of ["Gece & Altın", "Lacivert & Turkuaz", "Mor & Nar"]) {
    await expect(options.getByRole("button", { name, exact: true })).toHaveAttribute("title", name);
  }
  await expect(options.getByRole("button", { name: "Gece & Altın" })).toHaveAttribute("aria-pressed", "true");
  await options.getByRole("button", { name: "Lacivert & Turkuaz" }).press("Enter");
  await expect(shell).toHaveAttribute("data-theme", "lacivert");
  await expect(shell).toHaveAttribute("data-theme-mode", "light");
  await expect(picker).toBeFocused();
  await expect(picker).toHaveAccessibleName("Thema: Lacivert & Turkuaz");
  await expect(heading).toHaveCSS("color", "rgb(16, 34, 58)");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(240, 245, 248)");

  await modeToggle.press("Enter");
  await expect(shell).toHaveAttribute("data-theme-mode", "dark");
  await expect(modeToggle).toHaveAttribute("aria-pressed", "true");
  await expect(modeToggle).toBeFocused();
  await expect(shell).toHaveAttribute("data-theme", "lacivert");
  await expect(heading).toHaveCSS("color", "rgb(240, 249, 255)");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(10, 17, 40)");

  for (const path of ["/learn/catalog", "/learn/profile", "/learn/leaderboard"]) {
    await page.goto(path);
    await expect(shell).toHaveAttribute("data-theme", "lacivert");
    await expect(shell).toHaveAttribute("data-theme-mode", "dark");
  }
  await page.reload();
  await expect(shell).toHaveAttribute("data-theme-mode", "dark");
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(picker).toBeVisible();
  await expect(modeToggle).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await picker.click();
  await page.getByRole("button", { name: "Mor & Nar" }).click();
  await expect(shell).toHaveAttribute("data-theme", "mor");
  await expect(shell).toHaveAttribute("data-theme-mode", "dark");
  await modeToggle.click();
  await expect(shell).toHaveAttribute("data-theme-mode", "light");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(246, 243, 250)");

  await page.locator(".language-picker summary").click();
  await page.getByRole("button", { name: "Türkçe" }).click();
  await expect(page.locator(".theme-picker summary")).toHaveAccessibleName("Tema: Mor & Nar");
  await expect(page.getByRole("button", { name: "Karanlık mod" })).toHaveAttribute("aria-pressed", "false");
});

test("a dark theme chosen before light variants existed stays dark", async ({ page, e2e, context, baseURL }) => {
  await context.addCookies([{ name: "lms-interface-theme", value: "mor", url: baseURL! }]);
  await login(page, e2e.users.memberA);
  await expect(page.locator(".learner-shell")).toHaveAttribute("data-theme", "mor");
  await expect(page.locator(".learner-shell")).toHaveAttribute("data-theme-mode", "dark");
});
