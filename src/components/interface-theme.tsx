"use client";

import { useRef, useTransition } from "react";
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

/** Kleurkiezer (bolletjes) en zon/maan-knop voor lichte of donkere modus. */
export function AppearanceControls() {
  const { theme, mode } = useInterfaceAppearance();
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const picker = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  function apply(next: InterfaceAppearance) {
    if ((next.theme === theme && next.mode === mode) || pending) return;
    storeAppearance(next);
    startTransition(() => router.refresh());
  }

  const dark = mode === "dark";
  return (
    <div className="appearance-controls">
      <details className="theme-picker" ref={picker}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && event.currentTarget.open) {
            event.currentTarget.open = false;
            trigger.current?.focus();
          }
        }}>
        <summary ref={trigger} aria-label={t("Thema", "Tema") + ": " + interfaceThemeName(theme, language)}>
          <ThemeSwatch theme={theme} /><span className="picker-chevron" aria-hidden="true" />
        </summary>
        <div className="language-picker-options" role="group" aria-label={t("Thema's", "Temalar")}>
          {interfaceThemes.map((value) => (
            <button type="button" key={value} aria-pressed={theme === value} disabled={pending}
              aria-label={interfaceThemeName(value, language)} title={interfaceThemeName(value, language)}
              onClick={() => {
                if (picker.current) picker.current.open = false;
                trigger.current?.focus();
                apply({ theme: value, mode });
              }}><ThemeSwatch theme={value} /></button>
          ))}
        </div>
      </details>
      <button type="button" className="mode-toggle" aria-pressed={dark} aria-busy={pending}
        aria-label={t("Donkere modus", "Karanlık mod")}
        title={dark ? t("Lichte modus", "Aydınlık mod") : t("Donkere modus", "Karanlık mod")}
        onClick={() => apply({ theme, mode: dark ? "light" : "dark" })}>
        {dark ? <SunIcon /> : <MoonIcon />}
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
