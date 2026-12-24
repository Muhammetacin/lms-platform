"use client";

import { useSyncExternalStore } from "react";
import { PublicStatePage } from "@/components/auth-layout";
import { ErrorState } from "@/components/error-state";
import { defaultInterfaceLanguage, interfaceLanguageCookie, interfaceLocale, interfaceText, parseInterfaceLanguage } from "@/lib/interface-language";
import "./tokens.generated.css";
import "./globals.css";
import "./kademe-ui.css";
import "./auth-shell.css";
import "./themes.css";

function cookieLanguage() {
  const prefix = `${interfaceLanguageCookie}=`;
  return parseInterfaceLanguage(document.cookie.split("; ").find((cookie) => cookie.startsWith(prefix))?.slice(prefix.length));
}

/** LMS-188 (#267): vangnet als de hoofdopmaak zelf stukgaat (bv. de database is weg). De taal komt uit de cookie. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const language = useSyncExternalStore(() => () => {}, cookieLanguage, () => defaultInterfaceLanguage);
  return (
    <html lang={interfaceLocale(language)}>
      <body>
        <title>{interfaceText(language)("Er ging iets mis | Kademe", "Bir sorun oluştu | Kademe")}</title>
        <PublicStatePage language={language} showLogin={false}>
          <ErrorState language={language} error={error} retry={retry} />
        </PublicStatePage>
      </body>
    </html>
  );
}
