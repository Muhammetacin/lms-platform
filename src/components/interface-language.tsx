"use client";

import { useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { interfaceLanguageCookie, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";

import { InterfaceLanguageContext, useInterfaceLanguage } from "./interface-language-context";

export { useInterfaceLanguage };

export function InterfaceLanguageProvider({ language, children }: { language: InterfaceLanguage; children: ReactNode }) {
  return <InterfaceLanguageContext.Provider value={language}>{children}</InterfaceLanguageContext.Provider>;
}

export function LanguagePicker() {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function selectLanguage(next: InterfaceLanguage) {
    if (next === language || pending) return;
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${interfaceLanguageCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    startTransition(() => router.refresh());
  }

  return (
    <div className="language-picker" role="group" aria-label={t("Taal", "Dil")}>
      <button type="button" lang="nl" aria-label="Nederlands" aria-pressed={language === "nl"} aria-disabled={pending} onClick={() => selectLanguage("nl")}>
        <svg viewBox="0 0 30 20" aria-hidden="true" focusable="false">
          <path fill="#AE1C28" d="M0 0h30v20H0z" />
          <path fill="#fff" d="M0 6.67h30v13.33H0z" />
          <path fill="#21468B" d="M0 13.33h30V20H0z" />
        </svg>
        NL
      </button>
      <button type="button" lang="tr" aria-label="Türkçe" aria-pressed={language === "tr"} aria-disabled={pending} onClick={() => selectLanguage("tr")}>
        <svg viewBox="0 0 30 20" aria-hidden="true" focusable="false">
          <path fill="#E30A17" d="M0 0h30v20H0z" />
          <circle fill="#fff" cx="11" cy="10" r="5" />
          <circle fill="#E30A17" cx="12.4" cy="10" r="4" />
          <path fill="#fff" d="m18.7 7.3.66 2.03h2.13l-1.72 1.25.66 2.03-1.73-1.25-1.73 1.25.66-2.03-1.72-1.25h2.13z" />
        </svg>
        TR
      </button>
    </div>
  );
}
