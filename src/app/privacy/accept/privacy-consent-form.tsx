"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { useInterfaceLanguage } from "@/components/interface-language";
import { interfaceText } from "@/lib/interface-language";
import { createLogoutRequest } from "@/lib/login-form-core";

/** LMS-179 (#228): checkbox + button; nothing else in Kademe opens before this is sent. */
export function PrivacyConsentForm({ version }: { version: string }) {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
  const sending = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    if (!new FormData(event.currentTarget).get("accepted")) {
      setError(t("Vink eerst aan dat je de privacyverklaring gelezen hebt.", "Önce gizlilik açıklamasını okuduğunu işaretle."));
      return;
    }
    sending.current = true;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/privacy-consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version, accepted: true }),
      });
      if (response.ok || response.status === 401) {
        router.replace(response.ok ? "/" : "/login");
        router.refresh();
        return;
      }
      setError(response.status === 409
        ? t("De privacyverklaring is net aangepast. Laad de pagina opnieuw en lees de nieuwe versie.", "Gizlilik açıklaması az önce güncellendi. Sayfayı yenile ve yeni sürümü oku.")
        : t("Je bevestiging kon niet worden opgeslagen. Probeer het opnieuw.", "Onayın kaydedilemedi. Tekrar dene."));
    } catch {
      setError(t("Je bevestiging kon niet worden opgeslagen. Probeer het opnieuw.", "Onayın kaydedilemedi. Tekrar dene."));
    }
    sending.current = false;
    setPending(false);
  }

  async function signOut() {
    await fetch("/api/auth/logout", createLogoutRequest()).catch(() => null);
    router.replace("/login");
    router.refresh();
  }

  return (
    <form className="auth-form privacy-consent" onSubmit={accept} noValidate>
      <label className="privacy-consent-check">
        <input type="checkbox" name="accepted" value="yes" required disabled={pending} />
        <span>{t("Ik heb de privacyverklaring gelezen en begrijp hoe Kademe met mijn gegevens omgaat.", "Gizlilik açıklamasını okudum ve Kademe'nin verilerimi nasıl kullandığını anlıyorum.")}</span>
      </label>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button type="submit" disabled={pending}>{pending ? t("Opslaan…", "Kaydediliyor…") : t("Akkoord en verder", "Kabul et ve devam et")}</button>
      <button type="button" className="privacy-consent-logout" onClick={signOut} disabled={pending}>{t("Niet akkoord, uitloggen", "Kabul etmiyorum, çıkış yap")}</button>
    </form>
  );
}
