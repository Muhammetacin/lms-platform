"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useInterfaceLanguage } from "@/components/interface-language";
import { interfaceText } from "@/lib/interface-language";

/**
 * UI-audit 2026-12: menuknop voor smalle schermen. Opent het menu (het element met id `controls`)
 * door `data-menu-open` op <html> te zetten; de CSS toont het menu alleen onder 640 px.
 * v1.3.5: het menu vult het hele scherm onder de kopbalk (`--mobile-menu-top`) en scrolt zelf;
 * de kop met deze knop (nu een kruisje) blijft zichtbaar. Sluit bij navigeren of Escape.
 */
export function MobileMenuButton({ controls }: { controls: string }) {
  const t = interfaceText(useInterfaceLanguage());
  const pathname = usePathname() ?? "";
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (!open) {
      root.removeAttribute("data-menu-open");
      return;
    }
    const header = button.current?.closest("header");
    root.style.setProperty("--mobile-menu-top", `${Math.max(0, Math.round(header?.getBoundingClientRect().bottom ?? 0))}px`);
    root.setAttribute("data-menu-open", "");
    const drawer = document.getElementById(controls);
    drawer?.querySelector<HTMLElement>("a[href], button:not(:disabled), summary")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpenPath(null);
      button.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      root.removeAttribute("data-menu-open");
      root.style.removeProperty("--mobile-menu-top");
    };
  }, [open, controls]);

  return (
    <button ref={button} type="button" className="mobile-menu-button" aria-expanded={open} aria-controls={controls}
      aria-label={open ? t("Menu sluiten", "Menüyü kapat") : t("Menu openen", "Menüyü aç")}
      onClick={() => setOpenPath(open ? null : pathname)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        {open
          ? <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          : <path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
      </svg>
      <span className="mobile-menu-button-label">{t("Menu", "Menü")}</span>
    </button>
  );
}
