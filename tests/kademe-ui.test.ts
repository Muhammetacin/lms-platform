import assert from "node:assert/strict";
import test from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ErrorState } from "../src/components/error-state.ts";
import { UiIcon } from "../src/components/ui-icon.ts";
import {
  KCourseCard, KDataList, KLessonRow, KLevelRing, KMedalItem, KProgressBar, KResultCard, KStatTile, KStateCard, KStatusText,
  medalGradeName, progressText,
} from "../src/components/kademe-ui.ts";

const render = (element: ReturnType<typeof h>) => renderToStaticMarkup(element);
const lockPath = /d="([^"]+)"/.exec(render(h(UiIcon, { name: "lock" })))![1];

test("the progress bar always says its value in words and stays neutral at zero (v1.4.9)", () => {
  const html = render(h(KProgressBar, { done: 4, total: 6, label: "Afgeronde lessen", language: "nl" }));
  assert.match(html, /role="progressbar"/);
  assert.match(html, /aria-valuenow="4"/);
  assert.match(html, /aria-valuemax="6"/);
  assert.match(html, /aria-valuetext="4 van 6"/);
  assert.match(html, />4 van 6</);
  assert.match(html, /width:67%/);
  assert.match(render(h(KProgressBar, { done: 0, total: 8, label: "x", language: "nl" })), /data-state="empty"/);
  // Waarden buiten het bereik worden begrensd.
  assert.match(render(h(KProgressBar, { done: 9, total: 6, label: "x", language: "nl" })), /aria-valuenow="6"/);
  assert.equal(progressText(2, 5, "tr"), "5 içinden 2");
});

test("a status shows an icon and a word, never colour alone (v1.4.9)", () => {
  const html = render(h(KStatusText, { status: "waiting" }, "Wacht op nakijken"));
  assert.match(html, /data-status="waiting"/);
  assert.match(html, /<svg class="ui-icon"[^>]*aria-hidden="true"/);
  assert.match(html, /Wacht op nakijken/);
});

test("a medal has its grade as a word and a lock when not earned (v1.4.9)", () => {
  const earned = render(h(KMedalItem, { shape: "hex", grade: "gold", icon: "award", name: "Cursus afgerond", language: "nl" }));
  assert.match(earned, /<figure class="k-medal-item" data-earned="true">/);
  assert.match(earned, /data-grade="gold"/);
  assert.match(earned, />Goud</);
  const locked = render(h(KMedalItem, { shape: "shield", grade: "silver", icon: "star", name: "Tafels", earned: false, language: "tr" }));
  assert.match(locked, /data-earned="false"/);
  assert.match(locked, /Henüz kazanılmadı · Gümüş/);
  assert.ok(locked.includes(`<path d="${lockPath}"`), "lock icon");
  assert.equal(medalGradeName("platinum", "nl"), "Platina");
});

test("a zero stat tile is marked neutral (v1.4.9)", () => {
  const html = render(h(KStatTile, { visual: null, value: "0", label: "nieuwe trofeeën", neutral: true }));
  assert.match(html, /class="k-stat-tile is-neutral"/);
});

test("a course card title is the link and the action sits above the stretched area (v1.4.9)", () => {
  const html = render(h(KCourseCard, {
    cover: null, title: "Rekenen", href: "/learn/courses/1", state: "busy", progress: { done: 2, total: 5 },
    action: h("a", { href: "/learn/courses/1/lessons/3" }, "Verder"), language: "nl",
  }));
  assert.match(html, /<h3 class="k-course-card-title"><a href="\/learn\/courses\/1" class="k-stretched-link">Rekenen<\/a><\/h3>/);
  assert.match(html, /class="k-course-card-action"/);
  assert.match(html, /Bezig/);
  assert.match(html, /2 van 5/);
});

test("a lesson row names its number for screen readers and marks the current lesson (v1.4.9)", () => {
  const html = render(h(KLessonRow, { number: 4, icon: "video", title: "Signaalwoorden", href: "#l4", typeLabel: "Video", xp: 15, status: "now", language: "nl" }));
  assert.match(html, /aria-current="step"/);
  assert.match(html, /<span class="k-visually-hidden">Les 4: <\/span>/);
  assert.match(html, /Video · 15 XP/);
  assert.match(html, />Nu</);
  assert.doesNotMatch(render(h(KLessonRow, { number: 1, icon: "text", title: "A", typeLabel: "Tekst", status: "done", language: "nl" })), /aria-current/);
});

test("rings have a text alternative (v1.4.9)", () => {
  assert.match(render(h(KLevelRing, { level: 12, progress: 0.66, language: "nl" })), /role="img" [^>]*aria-label="Level 12, 66% naar het volgende level"/);
  const result = render(h(KResultCard, { passed: false, score: 4, total: 8, title: "Bijna!", text: "x", actions: null, titleId: "r", language: "nl" }));
  assert.match(result, /aria-label="4 van 8 goed"/);
  assert.match(result, /data-passed="false"/);
});

test("a state card has one heading, a sentence and an optional help line (v1.4.9)", () => {
  const html = render(h(KStateCard, { illustration: "not-found", title: "Deze pagina bestaat niet", text: "Oud.", help: "Vraag het aan je leraar.", headingLevel: 1, titleId: "s" }));
  assert.match(html, /<section class="k-state-card" aria-labelledby="s">/);
  assert.match(html, /<svg class="k-illustration"[^>]*aria-hidden="true"/);
  assert.match(html, /<h1 id="s" class="k-state-card-title">/);
  assert.match(html, /k-state-card-help/);
});

test("the data list is a real table with labels for the phone layout (v1.4.9)", () => {
  const html = render(h(KDataList, {
    caption: "Leerlingen",
    columns: [{ key: "name", label: "Naam" }, { key: "class", label: "Klas" }, { key: "actions", label: "Acties", hideLabelOnPhone: true }],
    rows: [{ key: "1", cells: { name: "Emre", class: "5-6", actions: "…" } }],
  }));
  assert.match(html, /<caption class="k-visually-hidden">Leerlingen<\/caption>/);
  assert.match(html, /<th scope="col">Naam<\/th>/);
  assert.match(html, /<th scope="row" data-label="Naam" data-column="name">Emre<\/th>/);
  assert.match(html, /<td data-label="Klas" data-column="class">5-6<\/td>/);
  assert.match(html, /<td data-column="actions">…<\/td>/);
});

test("the error page is readable in Dutch and Turkish and never shows the technical message (LMS-188)", () => {
  const error = Object.assign(new Error("connect ECONNREFUSED 10.0.0.1"), { digest: "1234567890" });
  const nl = render(h(ErrorState, { language: "nl", error, retry() {} }));
  assert.match(nl, /Er ging iets mis/);
  assert.match(nl, /Opnieuw proberen/);
  assert.match(nl, /<code>1234567890<\/code>/);
  assert.doesNotMatch(nl, /ECONNREFUSED/);
  const tr = render(h(ErrorState, { language: "tr", error: "text", retry() {} }));
  assert.match(tr, /Bir sorun oluştu/);
  assert.doesNotMatch(tr, /Hata kodu/);
});
