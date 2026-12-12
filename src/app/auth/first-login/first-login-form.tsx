"use client";

import { LanguagePicker, useInterfaceLanguage } from "@/components/interface-language";
import { AuthCardHeader } from "@/components/auth-card-header";
import { interfaceText } from "@/lib/interface-language";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";

export default function FirstLoginForm() {
  const t = interfaceText(useInterfaceLanguage());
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
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="first-login-title">
        <AuthCardHeader languageControl={<LanguagePicker />} />
        <p className="admin-eyebrow">{t("Accounttoegang", "Hesap erişimi")}</p>
        <h1 id="first-login-title">{t("Eerste keer aanmelden", "İlk giriş")}</h1>
        {sent ? (
          <p role="status">{t("Als je account klaarstaat, ontvang je een e-mail met een link om je wachtwoord te kiezen.", "Hesabınız hazırsa parola belirleme bağlantısı içeren bir e-posta alırsınız.")}</p>
        ) : (
          <form className="auth-form" method="post" action="/api/auth/invitations/request" onSubmit={requestLink}>
            <p>{t("Gebruik het e-mailadres dat je school voor je account heeft opgegeven.", "Okulunuzun hesabınız için belirttiği e-posta adresini kullanın.")}</p>
            <label htmlFor="first-login-email">{t("E-mailadres", "E-posta adresi")}</label>
            <input name="email" id="first-login-email" type="email" autoComplete="email" required disabled={pending} />
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button type="submit" disabled={pending}>{pending ? t("Aanvragen…", "İsteniyor…") : t("Activatielink aanvragen", "Etkinleştirme bağlantısı iste")}</button>
          </form>
        )}
        <Link className="auth-link" href="/login">{t("Terug naar aanmelden", "Oturum açma sayfasına dön")}</Link>
      </section>
    </main>
  );
}
