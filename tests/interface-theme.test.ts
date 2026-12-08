import assert from "node:assert/strict";
import test from "node:test";
import { interfaceThemeMode, interfaceThemeName, interfaceThemes, parseInterfaceTheme } from "../src/lib/interface-theme.ts";

test("unknown or missing theme cookies fall back to the light theme", () => {
  assert.equal(parseInterfaceTheme(undefined), "light");
  assert.equal(parseInterfaceTheme(""), "light");
  assert.equal(parseInterfaceTheme("dark"), "light");
  assert.equal(parseInterfaceTheme("LACIVERT"), "light");
});

test("every known theme is read back unchanged", () => {
  for (const theme of interfaceThemes) assert.equal(parseInterfaceTheme(theme), theme);
});

test("only the light theme uses light mode", () => {
  assert.deepEqual(interfaceThemes.map(interfaceThemeMode), ["light", "dark", "dark", "dark"]);
});

test("theme names are available in Dutch and Turkish", () => {
  assert.equal(interfaceThemeName("light", "nl"), "Licht");
  assert.equal(interfaceThemeName("light", "tr"), "Açık");
  assert.equal(interfaceThemeName("lacivert", "tr"), "Lacivert & Turkuaz");
});
