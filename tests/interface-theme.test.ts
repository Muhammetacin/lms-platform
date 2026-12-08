import assert from "node:assert/strict";
import test from "node:test";
import { interfaceModes, interfaceThemeName, interfaceThemes, parseInterfaceAppearance } from "../src/lib/interface-theme.ts";

test("without cookies learners get Gece & Altın in light mode", () => {
  assert.deepEqual(parseInterfaceAppearance(undefined, undefined), { theme: "gece", mode: "light" });
  assert.deepEqual(parseInterfaceAppearance("", ""), { theme: "gece", mode: "light" });
  assert.deepEqual(parseInterfaceAppearance("LACIVERT", "dim"), { theme: "gece", mode: "light" });
});

test("every theme and mode combination is read back unchanged", () => {
  for (const theme of interfaceThemes) {
    for (const mode of interfaceModes) assert.deepEqual(parseInterfaceAppearance(theme, mode), { theme, mode });
  }
});

test("choices saved before light variants existed keep their look", () => {
  assert.deepEqual(parseInterfaceAppearance("light", undefined), { theme: "gece", mode: "light" });
  for (const theme of interfaceThemes) assert.deepEqual(parseInterfaceAppearance(theme, undefined), { theme, mode: "dark" });
});

test("theme names are available in Dutch and Turkish", () => {
  assert.equal(interfaceThemeName("gece", "nl"), "Gece & Altın");
  assert.equal(interfaceThemeName("lacivert", "tr"), "Lacivert & Turkuaz");
});

test("the theme generator maps fixed light colours to dark and palette colours", async () => {
  const { generate, parseRules } = await import("../scripts/generate-theme-css.mjs");
  const rules = parseRules("@media (max-width: 600px) { .card { background: #fff; color: #17231e; } } @keyframes pulse { from { color: #000; } }");
  assert.equal(rules.length, 1);
  assert.deepEqual(rules[0].atRules, ["@media (max-width: 600px)"]);
  const css: string = generate();
  assert.match(css, /html\[data-theme-mode="dark"\] \.learner-header \{\n {2}border-bottom: 1px solid rgb\(255 255 255 \/ 14%\);/);
  assert.match(css, /html\[data-theme-mode="light"\]:not\(\[data-theme="gece"\]\) \.secondary-action:hover:not\(:disabled\) \{\n {2}background: var\(--theme-light-tint\);/);
});
