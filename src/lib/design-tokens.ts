/**
 * Kademe 2.0 (LMS-168, #207): designtokens, de enige bron voor kleur, ruimte, vorm en beloningskleuren.
 * Richting A "Tegel + Podium" (gekozen 20-12-2026): licht = effen, donker = dekkend (geen glaskaarten).
 * Drie lagen: primitieven (schaal) -> semantisch (betekenis per thema en modus) -> component (in CSS).
 * `pnpm tokens:generate` schrijft src/app/tokens.generated.css; tests/design-tokens.test.ts bewaakt WCAG 2.2 AA.
 */
import type { InterfaceMode, InterfaceTheme } from "./interface-theme.ts";

/** Ruimteschaal in px: elke marge, padding en tussenruimte komt hieruit. */
export const spaceScale = [0, 4, 8, 12, 16, 24, 32, 48, 64] as const;

/** Afronding in px. */
export const radiusScale = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

/** Lettergroottes in px (Inter), met regelhoogte. */
export const typeScale = {
  xs: [12, 16], sm: [14, 20], md: [16, 24], lg: [18, 28], xl: [22, 30], "2xl": [28, 36], "3xl": [36, 44],
} as const satisfies Record<string, readonly [number, number]>;

/** Afspraken uit de afwerkingsaudit (bord 6 "Ruimte"). */
export const layoutRules = {
  /** Minimale aanraakgrootte; beheer op desktop mag 40. */
  tapTarget: 44,
  tapTargetAdminDesktop: 40,
  /** Tussen twee knoppen, en tussen knop en inhoud. */
  buttonGap: 12,
  buttonToContent: 16,
  /** Binnenruimte van een kaart op telefoon en desktop. */
  cardPadding: { phone: 20, desktop: 24 },
  /** Tussen secties op telefoon en desktop. */
  sectionGap: { phone: 32, desktop: 48 },
  /** Minimale afstand tot de schermrand op telefoon. */
  screenEdge: 16,
  /** Hoogstens zoveel kaarten in elkaar. */
  maxNestedCards: 2,
} as const;

/**
 * Cursusbeeld (keuze 7 van de designtafel): elke cursus krijgt vast een kleur en een geometrisch motief,
 * afgeleid van de cursus-id. Puur decoratief (aria-hidden); er staat nooit tekst op, dus geen contrasteis.
 */
export const courseCoverPalettes = [
  { name: "terracotta", background: "#C8553D", tint: "#FBE7D9", accent: "#F2C75A" },
  { name: "blauw", background: "#2F6FB5", tint: "#DCEBFA", accent: "#F2C75A" },
  { name: "groen", background: "#2E7D5B", tint: "#E3F2EA", accent: "#F2C75A" },
  { name: "bruin", background: "#7A4E2D", tint: "#F3E3CF", accent: "#F2C75A" },
  { name: "paars", background: "#6D4BA8", tint: "#EAE1F8", accent: "#F2C75A" },
  { name: "petrol", background: "#1F7A80", tint: "#D8F0F1", accent: "#F2C75A" },
  { name: "oker", background: "#A8710F", tint: "#FBEFD2", accent: "#FFFFFF" },
  { name: "granaat", background: "#A8344F", tint: "#F8DDE4", accent: "#F2C75A" },
] as const;

export const courseCoverMotifs = ["treden", "tegels", "golven", "cirkels", "ruiten", "stippen"] as const;

/** Beloningskleuren (Podium): trofee = zeshoek, level = cirkel, klasbadge = schild. */
export const medalColors = {
  bronze: "#B9743A", silver: "#A8B3BF", gold: "#E8B83A", platinum: "#6FD3E0",
} as const;

/** v1.4.9: omtrek en icoon op een medaille, in elk thema dezelfde donkere kleur (minstens 3:1 op elke medaille). */
export const medalInk = "#12241B";

export const semanticColorNames = [
  "canvas", "surface", "surface2", "ink", "muted", "border", "control", "primary", "onPrimary",
  "accent", "onAccent", "accentText", "success", "warn", "danger", "focus", "track", "fill",
  "inverse", "onInverse", "inverseMuted",
] as const;

export type SemanticColorName = (typeof semanticColorNames)[number];
export type ThemeKey = `${InterfaceTheme}-${InterfaceMode}`;

