"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";

export default function FirstLoginForm() {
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
      else if (response.status === 429) setError("Wacht een paar minuten voordat je opnieuw een link aanvraagt.");
      else setError("Je kunt tijdelijk geen link aanvragen. Probeer het later opnieuw.");
    } catch {
      setError("Je kunt tijdelijk geen link aanvragen. Probeer het later opnieuw.");
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return (
    <main className="auth-page" lang="nl">
      <section className="auth-card" aria-labelledby="first-login-title">
        <h1 id="first-login-title">Eerste keer aanmelden</h1>
        {sent ? (
          <p role="status">Als je account klaarstaat, ontvang je een e-mail met een link om je wachtwoord te kiezen.</p>
        ) : (
          <form className="auth-form" method="post" action="/api/auth/invitations/request" onSubmit={requestLink}>
            <p>Gebruik het e-mailadres dat je organisatie voor je account heeft opgegeven.</p>
            <label htmlFor="first-login-email">E-mailadres</label>
            <input name="email" id="first-login-email" type="email" autoComplete="email" required disabled={pending} />
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button type="submit" disabled={pending}>{pending ? "Aanvragen…" : "Activatielink aanvragen"}</button>
          </form>
        )}
        <Link className="auth-link" href="/login">Terug naar aanmelden</Link>
      </section>
    </main>
  );
}
