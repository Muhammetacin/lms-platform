import { expect, test } from "./support/fixtures.ts";

test("pages carry the security headers and a content security policy", async ({ request }) => {
  const response = await request.get("/login");
  expect(response.status()).toBe(200);
  const headers = response.headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).toContain("object-src 'none'");
  expect(headers["x-powered-by"]).toBeUndefined();
  expect(headers["cross-origin-resource-policy"]).toBe("same-origin");
});

test("API routes carry the shared headers but no page policy", async ({ request }) => {
  const headers = (await request.get("/api/health")).headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["content-security-policy"]).toBeUndefined();
});

test("the privacy and cookie statement is public and linked from the sign-in page", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Privacy en cookies" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1, name: "Hoe Kademe met je gegevens omgaat" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "lms_organization" })).toBeVisible();
});
