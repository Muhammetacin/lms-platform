"use client";

import { LanguagePicker, useInterfaceLanguage } from "@/components/interface-language";
import { interfaceText } from "@/lib/interface-language";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AuthCardHeader } from "@/components/auth-card-header";

type ViewState = "loading" | "ready" | "invalid" | "expired" | "used" | "complete" | "error";

function stateFromError(error: unknown): ViewState {
  if (typeof error !== "string") return "error";
  switch (error) {
    case "invalid_reset": return "invalid";
    case "reset_expired": return "expired";
    case "reset_already_used": return "used";
    default: return "error";
  }
}

const stateCopy: Record<Exclude<ViewState, "loading" | "ready" | "complete">, [string, string]> = {
  invalid: ["Deze herstellink is ongeldig. Vraag een nieuwe aan via Wachtwoord vergeten.", "Bu sıfırlama bağlantısı geçersiz. Parolamı unuttum sayfasından yenisini iste."],
  expired: ["Deze herstellink is verlopen (1 uur geldig). Vraag een nieuwe aan via Wachtwoord vergeten.", "Bu sıfırlama bağlantısının süresi doldu (1 saat geçerli). Parolamı unuttum sayfasından yenisini iste."],
  used: ["Deze herstellink is al gebruikt of vervangen door een nieuwere.", "Bu sıfırlama bağlantısı zaten kullanıldı veya daha yenisiyle değiştirildi."],
  error: ["Je wachtwoord kon niet worden gewijzigd. Probeer het later opnieuw.", "Parolan değiştirilemedi. Daha sonra tekrar dene."],
};

/** LMS-152 (#162): choose a new password with a one-time reset link (token in the URL fragment). */
export default function ResetPasswordForm() {
  const t = interfaceText(useInterfaceLanguage());
  const tokenRef = useRef<string | null>(null);
  const [state, setState] = useState<ViewState>("loading");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    const url = new URL(window.location.href);
    const resetToken = new URLSearchParams(url.hash.slice(1)).get("token");
    window.history.replaceState(null, "", window.location.pathname);
    if (!resetToken) {
      queueMicrotask(() => setState("invalid"));
      return;
    }

    tokenRef.current = resetToken;
    void fetch("/api/auth/password-reset/validate", {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: resetToken }),
    }).then(async (response) => {
      if (response.ok) {
        setState("ready");
        return;
      }
      const body = await response.json().catch(() => null) as { error?: unknown } | null;
      setState(stateFromError(body?.error));
    }).catch(() => setState("error"));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = tokenRef.current;
    if (!token || submitting) return;
    setSubmitting(true);
    setFormError("");
    try {
      const response = await fetch("/api/auth/password-reset/complete", {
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
      <section className="welcome-card activation-card" aria-labelledby="reset-title">
        <AuthCardHeader languageControl={<LanguagePicker />} />
        <p className="admin-eyebrow">{t("Wachtwoord herstellen", "Parola sıfırlama")}</p>
        <h1 id="reset-title">
          {state === "complete" ? t("Je bent klaar.", "Hazırsınız.") : t("Kies een nieuw wachtwoord.", "Yeni bir parola belirle.")}
        </h1>

        {state === "loading" && <p className="welcome-copy" role="status">{t("Link controleren…", "Bağlantı kontrol ediliyor…")}</p>}

        {state === "ready" && (
          <form className="activation-form" onSubmit={submit}>
            <label htmlFor="reset-password">{t("Nieuw wachtwoord", "Yeni parola")}</label>
            <input
              id="reset-password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={1024}
              required
              value={password}
              onChange={(event) => { setPassword(event.target.value); setFormError(""); }}
            />
            <label htmlFor="reset-confirm-password">{t("Bevestig je wachtwoord", "Parolanızı doğrulayın")}</label>
            <input
              id="reset-confirm-password"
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
              {submitting ? t("Opslaan…", "Kaydediliyor…") : t("Wachtwoord opslaan", "Parolayı kaydet")}
            </button>
          </form>
        )}

        {state === "complete" && (
          <p className="welcome-copy" role="status">
            {t("Je wachtwoord is gewijzigd. Overal waar je nog aangemeld was, ben je nu afgemeld. Meld je aan met je nieuwe wachtwoord.", "Parolan değiştirildi. Açık olan tüm oturumların kapatıldı. Yeni parolanla oturum aç.")}
          </p>
        )}

        {state !== "loading" && state !== "ready" && state !== "complete" && (
          <p className="activation-error" role="alert">{t(...stateCopy[state])}</p>
        )}

        {state === "ready" && submitting && <p className="welcome-copy" role="status">{t("Wachtwoord opslaan…", "Parola kaydediliyor…")}</p>}
        {state !== "loading" && state !== "ready" && <a className="auth-link" href={state === "complete" ? "/login" : "/auth/forgot-password"}>{state === "complete" ? t("Naar aanmelden", "Oturum aç") : t("Nieuwe link aanvragen", "Yeni bağlantı iste")}</a>}
      </section>
      <footer className="page-footer">{t("Kademe · Gemaakt om te leren", "Kademe · Öğrenmek için tasarlandı")}</footer>
    </main>
  );
}
