import { interfaceText, type InterfaceLanguage } from "./interface-language.ts";

export const interfaceThemes = ["gece", "lacivert", "mor"] as const;
export const interfaceModes = ["light", "dark"] as const;

export type InterfaceTheme = (typeof interfaceThemes)[number];
export type InterfaceMode = (typeof interfaceModes)[number];
export type InterfaceAppearance = { theme: InterfaceTheme; mode: InterfaceMode };

export const interfaceThemeCookie = "lms-interface-theme";
export const interfaceModeCookie = "lms-interface-mode";

/**
 * Leest kleur en modus uit de cookies. Voor LMS-137 bewaarde de themacookie ook de modus:
 * "light" was het lichte groene thema, gece/lacivert/mor waren donker. Die keuzes blijven gelden
 * zolang er nog geen moduscookie is.
 */
export function parseInterfaceAppearance(themeValue: string | undefined, modeValue: string | undefined): InterfaceAppearance {
  const theme = interfaceThemes.find((value) => value === themeValue) ?? "gece";
  const legacyMode: InterfaceMode = theme === themeValue ? "dark" : "light";
  const mode = interfaceModes.find((value) => value === modeValue) ?? legacyMode;
  return { theme, mode };
}

export function interfaceThemeName(theme: InterfaceTheme, language: InterfaceLanguage) {
  const t = interfaceText(language);
  const names = {
    gece: t("Gece & Altın", "Gece & Altın"),
    lacivert: t("Lacivert & Turkuaz", "Lacivert & Turkuaz"),
    mor: t("Mor & Nar", "Mor & Nar"),
  };
  return names[theme];
}

/** Twee kleuren per thema voor het bolletje in de kleurkiezer. */
export const interfaceThemeSwatches: Record<InterfaceTheme, readonly [string, string]> = {
  gece: ["#22c55e", "#eab308"],
  lacivert: ["#2dd4bf", "#3b82f6"],
  mor: ["#a78bfa", "#fb7185"],
};
