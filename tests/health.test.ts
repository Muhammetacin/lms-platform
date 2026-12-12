import assert from "node:assert/strict";
import test from "node:test";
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
    navigation: null, logoutControl: null };
  assert.doesNotMatch(renderToStaticMarkup(createElement(AdminShellView, props)), /mailto:/);
  const nl = renderToStaticMarkup(createElement(AdminShellView, { ...props, supportEmail: "support@school.example" }));
  assert.match(nl, /href="mailto:support@school\.example\?subject=Kademe%20v/);
  assert.match(nl, /Hulp nodig\? Mail support/);
  const tr = renderToStaticMarkup(createElement(AdminShellView, { ...props, supportEmail: "support@school.example", language: "tr" }));
  assert.match(tr, /Yardım mı lazım\? Desteğe yazın/);
});
