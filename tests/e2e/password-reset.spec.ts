import { expect, test } from "./support/fixtures.ts";
import { apiRequest, login } from "./support/flows.ts";
import { allButLanguage } from "./support/language.ts";

/** LMS-152 (#162). The full mail flow runs in the production suite; here the screens and rights. */
test("the sign-in page links to the reset request, and a broken link is refused", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Wachtwoord vergeten?" }).click();
  await expect(page).toHaveURL(/\/auth\/forgot-password$/);
  await expect(page.getByRole("heading", { name: "Wachtwoord vergeten" })).toBeVisible();
  await page.goto(`/auth/reset-password#token=${"A".repeat(43)}`);
  await expect(page.getByRole("alert").filter({ hasText: "Deze herstellink is ongeldig" })).toBeVisible();
  await expect(page).toHaveURL(/\/auth\/reset-password$/);
});

test("only the schoolbeheerder and directeur can send a reset link", async ({ page, e2e }) => {
  await login(page, e2e.users.adminA);
  const { employees } = (await apiRequest(page, "/api/organizations/employees", "GET")).body as { employees: Array<{ id: string; email: string }> };
  const member = employees.find(({ email }) => email === e2e.users.memberA.email)!;
  const owner = employees.find(({ email }) => email === e2e.users.ownerA.email)!;
  await page.goto(`/admin/employees/${member.id}`);
  // v1.4.21 (#215): de herstellink staat in het meer-menu van de persoon.
  await page.locator(".person-hero summary").click();
  await expect(page.getByRole("button", { name: "Herstellink sturen" })).toBeVisible();
  await page.goto(`/admin/employees/${owner.id}`);
  await expect(page.getByRole("button", { name: "Herstellink sturen" })).toHaveCount(0);
  // Without a mail service the request is refused, never half-done; for the directeur it is forbidden.
  expect((await apiRequest(page, `/api/organizations/employees/${owner.id}/password-reset`, "POST", {})).status).toBe(403);

  await page.context().clearCookies(allButLanguage);
  await login(page, e2e.users.memberA);
  expect((await apiRequest(page, `/api/organizations/employees/${member.id}/password-reset`, "POST", {})).status).toBe(403);
});