/** Betekeniskleuren per thema en modus. */
export const semanticColors: Record<ThemeKey, Record<SemanticColorName, string>> = {
  "gece-light": { canvas: "#F6F5EF", surface: "#FFFFFF", surface2: "#EEF2EC", ink: "#12241B", muted: "#4B5B51", border: "#D5DDD6", control: "#7A8A80", primary: "#1F5C3D", onPrimary: "#FFFFFF", accent: "#E8B83A", onAccent: "#2E2200", accentText: "#7A5600", success: "#1D7044", warn: "#8F5400", danger: "#B42318", focus: "#1F5C3D", track: "#D5DDD6", fill: "#1F5C3D", inverse: "#13291D", onInverse: "#FFFFFF", inverseMuted: "#B5CBBD" },
  "gece-dark": { canvas: "#0A1410", surface: "#13211A", surface2: "#1A2C23", ink: "#EEF5F0", muted: "#A9BAB0", border: "#2A3D33", control: "#6F8A7B", primary: "#4FD08A", onPrimary: "#06210F", accent: "#F2C75A", onAccent: "#2A1E00", accentText: "#F2C75A", success: "#5FD68F", warn: "#F5B451", danger: "#FF8A7A", focus: "#F2C75A", track: "#2A3D33", fill: "#4FD08A", inverse: "#1A2C23", onInverse: "#EEF5F0", inverseMuted: "#A9BAB0" },
  "lacivert-light": { canvas: "#F3F6FC", surface: "#FFFFFF", surface2: "#E8EEFA", ink: "#0F1B33", muted: "#475569", border: "#D5DEEE", control: "#7083A3", primary: "#1E40AF", onPrimary: "#FFFFFF", accent: "#2DD4BF", onAccent: "#062A27", accentText: "#0B6B6B", success: "#15703F", warn: "#8F5400", danger: "#B42318", focus: "#1E40AF", track: "#D5DEEE", fill: "#1E40AF", inverse: "#0F1E44", onInverse: "#FFFFFF", inverseMuted: "#B4C2DE" },
  "lacivert-dark": { canvas: "#08101F", surface: "#101B30", surface2: "#17243D", ink: "#EAF0FB", muted: "#A3B2CC", border: "#263552", control: "#6A7FA6", primary: "#7AA2FF", onPrimary: "#061233", accent: "#2DD4BF", onAccent: "#042522", accentText: "#5EEAD4", success: "#5FD68F", warn: "#F5B451", danger: "#FF8A7A", focus: "#5EEAD4", track: "#263552", fill: "#7AA2FF", inverse: "#17243D", onInverse: "#EAF0FB", inverseMuted: "#A3B2CC" },
  "mor-light": { canvas: "#F8F5FC", surface: "#FFFFFF", surface2: "#F0EAF9", ink: "#1F1430", muted: "#5B4F6E", border: "#E2D9EF", control: "#8A7BA3", primary: "#6D28D9", onPrimary: "#FFFFFF", accent: "#B4233F", onAccent: "#FFFFFF", accentText: "#9F1D37", success: "#15703F", warn: "#8F5400", danger: "#B42318", focus: "#6D28D9", track: "#E2D9EF", fill: "#6D28D9", inverse: "#24123F", onInverse: "#FFFFFF", inverseMuted: "#C9B9E3" },
  "mor-dark": { canvas: "#120C1E", surface: "#1C1430", surface2: "#261C3E", ink: "#F3EEFB", muted: "#B9AACF", border: "#352A4F", control: "#8573A8", primary: "#B79BFF", onPrimary: "#1A0B3D", accent: "#FF7A8C", onAccent: "#3A0710", accentText: "#FF9AA8", success: "#5FD68F", warn: "#F5B451", danger: "#FF8A7A", focus: "#FF9AA8", track: "#352A4F", fill: "#B79BFF", inverse: "#261C3E", onInverse: "#F3EEFB", inverseMuted: "#B9AACF" },
};

