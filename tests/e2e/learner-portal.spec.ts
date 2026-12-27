import { expect, test } from "./support/fixtures.ts";
import { apiRequest, login, signOutThroughMenu } from "./support/flows.ts";

test("guests visiting the root or learner portal are redirected to sign-in", async ({ page }) => {
  for (const path of ["/", "/learn"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: "Aanmelden" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Mijn cursussen" })).toHaveCount(0);
  }
});

test("a guest who opens a page inside Kademe continues there after signing in", async ({ page, e2e }) => {
  await page.goto("/learn/profile");
  await expect(page).toHaveURL(/\/login\?next=%2Flearn%2Fprofile$/);
  await page.getByLabel("E-mailadres").fill(e2e.users.memberA.email);
  await page.getByLabel("Wachtwoord", { exact: true }).fill(e2e.users.memberA.password);
  await page.getByRole("button", { name: "Aanmelden" }).click();
  await expect(page).toHaveURL(/\/learn\/profile$/);
});

test("active members reach their learner home without access to administration", async ({ page, e2e }) => {
  await login(page, e2e.users.memberA);
  await expect(page.getByRole("heading", { name: "Mijn cursussen", level: 2 })).toBeVisible();

  for (const path of ["/", "/login"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/learn$/);
  }

  await page.goto(`/learn?organizationId=${e2e.organizationB.id}`);
  await expect(page.getByRole("heading", { name: "Je hebt nog geen cursussen" })).toBeVisible();
  await expect(page.getByText(e2e.organizationB.name, { exact: true })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Beheer" })).toHaveCount(0);
  expect((await apiRequest(page, "/api/organizations/courses", "GET")).status).toBe(403);

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Geen toegang" })).toBeVisible();
});

test("owner and admin keep their dashboard as the entry point", async ({ page, e2e }) => {
  for (const user of [e2e.users.ownerA, e2e.users.adminA]) {
    await login(page, user);
    await expect(page.getByRole("heading", { name: "Welkom terug" })).toBeVisible();

    await page.goto("/learn");
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("navigation", { name: "Beheer" })).toBeVisible();

    await signOutThroughMenu(page);
    await expect(page).toHaveURL(/\/login$/);
  }
});

test("signed-in users with an inactive membership can exit the denied state", async ({ page, e2e }) => {
  await login(page, e2e.users.inactiveMember, "/");
  await expect(page.getByRole("heading", { name: "Geen toegang" })).toBeVisible();

  await page.goto(`/learn?organizationId=${e2e.organizationA.id}`);
  await expect(page.getByRole("heading", { name: "Geen toegang" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mijn cursussen" })).toHaveCount(0);

  await page.getByRole("button", { name: /Uitloggen|Sign out/ }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/learn");
  await expect(page).toHaveURL(/\/login$/);
});

test("the learner home fits a narrow screen and supports keyboard sign-out", async ({ page, e2e }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await login(page, e2e.users.memberA);
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Je hebt nog geen cursussen" })).toBeVisible();
  const hasHorizontalOverflow = await page.evaluate(() =>
    document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasHorizontalOverflow).toBe(false);

  const homeLink = page.getByRole("link", { name: "Kademe — Mijn cursussen" });
  const logout = page.getByRole("button", { name: "Uitloggen" });
  await expect(homeLink).toHaveAttribute("aria-current", "page");
  // v1.3.6: op een telefoon is het gebruikersmenu uit de kop weg; na het logo komt meteen Menu.
  await expect(page.locator(".user-menu")).toBeHidden();
  await homeLink.focus();
  await page.keyboard.press("Tab");
  const menuButton = page.getByRole("button", { name: "Menu openen" });
  await expect(menuButton).toBeFocused();
  await expect(logout).toBeHidden();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Mijn cursussen", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Catalogus", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Profiel", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Scorebord", exact: true })).toBeFocused();
  // v1.3.5: het menu vult het scherm onder de kop, scrolt en bevat taal, kleur, weergave en Uitloggen.
  const drawer = page.locator("#learner-menu");
  await expect.poll(async () => {
    const box = await drawer.boundingBox();
    return [box?.width, Math.round((box?.y ?? 0) + (box?.height ?? 0))];
  }).toEqual([320, 640]);
  const closeButton = page.getByRole("button", { name: "Menu sluiten" });
  await expect(closeButton).toBeInViewport();
  const drawerLogout = drawer.getByRole("button", { name: "Uitloggen" });
  await drawerLogout.scrollIntoViewIfNeeded();
  await expect(drawerLogout).toBeInViewport();
  await expect(drawer.getByRole("button", { name: "Türkçe" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Donkere modus" })).toBeVisible();
  await expect(drawer.locator(".menu-identity")).toContainText("Leerling");
  await page.keyboard.press("Escape");
  await expect(menuButton).toBeFocused();
  await expect(drawerLogout).toBeHidden();

  await page.keyboard.press("Enter");
  const nederlands = drawer.getByRole("button", { name: "Nederlands" });
  await nederlands.focus();
  await expect(nederlands).toBeFocused();
  for (let step = 0; step < 6; step += 1) await page.keyboard.press("Tab");
  await expect(drawer.getByRole("button", { name: "Donkere modus" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(drawer.getByRole("link", { name: "Privacy en cookies" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(drawerLogout).toBeFocused();
  await expect(drawerLogout).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/learn");
  await expect(page).toHaveURL(/\/login$/);
});

test("the user menu stays open when focus leaves it without a new target, as after a tap in Safari", async ({ page, e2e }) => {
  // v1.3.6: op een telefoon is het gebruikersmenu weg; dit geldt nu voor een iPad.
  await page.setViewportSize({ width: 820, height: 664 });
  await login(page, e2e.users.memberA);
  const menu = page.locator(".user-menu");
  await menu.locator("summary").click();
  await expect(menu).toHaveAttribute("open", "");
  // Safari geeft een aangetikte knop geen focus: de focus valt naar de pagina zonder relatedTarget.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(menu).toHaveAttribute("open", "");
  await menu.getByRole("button", { name: "Türkçe" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr-TR");
  await page.mouse.click(12, 620);
  await expect(menu).not.toHaveAttribute("open", "");
});
