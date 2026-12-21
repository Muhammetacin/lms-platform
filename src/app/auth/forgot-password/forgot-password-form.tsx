"use client";

import { LanguagePicker, useInterfaceLanguage } from "@/components/interface-language";
import { AuthAlert, AuthHeading, AuthLayout, AuthSecondaryLink } from "@/components/auth-layout";
import { interfaceText } from "@/lib/interface-language";
import { useRef, useState, type FormEvent } from "react";

/** LMS-152 (#162): ask for a reset link. The answer never says whether the address exists. */
export default function ForgotPasswordForm() {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const sending = useRef(false);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function requestLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const email = new FormData(event.currentTarget).get("email");
    sending.current = true;
    setPending(true);
    setError(null);
    const unavailable = t("Je kunt tijdelijk geen herstellink aanvragen. Vraag het aan je school of probeer het later opnieuw.", "Şu anda sıfırlama bağlantısı istenemiyor. Okuluna sor veya daha sonra tekrar dene.");
    try {
      const response = await fetch("/api/auth/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (response.status === 202) setSent(true);
      else if (response.status === 429) setError(t("Wacht een paar minuten voordat je opnieuw een link aanvraagt.", "Yeni bir bağlantı istemeden önce birkaç dakika bekle."));
      else if (response.status === 400) setError(t("Vul een geldig e-mailadres in.", "Geçerli bir e-posta adresi gir."));
      else setError(unavailable);
    } catch {
      setError(unavailable);
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return (
    <AuthLayout language={language} languageControl={<LanguagePicker />} labelledBy="forgot-password-title">
      <AuthHeading id="forgot-password-title" title={t("Wachtwoord vergeten", "Parolamı unuttum")}
        lead={sent ? undefined : t("Vul het e-mailadres van je account in. Je krijgt een link om een nieuw wachtwoord te kiezen.", "Hesabının e-posta adresini gir. Yeni parola belirlemen için bir bağlantı alırsın.")} />
      {sent ? (
        <AuthAlert tone="success" title={t("Kijk in je mailbox", "E-postanı kontrol et")} text={t(
          "Als dit adres bij een account hoort, krijg je een e-mail met een link om een nieuw wachtwoord te kiezen. De link is 1 uur geldig.",
          "Bu adres bir hesaba aitse yeni parola belirleme bağlantısı içeren bir e-posta alırsın. Bağlantı 1 saat geçerlidir.",
        )} />
      ) : (
        <form className="auth-form k-auth-form" method="post" action="/api/auth/password-reset/request" onSubmit={requestLink}>
          {error && <AuthAlert title={t("Dat lukte niet", "Bu olmadı")} text={error} />}
          <div className="k-auth-field">
            <label htmlFor="forgot-password-email">{t("E-mailadres", "E-posta adresi")}</label>
            <input name="email" id="forgot-password-email" type="email" autoComplete="email" required disabled={pending} />
          </div>
          <button type="submit" disabled={pending}>{pending ? t("Aanvragen…", "İsteniyor…") : t("Herstellink aanvragen", "Sıfırlama bağlantısı iste")}</button>
        </form>
      )}
      <AuthSecondaryLink href="/login" icon="previous">{t("Terug naar aanmelden", "Oturum açma sayfasına dön")}</AuthSecondaryLink>
    </AuthLayout>
  );
}
