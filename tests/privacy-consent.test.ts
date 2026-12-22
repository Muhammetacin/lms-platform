import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PrivacyView, PRIVACY_VERSION_DATE } from "../src/components/privacy-view.ts";
import { acceptPrivacyStatement, hasAcceptedPrivacy, PRIVACY_VERSION, type PrivacyConsentStore } from "../src/lib/privacy-consent-core.ts";

function memoryStore() {
  const saved: Array<{ userId: string; version: string; acceptedAt: Date }> = [];
  const store: PrivacyConsentStore = { async recordAcceptance(userId, version, acceptedAt) { saved.push({ userId, version, acceptedAt }); } };
  return { saved, store };
}

test("only the current version counts as accepted", () => {
  assert.equal(hasAcceptedPrivacy(PRIVACY_VERSION), true);
  assert.equal(hasAcceptedPrivacy(null), false);
  assert.equal(hasAcceptedPrivacy(undefined), false);
  assert.equal(hasAcceptedPrivacy("2026-12-21"), false, "the statement changed on 22 December (LMS-186)");
  assert.equal(hasAcceptedPrivacy("2026-12-21", "2027-01-10"), false, "a new statement asks everyone again");
});

test("the statement date and the consent version are the same", () => {
  assert.equal(PRIVACY_VERSION_DATE, PRIVACY_VERSION);
  assert.match(PRIVACY_VERSION, /^\d{4}-\d{2}-\d{2}$/);
});

test("accepting stores the version and the moment", async () => {
  const { saved, store } = memoryStore();
  const now = new Date("2026-12-21T12:00:00Z");
  const result = await acceptPrivacyStatement("user-1", { version: PRIVACY_VERSION, accepted: true }, store, now);
  assert.deepEqual(result, { ok: true, version: PRIVACY_VERSION, acceptedAt: now });
  assert.deepEqual(saved, [{ userId: "user-1", version: PRIVACY_VERSION, acceptedAt: now }]);
});

test("without an explicit yes nothing is stored", async () => {
  const { saved, store } = memoryStore();
  for (const body of [null, [], "yes", {}, { version: PRIVACY_VERSION }, { version: PRIVACY_VERSION, accepted: "true" }, { version: PRIVACY_VERSION, accepted: false }, { accepted: true }]) {
    assert.deepEqual(await acceptPrivacyStatement("user-1", body, store), { ok: false, error: "invalid_request" }, JSON.stringify(body));
  }
  assert.equal(saved.length, 0);
});

test("an old version of the statement cannot be accepted", async () => {
  const { saved, store } = memoryStore();
  assert.deepEqual(await acceptPrivacyStatement("user-1", { version: "2026-12-15", accepted: true }, store), { ok: false, error: "outdated_version" });
  assert.equal(saved.length, 0);
});

test("the statement explains the confirmation in Dutch and Turkish and shows the form instead of the back link", () => {
  const nl = renderToStaticMarkup(createElement(PrivacyView, { language: "nl", consent: createElement("form", { id: "consent-form" }) }));
  assert.match(nl, /Bevestigen dat je dit gelezen hebt/);
  assert.match(nl, /we het opnieuw/);
  assert.match(nl, /id="consent-form"/);
  assert.doesNotMatch(nl, /Terug naar aanmelden/);
  const tr = renderToStaticMarkup(createElement(PrivacyView, { language: "tr" }));
  assert.match(tr, /Okuduğunu onaylamak/);
  assert.match(tr, /Oturum açmaya dön/);
});
