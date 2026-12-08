import { interfaceText, type InterfaceLanguage } from "./interface-language.ts";

export const interfaceThemes = ["light", "gece", "lacivert", "mor"] as const;

export type InterfaceTheme = (typeof interfaceThemes)[number];

export const interfaceThemeCookie = "lms-interface-theme";

export function parseInterfaceTheme(value: string | undefined): InterfaceTheme {
  return interfaceThemes.find((theme) => theme === value) ?? "light";
}

export function interfaceThemeMode(theme: InterfaceTheme): "light" | "dark" {
  return theme === "light" ? "light" : "dark";
}

export function interfaceThemeName(theme: InterfaceTheme, language: InterfaceLanguage) {
  const t = interfaceText(language);
  const names = {
    light: t("Licht", "Açık"),
    gece: t("Gece & Altın", "Gece & Altın"),
    lacivert: t("Lacivert & Turkuaz", "Lacivert & Turkuaz"),
    mor: t("Mor & Nar", "Mor & Nar"),
  };
  return names[theme];
}

/** Twee kleuren per thema voor het staaltje in de themakiezer. */
export const interfaceThemeSwatches: Record<InterfaceTheme, readonly [string, string]> = {
  light: ["#f4f6f2", "#317653"],
  gece: ["#22c55e", "#eab308"],
  lacivert: ["#2dd4bf", "#3b82f6"],
  mor: ["#a78bfa", "#fb7185"],
};
