"use client";

import { LanguagePicker, useInterfaceLanguage } from "@/components/interface-language";
import { AuthCardHeader } from "@/components/auth-card-header";
import { interfaceText } from "@/lib/interface-language";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";

/** LMS-152 (#162): ask for a reset link. The answer never says whether the address exists. */
export default function ForgotPasswordForm() {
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
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="forgot-password-title">
        <AuthCardHeader languageControl={<LanguagePicker />} />
        <p className="admin-eyebrow">{t("Accounttoegang", "Hesap erişimi")}</p>
        <h1 id="forgot-password-title">{t("Wachtwoord vergeten", "Parolamı unuttum")}</h1>
        {sent ? (
          <p role="status">{t(
            "Als dit adres bij een account hoort, krijg je een e-mail met een link om een nieuw wachtwoord te kiezen. De link is 1 uur geldig.",
            "Bu adres bir hesaba aitse yeni parola belirleme bağlantısı içeren bir e-posta alırsın. Bağlantı 1 saat geçerlidir.",
          )}</p>
        ) : (
          <form className="auth-form" method="post" action="/api/auth/password-reset/request" onSubmit={requestLink}>
            <p>{t("Vul het e-mailadres van je account in.", "Hesabının e-posta adresini gir.")}</p>
            <label htmlFor="forgot-password-email">{t("E-mailadres", "E-posta adresi")}</label>
            <input name="email" id="forgot-password-email" type="email" autoComplete="email" required disabled={pending} />
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button type="submit" disabled={pending}>{pending ? t("Aanvragen…", "İsteniyor…") : t("Herstellink aanvragen", "Sıfırlama bağlantısı iste")}</button>
          </form>
        )}
        <Link className="auth-link" href="/login">{t("Terug naar aanmelden", "Oturum açma sayfasına dön")}</Link>
      </section>
    </main>
  );
}
