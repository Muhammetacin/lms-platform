"use client";

import { useRef, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { interfaceLanguageCookie, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";

import { InterfaceAppearanceContext, InterfaceLanguageContext, useInterfaceLanguage } from "./interface-language-context";
import { useCloseOutside } from "./use-close-outside";
import { useMenuOnTop } from "./use-menu-on-top";
import type { InterfaceAppearance } from "@/lib/interface-theme";

export { useInterfaceLanguage };

export function InterfaceLanguageProvider({ language, appearance, children }: {
  language: InterfaceLanguage;
  appearance: InterfaceAppearance;
  children: ReactNode;
}) {
  return (
    <InterfaceLanguageContext.Provider value={language}>
      <InterfaceAppearanceContext.Provider value={appearance}>{children}</InterfaceAppearanceContext.Provider>
    </InterfaceLanguageContext.Provider>
  );
}

export function LanguagePicker() {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function selectLanguage(next: InterfaceLanguage) {
    if (next === language || pending) return;
    storeLanguage(next);
    startTransition(() => router.refresh());
  }

  const picker = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  useCloseOutside(picker);
  useMenuOnTop(picker, "start");

  return (
    <details className="language-picker" ref={picker}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.currentTarget.open = false;
          trigger.current?.focus();
        }
      }}>
      <summary ref={trigger} aria-label={t("Taal", "Dil") + ": " + names[language]}>
        <LanguageFlag language={language} />{names[language]}<span className="picker-chevron" aria-hidden="true" />
      </summary>
      <div className="language-picker-options" popover="manual" role="group" aria-label={t("Talen", "Diller")}>
        {(["nl", "tr"] as const).map((value) => (
          <button type="button" lang={value} key={value} aria-pressed={language === value} disabled={pending}
            onClick={() => {
              if (picker.current) picker.current.open = false;
              trigger.current?.focus();
              selectLanguage(value);
            }}><LanguageFlag language={value} />{names[value]}</button>
        ))}
      </div>
    </details>
  );
}

/** Taalknoppen zonder eigen dropdown, voor het gebruikersmenu in de kop. */
export function LanguageOptions() {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="user-menu-options user-menu-languages" role="group" aria-label={t("Talen", "Diller")}>
      {(["nl", "tr"] as const).map((value) => (
        <button type="button" lang={value} key={value} aria-pressed={language === value} aria-busy={pending}
          onClick={() => {
            if (value === language || pending) return;
            storeLanguage(value);
            startTransition(() => router.refresh());
          }}><LanguageFlag language={value} />{names[value]}</button>
      ))}
    </div>
  );
}

function storeLanguage(language: InterfaceLanguage) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${interfaceLanguageCookie}=${language}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

const names = { nl: "Nederlands", tr: "Türkçe" };

export function LanguageFlag({ language }: { language: InterfaceLanguage }) {
  return (
    <svg viewBox="0 0 30 20" aria-hidden="true" focusable="false">
      {language === "nl" ? <>
        <path fill="#191919" d="M0 0h10v20H0z" />
        <path fill="#FDDA24" d="M10 0h10v20H10z" />
        <path fill="#EF3340" d="M20 0h10v20H20z" />
      </> : <>
        <path fill="#E30A17" d="M0 0h30v20H0z" />
        <circle fill="#fff" cx="11" cy="10" r="5" />
        <circle fill="#E30A17" cx="12.4" cy="10" r="4" />
        <path fill="#fff" d="m18.7 7.3.66 2.03h2.13l-1.72 1.25.66 2.03-1.73-1.25-1.73 1.25.66-2.03-1.72-1.25h2.13z" />
      </>}
    </svg>
  );
}
