#!/usr/bin/env node
// LMS-138: maakt src/app/themes.generated.css uit de vaste kleuren in de stylesheets van de app.
// Elke regel met een hard-gecodeerde kleur krijgt een tegenhanger voor de donkere modus en, waar de
// kleur groen is (de standaard huisstijl), een tegenhanger voor de lichte versies van Lacivert en Mor.
// Uitvoeren: node scripts/generate-theme-css.mjs          (schrijft het bestand)
//            node scripts/generate-theme-css.mjs --check  (faalt als het bestand verouderd is)
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const output = join(root, "src/app/themes.generated.css");
const skip = new Set(["src/app/themes.css", "src/app/themes.generated.css", "src/app/tokens.generated.css"]);

export function sourceFiles(directory = join(root, "src")) {
  const files = [];
  for (const name of readdirSync(directory).sort()) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) files.push(...sourceFiles(path));
    else if (name.endsWith(".css") && !skip.has(relative(root, path))) files.push(path);
  }
  return files;
}

// ---------- kleuren ----------
const colorPattern = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\bwhite\b|\bblack\b/g;

function parseColor(text) {
  if (text === "white") return { r: 255, g: 255, b: 255, a: 1 };
  if (text === "black") return { r: 0, g: 0, b: 0, a: 1 };
  if (text.startsWith("#")) {
    let hex = text.slice(1);
    if (hex.length <= 4) hex = [...hex].map((c) => c + c).join("");
    const n = (i) => parseInt(hex.slice(i, i + 2), 16);
    return { r: n(0), g: n(2), b: n(4), a: hex.length === 8 ? n(6) / 255 : 1 };
  }
  const parts = text.replace(/rgba?\(|\)/g, "").split(/[\s,/]+/).filter(Boolean);
  const alpha = parts[3] === undefined ? 1 : parts[3].endsWith("%") ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
  return { r: +parts[0], g: +parts[1], b: +parts[2], a: alpha };
}

function hsl({ r, g, b }) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: h * 60, s, l };
}

const round = (value) => Math.round(value * 100) / 100;
const pct = (value) => `${Math.round(value * 100)}%`;
const white = (alpha) => `rgb(255 255 255 / ${pct(alpha)})`;
const hslText = (h, s, l, a = 1) => `hsl(${Math.round(h)} ${pct(s)} ${pct(l)}${a < 1 ? ` / ${pct(a)}` : ""})`;

function isGreen(color) {
  const { h, s } = hsl(color);
  return h >= 80 && h <= 175 && s > 0.15;
}

function role(property) {
  if (/shadow/.test(property)) return "shadow";
  if (/^background/.test(property)) return "background";
  if (/^(border|outline)/.test(property)) return "border";
  if (/^(color|fill|stroke|accent-color|caret-color|text-decoration)/.test(property)) return "text";
  if (property.startsWith("--")) return "variable";
  return null;
}

/** Donkere tegenhanger van één kleur, of null als de kleur kan blijven. */
function darkColor(text, kind) {
  const color = parseColor(text);
  const { h, s, l } = hsl(color);
  const green = isGreen(color);
  if (color.a === 0) return null;
  if (kind === "shadow") return `rgb(0 0 0 / ${pct(Math.min(0.5, Math.max(0.2, color.a * 3)))})`;
  if (kind === "background") {
    // Doorschijnende donkere kleur: een waas achter een dialoog (scrim) of een lichte tint, nooit de volle themakleur.
    if (l <= 0.45 && color.a < 1) {
      if (color.a >= 0.3) return `rgb(0 0 0 / ${pct(Math.max(0.6, color.a))})`;
      return green ? `rgb(var(--theme-accent-rgb) / ${pct(Math.max(0.08, color.a * 1.5))})` : null;
    }
    if (l <= 0.45) return green ? "var(--theme-solid)" : null;
    if (l < 0.8) return white(0.14 * color.a);
    if (green) return color.a < 1 ? `rgb(var(--theme-accent-rgb) / ${pct(Math.max(0.06, color.a * 0.2))})` : "var(--theme-tint)";
    if (s > 0.3 && l < 0.97) return hslText(h, Math.min(s, 0.8), 0.6, 0.16 * color.a);
    return white(round(Math.min(0.12, Math.max(0.03, 0.03 + (1 - l) * 0.6)) * color.a));
  }
  if (kind === "border") {
    if (green && l < 0.6) return "var(--theme-accent)";
    if (l >= 0.6) return s > 0.3 && !green ? hslText(h, Math.min(s, 0.8), 0.65, 0.4) : white(0.14);
    return white(0.35);
  }
  if (kind === "text") {
    if (l >= 0.85) return null;
    if (green) return "var(--theme-accent)";
    if (s < 0.25) return l < 0.3 ? "var(--theme-ink)" : "var(--theme-muted)";
    return hslText(h, Math.min(s, 0.85), 0.8);
  }
  return null;
}

