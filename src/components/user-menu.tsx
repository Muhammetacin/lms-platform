"use client";

import { useRef, type ReactNode } from "react";
import { LanguageOptions } from "@/components/interface-language";
import { ModeOptions, ThemeOptions } from "@/components/interface-theme";
import { useInterfaceLanguage } from "@/components/interface-language-context";
import { LogoutButton } from "@/components/logout-button";
import { useCloseOutside } from "@/components/use-close-outside";
import { useMenuOnTop } from "@/components/use-menu-on-top";
import { interfaceText } from "@/lib/interface-language";

/**
 * Gebruikersmenu rechts in de kop (alle rollen): taal, kleur, lichte/donkere modus en,
 * onder een scheidingslijn, Uitloggen. Opent met een klein driehoekje naast de naam.
 *
 * v1.3.5: sluit bij een tik of focus BUITEN het menu. Vroeger sloot het bij `blur` zonder
 * `relatedTarget`; Safari (iPhone/iPad) geeft een aangetikte knop geen focus, waardoor het
 * menu dichtklapte vóór de tik aankwam en taal/kleur/modus niet te kiezen waren.
 */
export function UserMenu({ name, detail, securityHref }: { name?: string | null; detail?: ReactNode; securityHref?: string }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const label = name?.trim() || t("Mijn account", "Hesabım");

  useCloseOutside(menu);
  useMenuOnTop(menu, "end");

  return (
    <details className="user-menu" ref={menu}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.currentTarget.open = false;
          trigger.current?.focus();
        }
      }}>
      <summary ref={trigger} aria-label={t("Instellingen", "Ayarlar") + ": " + label}>
        <UserAvatar label={label} />
        <span className="user-menu-text">
          <span className="user-menu-name">{label}</span>
          {detail ? <span className="user-menu-detail">{detail}</span> : null}
        </span>
        <span className="user-menu-caret" aria-hidden="true" />
      </summary>
      <div className="user-menu-panel" popover="manual">
        <UserMenuSettings securityHref={securityHref} />
      </div>
    </details>
  );
}

/**
 * Taal, kleur, weergave, privacy en Uitloggen. Staat in het gebruikersmenu en, op een
 * telefoon, onderaan het schermvullende menu.
 */
export function UserMenuSettings({ securityHref }: { /** Tweestapslogin: alleen voor wie ze kan instellen. */ securityHref?: string }) {
  const t = interfaceText(useInterfaceLanguage());
  return (
    <>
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
      {securityHref ? <a className="user-menu-link" href={securityHref}>{t("Tweestapslogin", "İki adımlı giriş")}</a> : null}
      <a className="user-menu-link" href="/privacy">{t("Privacy en cookies", "Gizlilik ve çerezler")}</a>
      <LogoutButton />
    </>
  );
}

/**
 * Onderaan het mobiele menu: naam en rol, met daaronder taal, kleur, weergave, privacy en
 * Uitloggen. v1.3.6: op een telefoon is dit de enige plek; het gebruikersmenu in de kop is
 * daar weg. Boven 640 px verborgen (dan staat alles in het gebruikersmenu).
 */
export function MobileMenuSettings({ name, detail, securityHref }: { name?: string | null; detail?: ReactNode; securityHref?: string }) {
  const t = interfaceText(useInterfaceLanguage());
  const label = name?.trim() || t("Mijn account", "Hesabım");
  return (
    <div className="menu-settings">
      <div className="menu-identity">
        <UserAvatar label={label} />
        <span className="user-menu-text">
          <span className="user-menu-name">{label}</span>
          {detail ? <span className="user-menu-detail">{detail}</span> : null}
        </span>
      </div>
      <UserMenuSettings securityHref={securityHref} />
    </div>
  );
}

function UserAvatar({ label }: { label: string }) {
  return <span className="user-menu-avatar" aria-hidden="true">{initials(label)}</span>;
}

function initials(label: string) {
  const parts = label.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts.at(-1)![0] : (parts[0] ?? "?").slice(0, 2);
  return letters.toLocaleUpperCase();
}