/** Paren die WCAG 2.2 AA moeten halen: tekst 4,5:1, randen, focus en voortgang 3:1. */
export const contrastPairs: ReadonlyArray<{ name: string; fg: SemanticColorName; bg: SemanticColorName; min: 4.5 | 3 }> = [
  { name: "Tekst op canvas", fg: "ink", bg: "canvas", min: 4.5 },
  { name: "Tekst op kaart", fg: "ink", bg: "surface", min: 4.5 },
  { name: "Tekst op tweede vlak", fg: "ink", bg: "surface2", min: 4.5 },
  { name: "Gedempte tekst op canvas", fg: "muted", bg: "canvas", min: 4.5 },
  { name: "Gedempte tekst op kaart", fg: "muted", bg: "surface", min: 4.5 },
  { name: "Gedempte tekst op tweede vlak", fg: "muted", bg: "surface2", min: 4.5 },
  { name: "Knoptekst op primair", fg: "onPrimary", bg: "primary", min: 4.5 },
  { name: "Primair als link op kaart", fg: "primary", bg: "surface", min: 4.5 },
  { name: "Primair als link op canvas", fg: "primary", bg: "canvas", min: 4.5 },
  { name: "Accenttekst op kaart", fg: "accentText", bg: "surface", min: 4.5 },
  { name: "Tekst op accentvlak", fg: "onAccent", bg: "accent", min: 4.5 },
  { name: "Veldrand op kaart", fg: "control", bg: "surface", min: 3 },
  { name: "Veldrand op canvas", fg: "control", bg: "canvas", min: 3 },
  { name: "Focusring op canvas", fg: "focus", bg: "canvas", min: 3 },
  { name: "Focusring op kaart", fg: "focus", bg: "surface", min: 3 },
  { name: "Voortgang: vulling op spoor", fg: "fill", bg: "track", min: 3 },
  { name: "Fout op kaart", fg: "danger", bg: "surface", min: 4.5 },
  { name: "Succes op kaart", fg: "success", bg: "surface", min: 4.5 },
  { name: "Waarschuwing op kaart", fg: "warn", bg: "surface", min: 4.5 },
  { name: "Tekst op donker paneel", fg: "onInverse", bg: "inverse", min: 4.5 },
  { name: "Gedempte tekst op donker paneel", fg: "inverseMuted", bg: "inverse", min: 4.5 },
  // v1.4.9 (gedeelde onderdelen): links, status en voortgang op het tweede vlak en op canvas.
  { name: "Primair als link op tweede vlak", fg: "primary", bg: "surface2", min: 4.5 },
  { name: "Accenttekst op canvas", fg: "accentText", bg: "canvas", min: 4.5 },
  { name: "Accenttekst op tweede vlak", fg: "accentText", bg: "surface2", min: 4.5 },
  { name: "Succes op tweede vlak", fg: "success", bg: "surface2", min: 4.5 },
  { name: "Waarschuwing op tweede vlak", fg: "warn", bg: "surface2", min: 4.5 },
  { name: "Fout op tweede vlak", fg: "danger", bg: "surface2", min: 4.5 },
  { name: "Voortgang: vulling op kaart", fg: "fill", bg: "surface", min: 3 },
  { name: "Voortgang: rand van het spoor op kaart", fg: "control", bg: "surface", min: 3 },
];

function channel(value: number) {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Relatieve luminantie volgens WCAG 2.2. */
export function relativeLuminance(hex: string) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Expected #rrggbb, got ${hex}`);
  const n = (i: number) => parseInt(match[1].slice(i, i + 2), 16);
  return 0.2126 * channel(n(0)) + 0.7152 * channel(n(2)) + 0.0722 * channel(n(4));
}

/** Contrastverhouding tussen twee effen kleuren (1 tot 21). */
export function contrastRatio(a: string, b: string) {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const cssName = (name: string) => name.replace(/[A-Z0-9]+/g, (part) => `-${part.toLowerCase()}`);

/** De inhoud van src/app/tokens.generated.css. */
export function renderTokenCss() {
  const lines = [
    "/* Gemaakt door `pnpm tokens:generate` uit src/lib/design-tokens.ts. Niet met de hand wijzigen. */",
    "",
    ":root {",
    ...spaceScale.map((value, index) => `  --k-space-${index}: ${value}px;`),
    ...Object.entries(radiusScale).map(([name, value]) => `  --k-radius-${name}: ${value}px;`),
    ...Object.entries(typeScale).flatMap(([name, [size, line]]) => [`  --k-text-${name}: ${size}px;`, `  --k-leading-${name}: ${line}px;`]),
    `  --k-tap-target: ${layoutRules.tapTarget}px;`,
    `  --k-tap-target-admin: ${layoutRules.tapTargetAdminDesktop}px;`,
    `  --k-button-gap: ${layoutRules.buttonGap}px;`,
    `  --k-button-to-content: ${layoutRules.buttonToContent}px;`,
    `  --k-card-padding: ${layoutRules.cardPadding.phone}px;`,
    `  --k-section-gap: ${layoutRules.sectionGap.phone}px;`,
    `  --k-screen-edge: ${layoutRules.screenEdge}px;`,
    ...Object.entries(medalColors).map(([name, value]) => `  --k-medal-${name}: ${value};`),
    `  --k-medal-ink: ${medalInk};`,
    "}",
    "",
    "@media (min-width: 900px) {",
    "  :root {",
    `    --k-card-padding: ${layoutRules.cardPadding.desktop}px;`,
    `    --k-section-gap: ${layoutRules.sectionGap.desktop}px;`,
    "  }",
    "}",
  ];
  for (const [key, colors] of Object.entries(semanticColors)) {
    const [theme, mode] = key.split("-");
    const selector = theme === "gece" && mode === "light"
      ? `:root, html[data-theme="gece"][data-theme-mode="light"]`
      : `html[data-theme="${theme}"][data-theme-mode="${mode}"]`;
    lines.push("", `${selector} {`);
    for (const name of semanticColorNames) lines.push(`  --k-color${cssName(name.charAt(0).toUpperCase() + name.slice(1))}: ${colors[name]};`);
    lines.push("}");
  }
  return `${lines.join("\n")}\n`;
}
