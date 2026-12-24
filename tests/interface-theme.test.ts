import assert from "node:assert/strict";
import test from "node:test";
import { parseInterfaceLanguage } from "../src/lib/interface-language.ts";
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

test("the interface is Turkish until someone chooses Dutch", () => {
  for (const value of [undefined, "", "NL", "en", "tr"]) assert.equal(parseInterfaceLanguage(value), "tr");
  assert.equal(parseInterfaceLanguage("nl"), "nl");
});
