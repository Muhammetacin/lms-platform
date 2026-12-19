import { expect, test } from "./support/fixtures.ts";
import { assertNoHorizontalOverflow, login } from "./support/flows.ts";

test("learners pick a colour and a light or dark mode that persist across pages and reloads", async ({ page, e2e }) => {
  await login(page, e2e.users.memberA);
  await expect(page).toHaveTitle("Mijn cursussen | Kademe");
  await expect(page.getByRole("link", { name: "Kademe — Mijn cursussen" }).locator(".kademe-mark")).toBeVisible();
  const shell = page.locator("html");
  const menu = page.locator(".user-menu");
  const trigger = menu.locator("summary");
  const options = page.getByRole("group", { name: "Thema's" });
  const modeToggle = page.getByRole("button", { name: "Donkere modus" });
  const lightToggle = page.getByRole("button", { name: "Lichte modus" });
  const heading = page.getByRole("heading", { name: "Mijn cursussen", level: 1 });
  await expect(shell).toHaveAttribute("data-theme", "gece");
  await expect(shell).toHaveAttribute("data-theme-mode", "light");
  await expect(options).toBeHidden();

  await trigger.press("Enter");
  await expect(options.getByRole("button")).toHaveCount(3);
  for (const name of ["Gece & Altın", "Lacivert & Turkuaz", "Mor & Nar"]) {
    await expect(options.getByRole("button", { name, exact: true })).toHaveAttribute("title", name);
  }
  await expect(options.getByRole("button", { name: "Gece & Altın" })).toHaveAttribute("aria-pressed", "true");
  await expect(modeToggle).toHaveAttribute("aria-pressed", "false");
  await expect(lightToggle).toHaveAttribute("aria-pressed", "true");
  await options.getByRole("button", { name: "Lacivert & Turkuaz" }).press("Enter");
  await expect(shell).toHaveAttribute("data-theme", "lacivert");
  await expect(shell).toHaveAttribute("data-theme-mode", "light");
  await expect(options.getByRole("button", { name: "Lacivert & Turkuaz" })).toBeFocused();
  await expect(options.getByRole("button", { name: "Lacivert & Turkuaz" })).toHaveAttribute("aria-pressed", "true");
  await expect(heading).toHaveCSS("color", "rgb(15, 27, 51)");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(241, 245, 251)");

  await modeToggle.press("Enter");
  await expect(shell).toHaveAttribute("data-theme-mode", "dark");
  await expect(modeToggle).toHaveAttribute("aria-pressed", "true");
  await expect(modeToggle).toBeFocused();
  await expect(shell).toHaveAttribute("data-theme", "lacivert");
  await expect(heading).toHaveCSS("color", "rgb(240, 249, 255)");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(10, 17, 40)");
  await page.keyboard.press("Escape");
  await expect(options).toBeHidden();
  await expect(trigger).toBeFocused();

  const navigation = page.getByRole("navigation", { name: "Leeromgeving" });
  for (const [path, item] of [["/learn/catalog", "Catalogus"], ["/learn/profile", "Profiel"], ["/learn/leaderboard", "Scorebord"]]) {
    await navigation.getByRole("link", { name: item, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    // v1.1.8: the menu item of the current page is the active one.
    await expect(navigation.getByRole("link", { name: item, exact: true })).toHaveAttribute("aria-current", "page");
    await expect(navigation.getByRole("link", { name: "Mijn cursussen", exact: true })).not.toHaveAttribute("aria-current", "page");
    await expect(shell).toHaveAttribute("data-theme", "lacivert");
    await expect(shell).toHaveAttribute("data-theme-mode", "dark");
  }
  await page.reload();
  await expect(shell).toHaveAttribute("data-theme-mode", "dark");
  await page.setViewportSize({ width: 320, height: 640 });
  // v1.3.6: op een telefoon is het gebruikersmenu weg; naam en keuzes staan onderaan het menu.
  await expect(trigger).toBeHidden();
  await page.getByRole("button", { name: "Menu openen" }).click();
  const drawer = page.locator("#learner-menu");
  await drawer.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await expect(drawer.getByRole("button", { name: "Donkere modus" })).toBeInViewport();
  await expect(drawer.getByRole("button", { name: "Uitloggen" })).toBeInViewport();
  await assertNoHorizontalOverflow(page);

  await drawer.getByRole("button", { name: "Mor & Nar" }).click();
  await expect(shell).toHaveAttribute("data-theme", "mor");
  await expect(shell).toHaveAttribute("data-theme-mode", "dark");
  await drawer.getByRole("button", { name: "Lichte modus" }).click();
  await expect(shell).toHaveAttribute("data-theme-mode", "light");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(246, 243, 250)");

  await drawer.getByRole("button", { name: "Türkçe" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr-TR");
  await expect(drawer.getByRole("group", { name: "Temalar" }).getByRole("button", { name: "Mor & Nar" })).toHaveAttribute("aria-pressed", "true");
  await expect(drawer.getByRole("button", { name: "Karanlık mod" })).toHaveAttribute("aria-pressed", "false");
});

test("a dark theme chosen before light variants existed stays dark", async ({ page, e2e, context, baseURL }) => {
  await context.addCookies([{ name: "lms-interface-theme", value: "mor", url: baseURL! }]);
  await login(page, e2e.users.memberA);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "mor");
  await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "dark");
});

test("staff choose colour and mode in the top bar menu and it applies to every page", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerA);
  const root = page.locator("html");
  const menu = page.getByRole("banner").locator(".user-menu");
  await expect(root).toHaveAttribute("data-theme", "gece");
  await expect(root).toHaveAttribute("data-theme-mode", "light");
  await expect(menu.locator("summary")).toContainText("Directeur");

  await menu.locator("summary").click();
  await menu.getByRole("button", { name: "Mor & Nar" }).click();
  await expect(root).toHaveAttribute("data-theme", "mor");
  await expect(page.locator(".admin-brand-mark")).toHaveCSS("background-color", "rgb(109, 40, 217)");
  await expect(page.locator(".admin-brand-mark")).toHaveCSS("background-image", "none");

  await menu.getByRole("button", { name: "Donkere modus" }).click();
  await expect(root).toHaveAttribute("data-theme-mode", "dark");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(18, 11, 31)");
  for (const path of ["/admin/courses", "/admin/employees", "/admin/reports"]) {
    await page.goto(path);
    await expect(root).toHaveAttribute("data-theme-mode", "dark");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("color", "rgb(250, 245, 255)");
  }
  await menu.locator("summary").click();
  await menu.getByRole("button", { name: /Uitloggen/ }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(root).toHaveAttribute("data-theme", "mor");
  await expect(root).toHaveAttribute("data-theme-mode", "dark");
});
