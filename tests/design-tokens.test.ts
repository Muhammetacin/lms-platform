import assert from "node:assert/strict";
import test from "node:test";
import { interfaceModes, interfaceThemes } from "../src/lib/interface-theme.ts";
import {
  contrastPairs, contrastRatio, layoutRules, medalColors, medalInk, radiusScale, semanticColorNames, semanticColors, spaceScale,
} from "../src/lib/design-tokens.ts";

test("every theme and mode has a complete set of colours", () => {
  for (const theme of interfaceThemes) {
    for (const mode of interfaceModes) {
      const colors = semanticColors[`${theme}-${mode}`];
      assert.ok(colors, `${theme}-${mode} exists`);
      for (const name of semanticColorNames) assert.match(colors[name], /^#[0-9A-F]{6}$/i, `${theme}-${mode}.${name}`);
    }
  }
});

test("every colour pair meets WCAG 2.2 AA in every theme", () => {
  const failures: string[] = [];
  for (const [key, colors] of Object.entries(semanticColors)) {
    for (const pair of contrastPairs) {
      const ratio = contrastRatio(colors[pair.fg], colors[pair.bg]);
      if (ratio < pair.min) failures.push(`${key}: ${pair.name} ${ratio.toFixed(2)} < ${pair.min}`);
    }
  }
  assert.deepEqual(failures, []);
});

test("contrast ratio matches the WCAG reference values", () => {
  assert.equal(contrastRatio("#000000", "#FFFFFF"), 21);
  assert.equal(contrastRatio("#FFFFFF", "#FFFFFF"), 1);
  assert.equal(contrastRatio("#767676", "#FFFFFF").toFixed(2), "4.54");
});

test("light themes stay flat and dark themes stay opaque", () => {
  for (const colors of Object.values(semanticColors)) {
    for (const name of semanticColorNames) assert.doesNotMatch(colors[name], /gradient|rgba|\//, name);
  }
});

test("spacing, radius and layout rules follow the agreed scale", () => {
  assert.deepEqual([...spaceScale], [0, 4, 8, 12, 16, 24, 32, 48, 64]);
  for (const value of Object.values(radiusScale)) assert.ok(value % 4 === 0 || value === 999);
  const allowed = new Set<number>(spaceScale);
  for (const value of [layoutRules.buttonGap, layoutRules.buttonToContent, layoutRules.cardPadding.desktop,
    layoutRules.sectionGap.phone, layoutRules.sectionGap.desktop, layoutRules.screenEdge]) {
    assert.ok(allowed.has(value), `${value} is on the spacing scale`);
  }
  assert.ok(layoutRules.tapTarget >= 44);
  assert.ok(layoutRules.tapTargetAdminDesktop >= 40);
});

test("medal colours are distinct and readable as a shape on light and dark canvases", () => {
  assert.equal(new Set(Object.values(medalColors)).size, 4);
  for (const color of Object.values(medalColors)) {
    // Een medaille is een grafisch element: 3:1 tegen het canvas van minstens één modus, met rand voor de andere.
    const light = contrastRatio(color, semanticColors["gece-light"].canvas);
    const dark = contrastRatio(color, semanticColors["gece-dark"].canvas);
    assert.ok(Math.max(light, dark) >= 3, color);
  }
});

test("the medal outline and icon stay readable on every medal and every canvas (v1.4.9)", () => {
  // Omtrek en icoon zijn grafisch (3:1); de graad staat er altijd als woord naast.
  for (const color of Object.values(medalColors)) assert.ok(contrastRatio(medalInk, color) >= 3, `${medalInk} op ${color}`);
  for (const colors of Object.values(semanticColors)) {
    // De donkere omtrek scheidt de medaille van een licht canvas; op donker doet de medaillekleur dat zelf.
    const outline = contrastRatio(medalInk, colors.canvas);
    const fills = Object.values(medalColors).map((color) => contrastRatio(color, colors.canvas));
    assert.ok(outline >= 3 || Math.min(...fills) >= 3, colors.canvas);
  }
});
