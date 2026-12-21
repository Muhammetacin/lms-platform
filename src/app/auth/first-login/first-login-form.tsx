"use client";

import { LanguagePicker, useInterfaceLanguage } from "@/components/interface-language";
import { AuthAlert, AuthHeading, AuthLayout, AuthSecondaryLink } from "@/components/auth-layout";
import { interfaceText } from "@/lib/interface-language";
import { useRef, useState, type FormEvent } from "react";

export default function FirstLoginForm() {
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
    try {
      const response = await fetch("/api/auth/invitations/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (response.status === 202) setSent(true);
      else if (response.status === 429) setError(t("Wacht een paar minuten voordat je opnieuw een link aanvraagt.", "Yeni bir bağlantı istemeden önce birkaç dakika bekleyin."));
      else setError(t("Je kunt tijdelijk geen link aanvragen. Probeer het later opnieuw.", "Şu anda bağlantı istenemiyor. Daha sonra tekrar deneyin."));
    } catch {
      setError(t("Je kunt tijdelijk geen link aanvragen. Probeer het later opnieuw.", "Şu anda bağlantı istenemiyor. Daha sonra tekrar deneyin."));
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return (
    <AuthLayout language={language} languageControl={<LanguagePicker />} labelledBy="first-login-title">
      <AuthHeading id="first-login-title" title={t("Account activeren", "Hesabı etkinleştir")}
        lead={sent ? undefined : t("Gebruik het e-mailadres dat je school voor je account heeft opgegeven. Je krijgt een link om je wachtwoord te kiezen.", "Okulunun hesabın için verdiği e-posta adresini kullan. Parolanı belirlemen için bir bağlantı alırsın.")} />
      {sent ? (
        <AuthAlert tone="success" title={t("Kijk in je mailbox", "E-postanı kontrol et")} text={t("Als je account klaarstaat, ontvang je een e-mail met een link om je wachtwoord te kiezen.", "Hesabınız hazırsa parola belirleme bağlantısı içeren bir e-posta alırsınız.")} />
      ) : (
        <form className="auth-form k-auth-form" method="post" action="/api/auth/invitations/request" onSubmit={requestLink}>
          {error && <AuthAlert title={t("Dat lukte niet", "Bu olmadı")} text={error} />}
          <div className="k-auth-field">
            <label htmlFor="first-login-email">{t("E-mailadres", "E-posta adresi")}</label>
            <input name="email" id="first-login-email" type="email" autoComplete="email" required disabled={pending} />
          </div>
          <button type="submit" disabled={pending}>{pending ? t("Aanvragen…", "İsteniyor…") : t("Activatielink aanvragen", "Etkinleştirme bağlantısı iste")}</button>
        </form>
      )}
      <AuthSecondaryLink href="/login" icon="previous">{t("Terug naar aanmelden", "Oturum açma sayfasına dön")}</AuthSecondaryLink>
    </AuthLayout>
  );
}
