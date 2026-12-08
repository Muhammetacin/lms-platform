"use client";

import { useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { interfaceText } from "@/lib/interface-language";
import {
  interfaceThemeCookie,
  interfaceThemeName,
  interfaceThemes,
  interfaceThemeSwatches,
  type InterfaceTheme,
} from "@/lib/interface-theme";
import { useInterfaceLanguage } from "./interface-language-context";

export function ThemePicker({ theme }: { theme: InterfaceTheme }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const picker = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  function selectTheme(next: InterfaceTheme) {
    if (next === theme || pending) return;
    storeTheme(next);
    startTransition(() => router.refresh());
  }

  return (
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
        <ThemeSwatch theme={theme} /><span className="theme-picker-label">{interfaceThemeName(theme, language)}</span>
        <span className="picker-chevron" aria-hidden="true" />
      </summary>
      <div className="language-picker-options" role="group" aria-label={t("Thema's", "Temalar")}>
        {interfaceThemes.map((value) => (
          <button type="button" key={value} aria-pressed={theme === value} disabled={pending}
            onClick={() => {
              if (picker.current) picker.current.open = false;
              trigger.current?.focus();
              selectTheme(value);
            }}><ThemeSwatch theme={value} />{interfaceThemeName(value, language)}</button>
        ))}
      </div>
    </details>
  );
}

function storeTheme(theme: InterfaceTheme) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${interfaceThemeCookie}=${theme}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

function ThemeSwatch({ theme }: { theme: InterfaceTheme }) {
  const [from, to] = interfaceThemeSwatches[theme];
  return (
    <svg viewBox="0 0 18 12" aria-hidden="true" focusable="false">
      <path fill={from} d="M0 0h18L0 12z" />
      <path fill={to} d="M18 0v12H0z" />
    </svg>
  );
}
