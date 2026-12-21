import { createElement as h, type ReactNode } from "react";
import { courseCoverMotifs, courseCoverPalettes } from "../lib/design-tokens.ts";
import type { InterfaceTheme } from "../lib/interface-theme.ts";

type Palette = (typeof courseCoverPalettes)[number];
export type CourseCoverMotif = (typeof courseCoverMotifs)[number];

/** FNV-1a: dezelfde cursus-id geeft altijd hetzelfde beeld, op elke server. */
function hash(value: string) {
  let result = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 0x01000193) >>> 0;
  }
  return result;
}

/** v1.4.10: het palet dat op de hoofdkleur van een thema lijkt; een cursusbeeld krijgt die kleur nooit. */
export const themeCoverPalette: Record<InterfaceTheme, Palette["name"]> = { gece: "groen", lacivert: "blauw", mor: "paars" };

/**
 * v1.4.7 (Kademe 2.0, keuze 7): kleur en motief van een cursus. Het motief komt vast uit de cursus-id.
 * v1.4.10 (designtafel): met `order` (volgorde van aanmaken binnen de school) krijgen opeenvolgende cursussen
 * verschillende kleuren, zonder de kleur van het thema; zonder `order` komt ook de kleur uit de id.
 */
export function courseCoverFor(courseId: string, options: { order?: number; theme?: InterfaceTheme } = {}): { palette: Palette; motif: CourseCoverMotif } {
  const value = hash(courseId);
  const motif = courseCoverMotifs[Math.floor(value / courseCoverPalettes.length) % courseCoverMotifs.length];
  if (options.order === undefined || options.order < 0) {
    return { palette: courseCoverPalettes[value % courseCoverPalettes.length], motif };
  }
  const avoid = options.theme ? themeCoverPalette[options.theme] : null;
  const palettes = courseCoverPalettes.filter(({ name }) => name !== avoid);
  return { palette: palettes[options.order % palettes.length]!, motif };
}

function motifShapes(motif: CourseCoverMotif, { tint, accent }: Palette): ReactNode[] {
  switch (motif) {
    case "treden":
      return [
        h("rect", { key: "a", x: 36, y: 74, width: 56, height: 30, rx: 8, fill: tint, opacity: 0.55 }),
        h("rect", { key: "b", x: 100, y: 52, width: 56, height: 52, rx: 8, fill: tint, opacity: 0.75 }),
        h("rect", { key: "c", x: 164, y: 30, width: 56, height: 74, rx: 8, fill: tint }),
        h("path", { key: "d", d: "M262 22l5.4 11 12.1 1.8-8.7 8.5 2 12-10.8-5.7-10.8 5.7 2-12-8.7-8.5 12.1-1.8z", fill: accent }),
      ];
    case "tegels":
      return [
        h("rect", { key: "a", x: 24, y: 24, width: 56, height: 56, rx: 12, fill: accent }),
        h("rect", { key: "b", x: 96, y: 44, width: 56, height: 56, rx: 12, fill: tint }),
        h("rect", { key: "c", x: 168, y: 16, width: 56, height: 56, rx: 12, fill: tint, opacity: 0.6 }),
        h("rect", { key: "d", x: 240, y: 50, width: 56, height: 56, rx: 12, fill: accent, opacity: 0.85 }),
      ];
    case "golven":
      return [
        h("path", { key: "a", d: "M-10 52c40-24 80 24 120 0s80-24 120 0 80 24 120 0", fill: "none", stroke: tint, strokeWidth: 10, strokeLinecap: "round" }),
        h("path", { key: "b", d: "M-10 80c40-24 80 24 120 0s80-24 120 0 80 24 120 0", fill: "none", stroke: tint, strokeWidth: 10, strokeLinecap: "round", opacity: 0.6 }),
        h("circle", { key: "c", cx: 270, cy: 28, r: 14, fill: accent }),
      ];
    case "cirkels":
      return [
        h("circle", { key: "a", cx: 70, cy: 60, r: 40, fill: tint, opacity: 0.35 }),
        h("circle", { key: "b", cx: 70, cy: 60, r: 24, fill: tint, opacity: 0.7 }),
        h("circle", { key: "c", cx: 170, cy: 46, r: 22, fill: accent }),
        h("circle", { key: "d", cx: 252, cy: 74, r: 34, fill: "none", stroke: tint, strokeWidth: 8 }),
      ];
    case "ruiten":
      return [
        h("path", { key: "a", d: "M60 20l36 40-36 40-36-40z", fill: tint }),
        h("path", { key: "b", d: "M150 36l26 28-26 28-26-28z", fill: accent }),
        h("path", { key: "c", d: "M232 16l40 44-40 44-40-44z", fill: tint, opacity: 0.6 }),
      ];
    case "stippen":
      return Array.from({ length: 21 }, (_, index) => {
        const column = index % 7;
        const row = Math.floor(index / 7);
        const highlighted = index === 9 || index === 17;
        return h("circle", {
          key: index, cx: 40 + column * 40, cy: 30 + row * 30, r: highlighted ? 11 : 7,
          fill: highlighted ? accent : tint, opacity: highlighted ? 1 : 0.7,
        });
      });
  }
}

/** Decoratief cursusbeeld in Tegel-stijl: effen kleur met één geometrisch motief. */
export function CourseCover({ courseId, order, theme, className }: { courseId: string; order?: number; theme?: InterfaceTheme; className?: string }) {
  const { palette, motif } = courseCoverFor(courseId, { order, theme });
  return h("svg", {
    className: className ? `course-cover ${className}` : "course-cover",
    viewBox: "0 0 320 120",
    preserveAspectRatio: "xMidYMid slice",
    "aria-hidden": true,
    focusable: false,
    "data-motif": motif,
    "data-palette": palette.name,
  }, h("rect", { width: 320, height: 120, fill: palette.background }), ...motifShapes(motif, palette));
}
