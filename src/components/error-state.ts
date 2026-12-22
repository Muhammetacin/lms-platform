import { createElement as h, type ReactNode } from "react";
import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { KStateCard } from "./kademe-ui.ts";
import { UiIcon } from "./ui-icon.ts";

/** The server's code for this error (never the message itself, which can hold internal details). */
export function errorCode(error: unknown): string | null {
  const digest = typeof error === "object" && error !== null && "digest" in error ? error.digest : null;
  return typeof digest === "string" && /^[\w@;.-]{1,64}$/.test(digest) ? digest : null;
}

/** LMS-188 (#267): what a visitor reads when a page breaks: no technical text, one button, and a code for the report. */
export function ErrorState({ language, error, retry }: { language: InterfaceLanguage; error: unknown; retry: () => void }) {
  const t = interfaceText(language);
  const code = errorCode(error);
  return h(KStateCard, {
    illustration: "error",
    headingLevel: 1,
    titleId: "error-title",
    role: "alert",
    title: t("Er ging iets mis", "Bir sorun oluştu"),
    text: t("Deze pagina kon niet worden getoond. Dat ligt niet aan jou. Probeer het nog eens.",
      "Bu sayfa gösterilemedi. Bu senin hatan değil. Tekrar dene."),
    action: h("button", { type: "button", className: "k-auth-primary", onClick: retry },
      h(UiIcon, { name: "refresh" }), h("span", null, t("Opnieuw proberen", "Tekrar dene"))) as ReactNode,
    help: h("span", null,
      t("Blijft het misgaan? Vraag het aan je leraar of schoolbeheerder.", "Sorun sürerse öğretmenine veya okul yöneticine sor."),
      code ? h("span", null, " ", t("Foutcode:", "Hata kodu:"), " ", h("code", null, code)) : null),
  });
}
