import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { createElement as h, type FormEvent, type ReactNode } from "react";
import { AuthCardHeader } from "./auth-card-header.ts";

export function LoginFormView({
  pending,
  errorMessage,
  onSubmit,
  language = "nl",
  languageControl,
}: {
  pending: boolean;
  language?: InterfaceLanguage;
  languageControl?: ReactNode;
  errorMessage: string | null;
  onSubmit(event: FormEvent<HTMLFormElement>): void;
}) {
  const t = interfaceText(language);
  return h("main", { className: "auth-page" },
    h("section", { className: "auth-card", "aria-labelledby": "login-title" },
      h(AuthCardHeader, { languageControl }),
      h("p", { className: "admin-eyebrow" }, t("Aanmelden", "Oturum açma")),
      h("h1", { id: "login-title" }, t("Meld je aan bij je school", "Okul hesabınla oturum aç")),
      h("form", {
        className: "auth-form",
        method: "post",
        action: "/api/auth/login",
        onSubmit,
      },
      h("label", { htmlFor: "email" }, t("E-mailadres", "E-posta adresi")),
      h("input", {
        id: "email",
        name: "email",
        type: "email",
        autoComplete: "username",
        autoCapitalize: "none",
        spellCheck: false,
        required: true,
      }),
      h("label", { htmlFor: "password" }, t("Wachtwoord", "Parola")),
      h("input", {
        id: "password",
        name: "password",
        type: "password",
        autoComplete: "current-password",
        required: true,
      }),
      errorMessage ? h("p", { className: "auth-error", role: "alert" }, errorMessage) : null,
      h("button", { type: "submit", disabled: pending }, pending ? t("Bezig met aanmelden…", "Oturum açılıyor…") : t("Aanmelden", "Oturum aç")),
      ),
      h("a", { className: "auth-link auth-forgot-link", href: "/auth/forgot-password" }, t("Wachtwoord vergeten?", "Parolanı mı unuttun?")),
      h("a", { className: "auth-link", href: "/auth/first-login" }, t("Eerste keer aanmelden?", "İlk kez mi giriş yapıyorsunuz?")),
      h("a", { className: "auth-link auth-privacy-link", href: "/privacy" }, t("Privacy en cookies", "Gizlilik ve çerezler")),
    ),
  );
}
