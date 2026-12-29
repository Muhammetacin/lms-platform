import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { createElement as h, type FormEvent, type ReactNode } from "react";
import { AuthAlert, AuthHeading, AuthLayout, AuthSecondaryLink } from "./auth-layout.ts";
import { UiIcon } from "./ui-icon.ts";

export function LoginFormView({
  pending,
  errorMessage,
  onSubmit,
  language = "nl",
  languageControl,
  passwordVisible = false,
  onTogglePassword,
  codeStep = false,
  onBack,
}: {
  pending: boolean;
  language?: InterfaceLanguage;
  languageControl?: ReactNode;
  errorMessage: string | null;
  onSubmit(event: FormEvent<HTMLFormElement>): void;
  passwordVisible?: boolean;
  onTogglePassword?(): void;
  /** LMS-189 (#268): het wachtwoord klopte, nu nog de code van de telefoon. */
  codeStep?: boolean;
  onBack?(): void;
}) {
  const t = interfaceText(language);
  const invalid = errorMessage ? true : undefined;
  if (codeStep) {
    return h(AuthLayout, { language, languageControl, labelledBy: "login-title" },
      h(AuthHeading, {
        id: "login-title",
        title: t("Code van je telefoon", "Telefonundaki kod"),
        lead: t("Open je app voor aanmeldcodes en typ de 6 cijfers. Telefoon kwijt? Gebruik een reservecode.",
          "Doğrulama uygulamanı aç ve 6 rakamı yaz. Telefonun yanında değil mi? Yedek kodlarından birini kullan."),
      }),
      h("form", { className: "auth-form k-auth-form", method: "post", action: "/api/auth/login", onSubmit },
        errorMessage ? h(AuthAlert, { title: t("Aanmelden lukte niet", "Oturum açılamadı"), text: errorMessage }) : null,
        h("div", { className: "k-auth-field" },
          h("label", { htmlFor: "code" }, t("Code", "Kod")),
          h("input", {
            id: "code", name: "code", key: "code", autoComplete: "one-time-code", autoCapitalize: "characters", spellCheck: false,
            required: true, maxLength: 40, autoFocus: true, "aria-invalid": invalid,
          }),
        ),
        h("label", { className: "k-auth-check" },
          h("input", { type: "checkbox", name: "rememberDevice", value: "yes", "aria-describedby": "remember-device-hint" }),
          h("span", null, t("Onthoud dit toestel 7 dagen", "Bu cihazı 7 gün hatırla"),
            h("small", { id: "remember-device-hint" }, t("Je hebt dan alleen je wachtwoord nodig. Doe dit niet op een gedeelde computer.",
              "O zaman yalnızca parolan gerekir. Ortak kullanılan bir bilgisayarda işaretleme."))),
        ),
        h("button", { type: "submit", disabled: pending }, pending ? t("Bezig met aanmelden…", "Oturum açılıyor…") : t("Verder", "Devam")),
      ),
      h("div", { className: "k-auth-more" },
        h("button", { type: "button", className: "k-auth-secondary", onClick: onBack }, h(UiIcon, { name: "previous" }), h("span", null, t("Terug", "Geri"))),
      ),
    );
  }
  return h(AuthLayout, { language, languageControl, labelledBy: "login-title" },
    h(AuthHeading, {
      id: "login-title",
      title: t("Aanmelden", "Oturum aç"),
      lead: t("Meld je aan met het account van je school.", "Okulunun verdiği hesapla oturum aç."),
    }),
    h("form", { className: "auth-form k-auth-form", method: "post", action: "/api/auth/login", onSubmit },
      errorMessage ? h(AuthAlert, { title: t("Aanmelden lukte niet", "Oturum açılamadı"), text: errorMessage }) : null,
      h("div", { className: "k-auth-field" },
        h("label", { htmlFor: "email" }, t("E-mailadres", "E-posta adresi")),
        h("input", {
          id: "email",
          name: "email",
          type: "email",
          autoComplete: "username",
          autoCapitalize: "none",
          spellCheck: false,
          required: true,
          "aria-invalid": invalid,
        }),
      ),
      h("div", { className: "k-auth-field" },
        h("div", { className: "k-auth-label-row" },
          h("label", { htmlFor: "password" }, t("Wachtwoord", "Parola")),
          h("a", { className: "k-auth-inline-link", href: "/auth/forgot-password" }, t("Wachtwoord vergeten?", "Parolanı mı unuttun?")),
        ),
        h("div", { className: "k-auth-password" },
          h("input", {
            id: "password",
            name: "password",
            type: passwordVisible ? "text" : "password",
            autoComplete: "current-password",
            required: true,
            "aria-invalid": invalid,
          }),
          onTogglePassword ? h("button", {
            type: "button",
            className: "k-auth-reveal",
            "aria-pressed": passwordVisible,
            "aria-controls": "password",
            "aria-label": t("Toon wat je typt", "Yazdığını göster"),
            title: t("Toon wat je typt", "Yazdığını göster"),
            onClick: onTogglePassword,
          }, h(UiIcon, { name: "view" })) : null,
        ),
      ),
      h("button", { type: "submit", disabled: pending }, pending ? t("Bezig met aanmelden…", "Oturum açılıyor…") : t("Aanmelden", "Oturum aç")),
    ),
    h("div", { className: "k-auth-more" },
      h("p", null, t("Heb je een uitnodiging van je school gekregen?", "Okulundan bir davet e-postası mı aldın?")),
      h(AuthSecondaryLink, { href: "/auth/first-login", icon: "userPlus" }, t("Account activeren", "Hesabı etkinleştir")),
    ),
  );
}