/** Tegenhanger voor de lichte versies van Lacivert en Mor: alleen groene kleuren veranderen. */
function lightPaletteColor(text, kind) {
  const color = parseColor(text);
  if (color.a === 0 || kind === "shadow") return null;
  const { h, s, l } = hsl(color);
  // Groengetinte grijzen (tekst, randen) volgen de grijzen van het palet, anders blijven ze groen.
  if (!isGreen(color)) {
    if (!(h >= 80 && h <= 175 && s > 0.04) || color.a < 1) return null;
    if (kind === "text") return l < 0.3 ? "var(--ink)" : l < 0.75 ? "var(--muted)" : null;
    if (kind === "border") return l < 0.75 ? "var(--muted)" : "var(--control-border)";
    return null;
  }
  if (kind === "background" && l <= 0.45 && color.a < 1) {
    return color.a >= 0.3 ? `rgb(15 23 42 / ${pct(color.a)})` : `color-mix(in srgb, var(--green) ${pct(color.a)}, transparent)`;
  }
  if (kind === "background") return l <= 0.45 ? "var(--green)" : l < 0.8 ? "var(--theme-light-border)" : "var(--theme-light-tint)";
  if (kind === "border") return l < 0.6 ? "var(--green-dark)" : "var(--theme-light-border)";
  if (kind === "text") return l >= 0.85 ? null : "var(--green-dark)";
  return null;
}

function mapValue(value, kind, mapper) {
  let changed = false;
  const next = value.replace(colorPattern, (match) => {
    const mapped = mapper(match, kind);
    if (mapped === null) return match;
    changed = true;
    return mapped;
  });
  return changed ? next : null;
}

// ---------- CSS lezen ----------
function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** Geeft regels terug met selector, declaraties en de omringende @-regels. */
export function parseRules(css) {
  const rules = [];
  const stack = [];
  let buffer = "";
  for (const char of stripComments(css)) {
    if (char === "{") {
      stack.push(buffer.trim());
      buffer = "";
    } else if (char === "}") {
      const head = stack.pop();
      if (head !== undefined && !head.startsWith("@") && buffer.trim()) {
        const atRules = stack.filter((entry) => entry.startsWith("@"));
        if (!atRules.some((entry) => entry.startsWith("@keyframes"))) rules.push({ selector: head, body: buffer.trim(), atRules });
      }
      buffer = "";
    } else buffer += char;
  }
  return rules;
}

function declarations(body) {
  return body.split(";").map((part) => part.trim()).filter(Boolean).map((part) => {
    const index = part.indexOf(":");
    return [part.slice(0, index).trim(), part.slice(index + 1).trim()];
  });
}

function splitSelectors(selector) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (const char of selector) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function scope(selector, prefix) {
  return splitSelectors(selector).map((part) => {
    if (/^(html|:root)\b/.test(part)) return part.replace(/^(html|:root)/, prefix);
    return `${prefix} ${part}`;
  }).join(",\n");
}

function emit(rules, prefix, mapper) {
  const out = [];
  for (const rule of rules) {
    const mapped = [];
    for (const [property, value] of declarations(rule.body)) {
      const kind = role(property);
      if (!kind || kind === "variable") continue;
      const next = mapValue(value, kind, mapper);
      if (next !== null) mapped.push(`  ${property}: ${next};`);
    }
    if (mapped.length === 0) continue;
    let block = `${scope(rule.selector, prefix)} {\n${mapped.join("\n")}\n}`;
    for (const at of [...rule.atRules].reverse()) block = `${at} {\n${block.replace(/^/gm, "  ")}\n}`;
    out.push(block);
  }
  return out;
}

export function generate() {
  const sections = [
    "/* Gegenereerd door scripts/generate-theme-css.mjs (LMS-138). Niet met de hand aanpassen:\n   pas de bron-CSS aan en voer `pnpm themes:generate` uit. */",
  ];
  for (const file of sourceFiles()) {
    const rules = parseRules(readFileSync(file, "utf8"));
    const dark = emit(rules, 'html[data-theme-mode="dark"]', darkColor);
    const light = emit(rules, 'html[data-theme-mode="light"]:not([data-theme="gece"])', lightPaletteColor);
    if (dark.length + light.length === 0) continue;
    sections.push(`/* ${relative(root, file)} */`, ...dark, ...light);
  }
  return `${sections.join("\n\n")}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const css = generate();
  if (process.argv.includes("--check")) {
    const current = readFileSync(output, "utf8");
    if (current !== css) {
      console.error("src/app/themes.generated.css is verouderd. Voer `pnpm themes:generate` uit.");
      process.exit(1);
    }
    console.log("themes.generated.css is up-to-date.");
  } else {
    writeFileSync(output, css);
    console.log(`Geschreven: ${relative(root, output)}`);
  }
}
