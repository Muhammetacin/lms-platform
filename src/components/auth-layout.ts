import { createElement as h, type ReactNode } from "react";
import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { KademeMark } from "./brand-logo.ts";
import { UiIcon, type UiIconName } from "./ui-icon.ts";

/*
 * Kademe 2.0 (#208): vaste opbouw voor aanmelden, activeren, wachtwoord herstellen en de publieke
 * toestandpagina's. Vanaf 1024px een merkvlak links; daaronder alleen het logo in de kop.
 */

function Brand() {
  return h("span", { className: "k-auth-brand" },
    h("span", { className: "auth-brand-mark k-auth-mark", "aria-hidden": true }, h(KademeMark)),
    h("span", { className: "k-auth-brand-name" }, "Kademe"),
  );
}

/** Drie stijgende treden met een gouden ster: hetzelfde beeld als het logo, groot. */
function StepsArt() {
  return h("svg", { className: "k-auth-steps", viewBox: "0 0 200 132", "aria-hidden": true, focusable: "false" },
    h("rect", { x: 4, y: 84, width: 52, height: 44, rx: 10, className: "k-auth-step-1" }),
    h("rect", { x: 72, y: 56, width: 52, height: 72, rx: 10, className: "k-auth-step-2" }),
    h("rect", { x: 140, y: 26, width: 52, height: 102, rx: 10, className: "k-auth-step-3" }),
    h("path", { d: "M166 0l4.9 10 11 1.6-8 7.8 1.9 11L166 25.2l-9.8 5.2 1.9-11-8-7.8 11-1.6z", className: "k-auth-star" }),
  );
}

export function AuthFooter({ language }: { language: InterfaceLanguage }) {
  const t = interfaceText(language);
  return h("footer", { className: "k-auth-foot" },
    h(UiIcon, { name: "lock" }),
    h("a", { href: "/privacy" }, t("Privacy en cookies", "Gizlilik ve çerezler")),
    h("span", null, "Kademe"),
  );
}

export function AuthLayout({
  language,
  languageControl,
  labelledBy,
  wide = false,
  centered = false,
  children,
}: {
  language: InterfaceLanguage;
  languageControl?: ReactNode;
  labelledBy: string;
  wide?: boolean;
  /** Toestandkaart (bv. een link die niet meer werkt): alles in het midden. */
  centered?: boolean;
  children?: ReactNode;
}) {
  const t = interfaceText(language);
  return h("div", { className: "k-auth" },
    h("aside", { className: "k-auth-panel" },
      h(Brand),
      h("div", { className: "k-auth-panel-body" },
        h(StepsArt),
        h("p", { className: "k-auth-panel-title" }, t("Leren in stappen", "Adım adım öğren")),
        h("p", { className: "k-auth-panel-text" }, t(
          "Lessen, quizzen en klasbadges van je eigen weekendschool, op één plek.",
          "Kendi hafta sonu okulunun dersleri, sınavları ve sınıf rozetleri tek bir yerde.",
        )),
      ),
    ),
    h("div", { className: "k-auth-side" },
      h("header", { className: "k-auth-top" }, h("span", { className: "k-auth-top-brand" }, h(Brand)), languageControl),
      h("main", { className: "k-auth-main" },
        h("section", { className: `auth-card k-auth-card${wide ? " k-auth-card-wide" : ""}${centered ? " k-auth-card-centered" : ""}`, "aria-labelledby": labelledBy }, children),
      ),
      h(AuthFooter, { language }),
    ),
  );
}

/** Kop van een aanmeldkaart: titel en één zin uitleg. */
export function AuthHeading({ id, title, lead }: { id: string; title: ReactNode; lead?: ReactNode }) {
  return h("div", { className: "k-auth-heading" },
    h("h1", { id }, title),
    lead ? h("p", { className: "k-auth-lead" }, lead) : null,
  );
}

/** Fout als blok met icoon, boven de velden. De tekst blijft algemeen (geen hint over wat er fout is). */
export function AuthAlert({ title, text, tone = "danger" }: { title: ReactNode; text?: ReactNode; tone?: "danger" | "success" | "info" }) {
  const icon: UiIconName = tone === "danger" ? "alert" : tone === "success" ? "checkCircle" : "info";
  return h("div", { className: `k-auth-alert k-auth-alert-${tone}`, role: tone === "danger" ? "alert" : "status" },
    h(UiIcon, { name: icon }),
    h("div", null, h("strong", null, title), text ? h("p", null, text) : null),
  );
}

/** Secundaire knop als link (bv. "Terug naar aanmelden"). */
export function AuthSecondaryLink({ href, icon, children }: { href: string; icon?: UiIconName; children?: ReactNode }) {
  return h("a", { className: "k-auth-secondary", href }, icon ? h(UiIcon, { name: icon }) : null, h("span", null, children));
}

/** Publieke kop voor toestandpagina's (404, voorbeeld niet beschikbaar): logo, taal, Aanmelden. */
export function PublicStatePage({
  language,
  languageControl,
  showLogin = true,
  children,
}: {
  language: InterfaceLanguage;
  languageControl?: ReactNode;
  showLogin?: boolean;
  children?: ReactNode;
}) {
  const t = interfaceText(language);
  return h("div", { className: "k-public" },
    h("header", { className: "k-public-top" },
      h("a", { className: "k-public-home", href: "/", "aria-label": t("Kademe, naar de startpagina", "Kademe, ana sayfaya") }, h(Brand)),
      h("div", { className: "k-public-actions" },
        languageControl,
        showLogin ? h("a", { className: "k-auth-secondary k-public-login", href: "/login" }, t("Aanmelden", "Oturum aç")) : null,
      ),
    ),
    h("main", { className: "k-public-main" }, children),
    h(AuthFooter, { language }),
  );
}
