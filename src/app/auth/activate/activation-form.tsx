"use client";

import { LanguagePicker, useInterfaceLanguage } from "@/components/interface-language";
import { interfaceText } from "@/lib/interface-language";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AuthCardHeader } from "@/components/auth-card-header";

type ViewState =
  | "loading"
  | "ready"
  | "invalid"
  | "expired"
  | "used"
  | "inactive"
  | "already-activated"
  | "complete"
  | "error";

function stateFromError(error: unknown): ViewState {
  if (typeof error !== "string") return "error";
  switch (error) {
    case "invalid_invitation": return "invalid";
    case "invitation_expired": return "expired";
    case "invitation_already_used": return "used";
    case "employee_inactive": return "inactive";
    case "account_already_activated": return "already-activated";
    default: return "error";
  }
}

const stateCopy: Record<Exclude<ViewState, "loading" | "ready" | "complete">, [string, string]> = {
  invalid: ["Deze activatielink is ongeldig. Vraag je schoolbeheerder om een nieuwe uitnodiging.", "Bu etkinleştirme bağlantısı geçersiz. Okul yöneticinizden yeni bir davet isteyin."],
  expired: ["Deze activatielink is verlopen. Vraag je schoolbeheerder om een nieuwe uitnodiging.", "Bu etkinleştirme bağlantısının süresi doldu. Okul yöneticinizden yeni bir davet isteyin."],
  used: ["Deze activatielink is al gebruikt.", "Bu etkinleştirme bağlantısı daha önce kullanıldı."],
  inactive: ["Dit account is inactief. Neem contact op met je schoolbeheerder.", "Bu hesap etkin değil. Okul yöneticinizle iletişime geçin."],
  "already-activated": ["Dit account heeft al een wachtwoord. Meld je aan met je bestaande gegevens.", "Bu hesabın zaten bir parolası var. Mevcut bilgilerinizle oturum açın."],
  error: ["Activeren is mislukt. Probeer het later opnieuw.", "Hesap etkinleştirilemedi. Daha sonra tekrar deneyin."],
};

export default function ActivationForm() {
  const t = interfaceText(useInterfaceLanguage());
  const tokenRef = useRef<string | null>(null);
  const [state, setState] = useState<ViewState>("loading");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    const url = new URL(window.location.href);
    const invitationToken = new URLSearchParams(url.hash.slice(1)).get("token");
    window.history.replaceState(null, "", window.location.pathname);
    if (!invitationToken) {
      queueMicrotask(() => setState("invalid"));
      return;
    }

    tokenRef.current = invitationToken;
    void fetch("/api/auth/invitations/validate", {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: invitationToken }),
    }).then(async (response) => {
      if (response.ok) {
        setState("ready");
        return;
      }
      const body = await response.json().catch(() => null) as { error?: unknown } | null;
      setState(stateFromError(body?.error));
    }).catch(() => setState("error"));
  }, []);

  async function activate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = tokenRef.current;
    if (!token || submitting) return;
    setSubmitting(true);
    setFormError("");
    try {
      const response = await fetch("/api/auth/invitations/activate", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, password, confirmPassword }),
      });
      if (response.ok) {
        setState("complete");
        tokenRef.current = null;
        setPassword("");
        setConfirmPassword("");
        return;
      }
      const body = await response.json().catch(() => null) as { error?: unknown } | null;
      if (body?.error === "password_mismatch") {
        setState("ready");
        setFormError(t("De wachtwoorden komen niet overeen.", "Parolalar eşleşmiyor."));
        return;
      }
      if (body?.error === "invalid_password") {
        setState("ready");
        setFormError(t("Gebruik minstens 12 tekens en maximaal 1024 UTF-8-bytes.", "En az 12 karakter kullanın ve 1024 UTF-8 baytı aşmayın."));
        return;
      }
      setState(stateFromError(body?.error));
    } catch {
      setState("error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="page-shell">
      <section className="welcome-card activation-card" aria-labelledby="activation-title">
        <AuthCardHeader languageControl={<LanguagePicker />} />
        <p className="admin-eyebrow">{t("Account activeren", "Hesabı etkinleştirme")}</p>
        <h1 id="activation-title">
          {state === "complete" ? t("Je bent klaar.", "Hazırsınız.") : t("Kies je wachtwoord.", "Parolanızı belirleyin.")}
        </h1>

        {state === "loading" && <p className="welcome-copy" role="status">{t("Uitnodiging controleren…", "Davetiniz kontrol ediliyor…")}</p>}

        {state === "ready" && (
          <form className="activation-form" onSubmit={activate}>
            <label htmlFor="activation-password">{t("Wachtwoord", "Parola")}</label>
            <input
              id="activation-password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={1024}
              required
              value={password}
              onChange={(event) => { setPassword(event.target.value); setFormError(""); }}
            />
            <label htmlFor="activation-confirm-password">{t("Bevestig je wachtwoord", "Parolanızı doğrulayın")}</label>
            <input
              id="activation-confirm-password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={1024}
              required
              value={confirmPassword}
              onChange={(event) => { setConfirmPassword(event.target.value); setFormError(""); }}
            />
            <p className="activation-hint">{t("Gebruik minstens 12 tekens. Je wachtwoord wordt veilig opgeslagen.", "En az 12 karakter kullanın. Parolanız güvenli biçimde saklanır.")}</p>
            {password !== confirmPassword && confirmPassword.length > 0 && (
              <p className="activation-error" role="alert">{t("De wachtwoorden komen niet overeen.", "Parolalar eşleşmiyor.")}</p>
            )}
            {password.length > 0 && [...password].length < 12 && (
              <p className="activation-error" role="alert">{t("Gebruik minstens 12 tekens.", "En az 12 karakter kullanın.")}</p>
            )}
            {formError && <p className="activation-error" role="alert">{formError}</p>}
            <button type="submit" disabled={submitting || password !== confirmPassword || [...password].length < 12}>
              {submitting ? t("Activeren…", "Etkinleştiriliyor…") : t("Account activeren", "Hesabı etkinleştir")}
            </button>
          </form>
        )}

        {state === "complete" && (
          <p className="welcome-copy" role="status">
            {t("Je account is actief. Meld je aan met je e-mailadres en je nieuwe wachtwoord.", "Hesabınız etkin. E-posta adresiniz ve yeni parolanızla oturum açabilirsiniz.")}
          </p>
        )}

        {state !== "loading" && state !== "ready" && state !== "complete" && (
          <p className="activation-error" role="alert">{t(...stateCopy[state])}</p>
        )}

        {state === "ready" && submitting && <p className="welcome-copy" role="status">{t("Je account activeren…", "Hesabınız etkinleştiriliyor…")}</p>}
      </section>
      <footer className="page-footer">{t("Kademe · Gemaakt om te leren", "Kademe · Öğrenmek için tasarlandı")}</footer>
    </main>
  );
}
