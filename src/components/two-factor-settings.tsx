"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useInterfaceLanguage } from "@/components/interface-language";
import "./two-factor-settings.css";
import { UiIcon } from "@/components/ui-icon";
import { interfaceText } from "@/lib/interface-language";

type Setup = { secret: string; qr: string[] };

/** The QR code as one path of 1x1 squares, dark on white in every theme so a camera always reads it. */
function QrCode({ rows, label }: { rows: string[]; label: string }) {
  const margin = 4;
  const size = rows.length + margin * 2;
  const path = rows.flatMap((row, y) => [...row].map((cell, x) => cell === "1" ? `M${x + margin} ${y + margin}h1v1h-1z` : "")).join("");
  return (
    <svg className="security-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" /><path d={path} fill="#000" />
    </svg>
  );
}

/** LMS-189 (#268): aanzetten in drie stappen (wachtwoord, code scannen, reservecodes bewaren) of uitzetten. */
export function TwoFactorSettings({ enabledOn, recoveryCodesLeft, doneHref }: {
  enabledOn: string | null; recoveryCodesLeft: number;
  /** v2.0.35: verplicht instellen vóór je verder kunt; na het bewaren van de codes ga je hierheen. */
  doneHref?: string;
}) {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const step = codes ? "codes" : setup ? "scan" : enabledOn ? "on" : "off";
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current !== step) heading.current?.focus();
    previousStep.current = step;
  }, [step]);

  function message(code: unknown) {
    if (code === "invalid_password") return t("Dat wachtwoord klopt niet.", "Parola yanlış.");
    if (code === "invalid_code") return t("Die code klopt niet of is al gebruikt. Wacht op de volgende code en probeer opnieuw.", "Kod yanlış veya daha önce kullanıldı. Bir sonraki kodu bekleyip tekrar dene.");
    if (code === "rate_limited") return t("Te veel pogingen. Probeer het over enkele minuten opnieuw.", "Çok fazla deneme. Birkaç dakika sonra tekrar dene.");
    return t("Dat lukte niet. Probeer het opnieuw.", "Olmadı. Tekrar dene.");
  }

  async function send(event: FormEvent<HTMLFormElement>, action: "start" | "confirm" | "disable") {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/auth/two-factor", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ action, ...Object.fromEntries(values) }),
      });
      const body = await response.json().catch(() => ({})) as Record<string, unknown>;
      if (response.status === 401) { router.replace("/login"); return; }
      if (!response.ok) { setError(message(body.error)); return; }
      form.reset();
      if (action === "start") setSetup(body as unknown as Setup);
      else if (action === "confirm") { setSetup(null); setCodes(body.recoveryCodes as string[]); }
      else router.refresh();
    } catch {
      setError(t("De server is niet bereikbaar. Probeer opnieuw.", "Sunucuya ulaşılamıyor. Tekrar dene."));
    } finally {
      setPending(false);
    }
  }

  const errorLine = error ? <p className="error-message" role="alert">{error}</p> : null;
  const passwordField = (
    <div className="form-field">
      <label htmlFor="security-password">{t("Je wachtwoord", "Parolan")}</label>
      <input id="security-password" name="password" type="password" autoComplete="current-password" required />
    </div>
  );
  const codeField = (label: string) => (
    <div className="form-field">
      <label htmlFor="security-code">{label}</label>
      <input id="security-code" name="code" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} required maxLength={40} />
    </div>
  );

  if (step === "codes") {
    return (
      <section className="k-card security-card" aria-labelledby="security-title">
        <h2 id="security-title" ref={heading} tabIndex={-1}>{t("Gelukt. Bewaar nu je reservecodes", "Tamam. Şimdi yedek kodlarını sakla")}</h2>
        <p>{t("Is je telefoon kwijt of stuk, dan kom je met een van deze codes toch binnen. Elke code werkt één keer. Je ziet ze alleen nu: schrijf ze op of zet ze in je wachtwoordbeheerder.",
          "Telefonun kaybolur veya bozulursa bu kodlardan biriyle yine giriş yapabilirsin. Her kod bir kez çalışır. Onları yalnızca şimdi görüyorsun: bir yere yaz veya parola yöneticine kaydet.")}</p>
        <ul className="security-codes">{codes!.map((code) => <li key={code}><code>{code}</code></li>)}</ul>
        <button type="button" className="primary-action" onClick={() => { if (doneHref) router.replace(doneHref); else setCodes(null); router.refresh(); }}>{t("Ik heb ze bewaard", "Kaydettim")}</button>
      </section>
    );
  }

  if (step === "scan") {
    return (
      <section className="k-card security-card" aria-labelledby="security-title">
        <h2 id="security-title" ref={heading} tabIndex={-1}>{t("Scan de code met je telefoon", "Kodu telefonunla tara")}</h2>
        <p>{t("Open een app voor aanmeldcodes, zoals Google Authenticator, Microsoft Authenticator of Wachtwoorden op je iPhone. Kies daar een account toevoegen en scan deze code.",
          "Google Authenticator, Microsoft Authenticator veya iPhone'daki Parolalar gibi bir doğrulama uygulaması aç. Hesap eklemeyi seç ve bu kodu tara.")}</p>
        <QrCode rows={setup!.qr} label={t("QR-code voor je app", "Uygulaman için QR kodu")} />
        <p>{t("Lukt scannen niet? Typ deze sleutel in de app:", "Tarama olmuyor mu? Uygulamaya bu anahtarı yaz:")} <code className="security-secret">{setup!.secret.match(/.{1,4}/g)!.join(" ")}</code></p>
        <form className="security-form" onSubmit={(event) => send(event, "confirm")}>
          {codeField(t("De 6 cijfers uit de app", "Uygulamadaki 6 rakam"))}
          {errorLine}
          <div className="security-actions">
            <button type="submit" className="primary-action" disabled={pending}>{t("Aanzetten", "Etkinleştir")}</button>
            <button type="button" className="secondary-action" disabled={pending} onClick={() => { setSetup(null); setError(""); }}>{t("Annuleren", "Vazgeç")}</button>
          </div>
        </form>
      </section>
    );
  }

  if (step === "on") {
    return (
      <section className="k-card security-card" aria-labelledby="security-title">
        <h2 id="security-title" ref={heading} tabIndex={-1}><UiIcon name="checkCircle" />{t("Tweestapslogin staat aan", "İki adımlı giriş açık")}</h2>
        <p>{t(`Aan sinds ${enabledOn}. Je hebt nog ${recoveryCodesLeft} reservecodes.`, `${enabledOn} tarihinden beri açık. ${recoveryCodesLeft} yedek kodun kaldı.`)}</p>
        {recoveryCodesLeft < 3 ? (
          <p className="k-note" data-tone="warning"><UiIcon name="alert" /><span>{t("Je reservecodes raken op. Zet de tweestapslogin uit en weer aan voor nieuwe.", "Yedek kodların azalıyor. Yenileri için iki adımlı girişi kapatıp tekrar aç.")}</span></p>
        ) : null}
        <details className="security-disable">
          <summary>{t("Uitzetten of een andere telefoon instellen", "Kapat veya başka bir telefon ayarla")}</summary>
          <p>{t("Bij een nieuwe telefoon: eerst uitzetten, dan opnieuw aanzetten met de nieuwe telefoon.", "Yeni telefonda: önce kapat, sonra yeni telefonla tekrar aç.")}</p>
          <form className="security-form" onSubmit={(event) => send(event, "disable")}>
            {passwordField}
            {codeField(t("Code uit de app of een reservecode", "Uygulamadaki kod veya yedek kod"))}
            {errorLine}
            <button type="submit" className="secondary-action" disabled={pending}>{t("Tweestapslogin uitzetten", "İki adımlı girişi kapat")}</button>
          </form>
        </details>
      </section>
    );
  }

  return (
    <section className="k-card security-card" aria-labelledby="security-title">
      <h2 id="security-title" ref={heading} tabIndex={-1}>{t("Tweestapslogin staat uit", "İki adımlı giriş kapalı")}</h2>
      <p>{t("Je hebt je telefoon nodig; het duurt twee minuten. Andere toestellen waarop je bent aangemeld, worden afgemeld.",
        "Telefonuna ihtiyacın var; iki dakika sürer. Giriş yaptığın diğer cihazlarda oturumun kapanır.")}</p>
      <form className="security-form" onSubmit={(event) => send(event, "start")}>
        {passwordField}
        {errorLine}
        <button type="submit" className="primary-action" disabled={pending}>{t("Beginnen", "Başla")}</button>
      </form>
    </section>
  );
}
