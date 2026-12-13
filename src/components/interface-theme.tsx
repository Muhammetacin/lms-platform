"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { interfaceText } from "@/lib/interface-language";
import {
  interfaceModeCookie,
  interfaceThemeCookie,
  interfaceThemeName,
  interfaceThemes,
  interfaceThemeSwatches,
  type InterfaceAppearance,
  type InterfaceTheme,
} from "@/lib/interface-theme";
import { useInterfaceAppearance, useInterfaceLanguage } from "./interface-language-context";

function useAppearanceChange() {
  const { theme, mode } = useInterfaceAppearance();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function apply(next: InterfaceAppearance) {
    if ((next.theme === theme && next.mode === mode) || pending) return;
    storeAppearance(next);
    startTransition(() => router.refresh());
  }
  return { theme, mode, pending, apply };
}

/** Kleurbolletjes voor het gebruikersmenu (naam in aria-label en tooltip). */
export function ThemeOptions() {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const { theme, mode, pending, apply } = useAppearanceChange();
  return (
    <div className="user-menu-options user-menu-themes" role="group" aria-label={t("Thema's", "Temalar")}>
      {interfaceThemes.map((value) => (
        <button type="button" key={value} aria-pressed={theme === value} aria-busy={pending}
          aria-label={interfaceThemeName(value, language)} title={interfaceThemeName(value, language)}
          onClick={() => apply({ theme: value, mode })}><ThemeSwatch theme={value} /></button>
      ))}
    </div>
  );
}

/** Lichte of donkere modus als twee knoppen naast elkaar. */
export function ModeOptions() {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const { theme, mode, pending, apply } = useAppearanceChange();
  return (
    <div className="user-menu-options user-menu-modes" role="group" aria-label={t("Weergave", "Görünüm")}>
      <button type="button" aria-pressed={mode === "light"} aria-busy={pending}
        aria-label={t("Lichte modus", "Aydınlık mod")} onClick={() => apply({ theme, mode: "light" })}>
        <SunIcon />{t("Licht", "Aydınlık")}
      </button>
      <button type="button" aria-pressed={mode === "dark"} aria-busy={pending}
        aria-label={t("Donkere modus", "Karanlık mod")} onClick={() => apply({ theme, mode: "dark" })}>
        <MoonIcon />{t("Donker", "Karanlık")}
      </button>
    </div>
  );
}

function storeAppearance({ theme, mode }: InterfaceAppearance) {
  const attributes = `; Path=/; Max-Age=31536000; SameSite=Lax${window.location.protocol === "https:" ? "; Secure" : ""}`;
  document.cookie = `${interfaceThemeCookie}=${theme}${attributes}`;
  document.cookie = `${interfaceModeCookie}=${mode}${attributes}`;
}

function ThemeSwatch({ theme }: { theme: InterfaceTheme }) {
  const [from, to] = interfaceThemeSwatches[theme];
  return (
    <span className="theme-swatch" aria-hidden="true" style={{ background: `linear-gradient(135deg, ${from} 50%, ${to} 50%)` }} />
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </svg>
  );
}
