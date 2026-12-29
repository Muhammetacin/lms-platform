import assert from "node:assert/strict";
import test from "node:test";
import { failureDetails, logFailure } from "../src/lib/log-failure.ts";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminShellView } from "../src/components/admin-portal-view.ts";
import { checkHealth } from "../src/lib/health-core.ts";
import { RELEASE_VERSION } from "../src/lib/release-version.ts";
import { readSupportEmail } from "../src/lib/support-contact.ts";

const now = () => new Date("2026-12-12T10:00:00.000Z");

test("health is ok when the database answers", async () => {
  assert.deepEqual(await checkHealth(async () => 1, { now }), {
    status: "ok", database: "ok", version: RELEASE_VERSION, checkedAt: "2026-12-12T10:00:00.000Z",
  });
});

test("health reports unavailable without leaking the database error", async () => {
  const report = await checkHealth(async () => { throw new Error("connect ECONNREFUSED db.internal:5432 password=secret"); }, { now });
  assert.equal(report.status, "unavailable");
  assert.equal(report.database, "unavailable");
  assert.doesNotMatch(JSON.stringify(report), /ECONNREFUSED|internal|secret/);
});

test("a hanging database counts as unavailable after the timeout", async () => {
  const started = Date.now();
  const report = await checkHealth(() => new Promise(() => {}), { now, timeoutMs: 50 });
  assert.equal(report.status, "unavailable");
  assert.ok(Date.now() - started < 1000);
});

test("support e-mail is only shown for a valid address", () => {
  assert.equal(readSupportEmail(undefined), null);
  assert.equal(readSupportEmail(""), null);
  assert.equal(readSupportEmail("geen adres"), null);
  assert.equal(readSupportEmail("a@b"), null);
  assert.equal(readSupportEmail("x@y.z\" onclick=\"x"), null);
  assert.equal(readSupportEmail(" support@school.example "), "support@school.example");
});

test("the admin sidebar shows the support link only when configured", () => {
  const props = { profile: { name: "Directeur", email: "d@school.example", organizationName: "School" }, role: "OWNER" as const,
    navigation: null };
  assert.doesNotMatch(renderToStaticMarkup(createElement(AdminShellView, props)), /mailto:/);
  const nl = renderToStaticMarkup(createElement(AdminShellView, { ...props, supportEmail: "support@school.example" }));
  assert.match(nl, /href="mailto:support@school\.example\?subject=Kademe%20v/);
  assert.match(nl, /Hulp nodig\? Mail support/);
  const tr = renderToStaticMarkup(createElement(AdminShellView, { ...props, supportEmail: "support@school.example", language: "tr" }));
  assert.match(tr, /Yardım mı lazım\? Desteğe yazın/);
});

test("a failure is logged with its kind, code and place, never with its message (v2.0.45)", (t) => {
  const logged = t.mock.method(console, "error", () => {});
  const error = Object.assign(new Error("Unique constraint failed for ayse@example.test\n    met een tweede regel"), {
    name: "PrismaClientKnownRequestError", code: "P2002", meta: { modelName: "User", target: ["ayse@example.test"] },
  });
  logFailure("Course request could not be completed.", error, { operation: "create" });
  const [message, details] = logged.mock.calls[0]!.arguments as unknown as [string, Record<string, unknown> & { place: string[] }];
  assert.equal(message, "Course request could not be completed.");
  assert.deepEqual({ ...details, place: null }, { operation: "create", kind: "PrismaClientKnownRequestError", code: "P2002", model: "User", place: null });
  assert.match(details.place[0]!, /^at .*health\.test\.ts/);
  assert.equal(JSON.stringify(details).includes("ayse"), false);
  assert.equal(JSON.stringify(details).includes("tweede regel"), false);
  assert.deepEqual(failureDetails("ayse@example.test"), { kind: "string" });
  logFailure("Page could not be loaded.", Object.assign(new Error("Dynamic server usage"), { digest: "DYNAMIC_SERVER_USAGE" }));
  assert.equal(logged.mock.callCount(), 1, "Next.js steers rendering with marked errors");
});
