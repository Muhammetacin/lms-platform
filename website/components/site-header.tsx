"use client";

import { useEffect, useRef, useState } from "react";
import { KademeMark } from "@/components/brand-logo";
import { LanguageFlag } from "@/components/interface-language";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { languages, type Translate } from "../language";
import { loginUrl } from "../settings";

/** De volgorde van het menu is de volgorde van de pagina (tests/website controleert dat). */
function menuLinks(t: Translate) {
  return [
    ["proberen", t("Probeer het zelf", "Kendiniz deneyin")], ["directeur", t("Voor de directeur", "Müdür için")], ["start", t("Zo begint u", "Nasıl başlanır")],
    ["overzicht", t("Overzicht", "Genel bakış")], ["privacy", t("Privacy", "Gizlilik")], ["vragen", t("Vragen", "Sorular")],
  ] as const;
}

export function Brand() {
  return <><span className="admin-brand-mark" aria-hidden="true"><KademeMark /></span><span>Kademe</span></>;
}

export function SiteHeader({ language, onLanguageChange }: { language: InterfaceLanguage; onLanguageChange(language: InterfaceLanguage): void }) {
  const t = interfaceText(language);
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const links = menuLinks(t);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      menuButton.current?.focus();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return (
    <header className="l-head">
      <div className="l-w l-bar">
        <a className="admin-brand" href="#top" aria-label="Kademe"><Brand /></a>
        <nav className="l-nav" aria-label={t("Hoofdmenu", "Ana menü")}>
          {links.map(([id, label]) => <a className="learner-nav-link" href={`#${id}`} key={id}>{label}</a>)}
          <a className="primary-action" href="#demo">{t("Demo", "Demo")}</a>
        </nav>
        <div className="l-util">
          {loginUrl ? <a className="learner-nav-link l-login" href={loginUrl}>{t("Inloggen", "Giriş")}</a> : null}
          <LanguageDropdown language={language} onChange={onLanguageChange} />
        </div>
        <button type="button" className="mobile-menu-button" ref={menuButton} aria-expanded={open} aria-controls="menu"
          aria-label={open ? t("Menu sluiten", "Menüyü kapat") : t("Menu openen", "Menüyü aç")} onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={open ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span>{t("Menu", "Menü")}</span>
        </button>
      </div>
      {open ? (
        <div className="l-sheet" id="menu">
          <nav className="l-w" aria-label={t("Menu", "Menü")}>
            {links.map(([id, label]) => <a className="learner-nav-link" href={`#${id}`} key={id} onClick={() => setOpen(false)}>{label}</a>)}
            <a className="primary-action" href="#demo" onClick={() => setOpen(false)}>{t("Vraag een demo aan", "Demo isteyin")}</a>
            {loginUrl ? <a className="learner-nav-link" href={loginUrl}>{t("Inloggen", "Giriş")}</a> : null}
          </nav>
        </div>
      ) : null}
    </header>
  );
}

const languageNames = { nl: "Nederlands", tr: "Türkçe" };

/** Dezelfde keuzelijst als de taalkeuze op de aanmeldpagina van de app. */
function LanguageDropdown({ language, onChange }: { language: InterfaceLanguage; onChange(language: InterfaceLanguage): void }) {
  const t = interfaceText(language);
  const picker = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  // Safari geeft een aangetikte knop geen focus, dus sluiten gebeurt op aantikken ernaast en op focus elders.
  useEffect(() => {
    const closeOutside = (event: Event) => {
      if (picker.current?.open && event.target instanceof Node && !picker.current.contains(event.target)) picker.current.open = false;
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, []);

  function close() {
    if (picker.current) picker.current.open = false;
    trigger.current?.focus();
  }

  return (
    <details className="language-picker" ref={picker} onKeyDown={(event) => {
      if (event.key === "Escape" && event.currentTarget.open) close();
    }}>
      <summary ref={trigger} aria-label={`${t("Taal", "Dil")}: ${languageNames[language]}`}>
        <LanguageFlag language={language} />
        <span className="l-long">{languageNames[language]}</span>
        <span className="l-short" aria-hidden="true">{language.toUpperCase()}</span>
        <span className="picker-chevron" aria-hidden="true" />
      </summary>
      <div className="language-picker-options" role="group" aria-label={t("Talen", "Diller")}>
        {languages.map((value) => (
          <button type="button" lang={value} key={value} aria-pressed={language === value} onClick={() => { close(); onChange(value); }}>
            <LanguageFlag language={value} />{languageNames[value]}
          </button>
        ))}
      </div>
    </details>
  );
}
