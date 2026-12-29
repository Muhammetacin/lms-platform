import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PrivacyView, privacyCookies } from "../src/components/privacy-view.ts";
import { organizationSelectionCookie } from "../src/lib/organization-selection.ts";
import { interfaceLanguageCookie } from "../src/lib/interface-language.ts";
import { interfaceModeCookie, interfaceThemeCookie } from "../src/lib/interface-theme.ts";

const listed = privacyCookies.map(({ name }) => name);

test("the cookie table lists every cookie the code sets", () => {
  for (const name of ["__Host-lms_session", "__Host-lms_device", organizationSelectionCookie, interfaceLanguageCookie, interfaceThemeCookie, interfaceModeCookie]) {
    assert.ok(listed.includes(name as never), name);
  }
});

test("the statement is readable in Dutch and Turkish and names the school as controller", () => {
  const nl = renderToStaticMarkup(createElement(PrivacyView, { language: "nl", supportEmail: "hulp@example.test" }));
  assert.match(nl, /verwerkingsverantwoordelijke/);
  assert.match(nl, /Gegevensbeschermingsautoriteit/);
  assert.match(nl, /mailto:hulp@example\.test/);
  assert.match(nl, /lms_organization/);
  const tr = renderToStaticMarkup(createElement(PrivacyView, { language: "tr" }));
  assert.match(tr, /veri sorumlusu/);
  assert.match(tr, /okulunun müdürü/);
});
