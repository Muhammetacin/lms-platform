import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CourseCover, courseCoverFor, themeCoverPalette } from "../src/components/course-cover.ts";
import { courseCoverMotifs, courseCoverPalettes } from "../src/lib/design-tokens.ts";

test("a course always gets the same colour and motif from its id (v1.4.7)", () => {
  const id = "4c1f7a52-2d0e-4b8e-9a51-0f3e1c2b7d10";
  assert.deepEqual(courseCoverFor(id), courseCoverFor(id));
  const seen = new Set<string>();
  for (let index = 0; index < 400; index += 1) {
    const { palette, motif } = courseCoverFor(`course-${index}`);
    seen.add(`${palette.name}/${motif}`);
  }
  // Veel verschillende combinaties: alle kleuren en alle motieven komen voor.
  assert.ok(seen.size > 30, `${seen.size} combinaties`);
  for (const palette of courseCoverPalettes) assert.ok([...seen].some((key) => key.startsWith(`${palette.name}/`)));
  for (const motif of courseCoverMotifs) assert.ok([...seen].some((key) => key.endsWith(`/${motif}`)));
});

test("the course cover is decorative and has no text (v1.4.7)", () => {
  const html = renderToStaticMarkup(createElement(CourseCover, { courseId: "abc" }));
  assert.match(html, /^<svg class="course-cover"[^>]*aria-hidden="true"[^>]*focusable="false"/);
  assert.doesNotMatch(html, /<text/);
  const { palette, motif } = courseCoverFor("abc");
  assert.match(html, new RegExp(`data-motif="${motif}"`));
  assert.match(html, new RegExp(`fill="${palette.background}"`));
});

test("with an order, courses after each other get different colours and never the theme colour (v1.4.10)", () => {
  for (const theme of ["gece", "lacivert", "mor"] as const) {
    const avoid = themeCoverPalette[theme];
    const colours = Array.from({ length: 7 }, (_, order) => courseCoverFor(`course-${order}`, { order, theme }).palette.name);
    assert.equal(new Set(colours).size, 7, theme);
    assert.ok(!colours.includes(avoid), `${theme} ontwijkt ${avoid}`);
    // De achtste cursus begint de rij opnieuw.
    assert.equal(courseCoverFor("course-7", { order: 7, theme }).palette.name, colours[0]);
  }
  // Het motief blijft uit de id komen.
  assert.equal(courseCoverFor("abc", { order: 3, theme: "gece" }).motif, courseCoverFor("abc").motif);
  const html = renderToStaticMarkup(createElement(CourseCover, { courseId: "abc", order: 0, theme: "mor" }));
  assert.match(html, /data-palette="terracotta"/);
});
