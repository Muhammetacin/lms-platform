import { expect, test } from "./support/fixtures.ts";

test("the health endpoint answers without a session and never caches", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = await response.json();
  expect(body).toMatchObject({ status: "ok", database: "ok" });
  expect(body.version).toMatch(/^v\d+\.\d+\.\d+$/);
  expect(Object.keys(body).sort()).toEqual(["checkedAt", "database", "status", "version"]);
});
