"use client";

import { useRef, type ReactNode } from "react";
import { LanguageOptions } from "@/components/interface-language";
import { ModeOptions, ThemeOptions } from "@/components/interface-theme";
import { useInterfaceLanguage } from "@/components/interface-language-context";
import { LogoutButton } from "@/components/logout-button";
import { interfaceText } from "@/lib/interface-language";

/**
 * Gebruikersmenu rechts in de kop (alle rollen): taal, kleur, lichte/donkere modus en,
 * onder een scheidingslijn, Uitloggen. Opent met een klein driehoekje naast de naam.
 */
export function UserMenu({ name, detail }: { name?: string | null; detail?: ReactNode }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const label = name?.trim() || t("Mijn account", "Hesabım");

  return (
    <details className="user-menu" ref={menu}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.currentTarget.open = false;
          trigger.current?.focus();
        }
      }}>
      <summary ref={trigger} aria-label={t("Instellingen", "Ayarlar") + ": " + label}>
        <span className="user-menu-avatar" aria-hidden="true">{initials(label)}</span>
        <span className="user-menu-text">
          <span className="user-menu-name">{label}</span>
          {detail ? <span className="user-menu-detail">{detail}</span> : null}
        </span>
        <span className="user-menu-caret" aria-hidden="true" />
      </summary>
      <div className="user-menu-panel">
        <div className="user-menu-section">
          <span className="user-menu-label">{t("Taal", "Dil")}</span>
          <LanguageOptions />
        </div>
        <div className="user-menu-section">
          <span className="user-menu-label">{t("Kleur", "Renk")}</span>
          <ThemeOptions />
        </div>
        <div className="user-menu-section">
          <span className="user-menu-label">{t("Weergave", "Görünüm")}</span>
          <ModeOptions />
        </div>
        <hr className="user-menu-separator" />
        <a className="user-menu-link" href="/privacy">{t("Privacy en cookies", "Gizlilik ve çerezler")}</a>
        <LogoutButton />
      </div>
    </details>
  );
}

function initials(label: string) {
  const parts = label.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts.at(-1)![0] : (parts[0] ?? "?").slice(0, 2);
  return letters.toLocaleUpperCase();
}
