"use client";

import { useRef, useState, type FormEvent } from "react";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { KIconTile } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import { defaultLanguage, type Translate } from "../language";
import { contactEmail, demoFormUrl } from "../settings";
import { GoldStar } from "./hero";
import { Section } from "./sections";

type Size = "" | "50" | "150" | "300" | "500" | "501";
type Field = "name" | "school" | "email" | "size";
type Outcome = "open" | "sending" | "sent" | "failed";

const fieldOrder: Field[] = ["name", "school", "email", "size"];

export function DemoSection({ t }: { t: Translate }) {
  return (
    <Section id="demo" tone="green">
      <div className="l-two l-mid">
        <div>
          <GoldStar size={56} className="l-star-form" />
          <h2 className="l-h2">{t("Bekijk Kademe samen met ons.", "Kademe'yi birlikte inceleyelim.")}</h2>
          <p className="l-lead l-mt">{t("In een online demo lopen we alles met u door, in het Nederlands of het Turks. Daarna helpen we uw school van dichtbij op weg.", "Çevrim içi demoda her şeyi Hollandaca veya Türkçe olarak birlikte gözden geçiririz. Ardından okulunuza başlangıçta yakından yardımcı oluruz.")}</p>
        </div>
        <div className="k-card">{demoFormUrl ? <DemoForm t={t} url={demoFormUrl} /> : <DemoContact t={t} />}</div>
      </div>
    </Section>
  );
}

/** Zolang het formulier uitstaat: rechtstreeks mailen, zodat niemand iets invult dat niet verstuurd wordt. */
function DemoContact({ t }: { t: Translate }) {
  return (
    <div className="l-form">
      <h3 className="l-h3">{t("Vraag een demo aan", "Demo isteyin")}</h3>
      <p>{t("Stuur ons een e-mail met de naam van uw school en het aantal leerlingen. We antwoorden om een moment af te spreken.", "Okulunuzun adını ve öğrenci sayısını yazarak bize e-posta gönderin. Uygun bir zaman belirlemek için yanıt veririz.")}</p>
      <a className="primary-action ui-action-with-icon" href={`mailto:${contactEmail}`}><UiIcon name="mail" />{contactEmail}</a>
    </div>
  );
}

function DemoForm({ t, url }: { t: Translate; url: string }) {
  const [errors, setErrors] = useState<ReadonlySet<Field>>(new Set());
  const [size, setSize] = useState<Size>("");
  const [demoLanguage, setDemoLanguage] = useState<string>(defaultLanguage);
  const [outcome, setOutcome] = useState<Outcome>("open");
  const form = useRef<HTMLFormElement>(null);

  const messages: Record<Field, string> = {
    name: t("Vul uw naam in.", "Adınızı yazın."),
    school: t("Vul de naam van de school in.", "Okulun adını yazın."),
    email: t("Vul een geldig e-mailadres in, dan kunnen we antwoorden.", "Yanıt verebilmemiz için geçerli bir e-posta adresi yazın."),
    size: t("Kies het aantal leerlingen.", "Öğrenci sayısını seçin."),
  };

  function clearError(field: Field) {
    if (!errors.has(field)) return;
    setErrors(new Set([...errors].filter((item) => item !== field)));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (outcome === "sending") return;
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    const missing = fieldOrder.filter((field) => (field === "email" ? !/^\S+@\S+\.\S+$/.test(text("email")) : !text(field)));
    setErrors(new Set(missing));
    if (missing[0]) {
      document.getElementById(`demo-${missing[0]}`)?.focus();
      return;
    }
    setOutcome("sending");
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: text("name"), school: text("school"), email: text("email"), phone: text("phone"), size, language: demoLanguage }),
      });
      setOutcome(response.ok ? "sent" : "failed");
    } catch {
      setOutcome("failed");
    }
  }

  function startAgain() {
    form.current?.reset();
    setSize("");
    setDemoLanguage(defaultLanguage);
    setOutcome("open");
  }

  const field = (name: "name" | "school" | "email" | "phone", label: string, type: string, autoComplete: string, optional = false) => {
    const invalid = name !== "phone" && errors.has(name);
    return (
      <div className="form-field">
        <label htmlFor={`demo-${name}`}>{label}{optional ? <span className="l-opt"> {t("(niet verplicht)", "(zorunlu değil)")}</span> : null}</label>
        <input id={`demo-${name}`} name={name} type={type} autoComplete={autoComplete} maxLength={120} aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `demo-${name}-error` : undefined} onInput={() => { if (name !== "phone") clearError(name); }} />
        {invalid ? <FieldError id={`demo-${name}-error`} text={messages[name]} /> : null}
      </div>
    );
  };

  return <>
    {outcome === "sent" ? (
      <div className="l-form" role="status">
        <KIconTile icon="check" tone="success" size={40} />
        <h3 className="l-h3">{t("Bedankt voor uw aanvraag", "Talebiniz için teşekkürler")}</h3>
        <p className="k-muted">{t("We nemen contact met u op om een moment af te spreken.", "Uygun bir zaman belirlemek için sizinle iletişime geçeceğiz.")}</p>
        <button type="button" className="secondary-action ui-action-with-icon" onClick={startAgain}><UiIcon name="previous" />{t("Terug naar het formulier", "Forma dön")}</button>
      </div>
    ) : null}
    <form className="l-form" ref={form} noValidate onSubmit={submit} hidden={outcome === "sent"}>
      {field("name", t("Uw naam", "Adınız"), "text", "name")}
      {field("school", t("Naam van de school", "Okulun adı"), "text", "organization")}
      {field("email", t("E-mailadres", "E-posta adresi"), "email", "email")}
      {field("phone", t("Telefoon of WhatsApp", "Telefon veya WhatsApp"), "tel", "tel", true)}
      <div className="l-pair">
        <div className="form-field">
          <span className="l-label" id="demo-size-label">{t("Aantal leerlingen", "Öğrenci sayısı")}</span>
          <CourseBuilderSelect<Size> id="demo-size" labelId="demo-size-label" name="size" value={size}
            describedBy={errors.has("size") ? "demo-size-error" : undefined} invalid={errors.has("size")}
            onValueChange={(value) => { setSize(value); if (value) clearError("size"); }}
            options={[
              { value: "", label: t("Kies het aantal", "Sayıyı seçin") }, { value: "50", label: t("Tot 50", "50'ye kadar") }, { value: "150", label: t("51 tot 150", "51-150") },
              { value: "300", label: t("151 tot 300", "151-300") }, { value: "500", label: t("301 tot 500", "301-500") }, { value: "501", label: t("Meer dan 500", "500'den fazla") },
            ]} />
          {errors.has("size") ? <FieldError id="demo-size-error" text={messages.size} /> : null}
        </div>
        <div className="form-field">
          <span className="l-label" id="demo-language-label">{t("Taal van de demo", "Demonun dili")}</span>
          <CourseBuilderSelect id="demo-language" labelId="demo-language-label" name="language" value={demoLanguage} onValueChange={setDemoLanguage}
            options={[{ value: "tr", label: t("Turks", "Türkçe") }, { value: "nl", label: t("Nederlands", "Hollandaca") }]} />
        </div>
      </div>
      <button type="submit" className="primary-action ui-action-with-icon" aria-disabled={outcome === "sending" || undefined}>
        <UiIcon name="mail" />{outcome === "sending" ? t("Bezig met versturen", "Gönderiliyor") : t("Vraag een demo aan", "Demo isteyin")}
      </button>
      {outcome === "failed" ? <p className="field-error" role="alert"><UiIcon name="alert" /><span>{t("Versturen is niet gelukt. Uw gegevens staan er nog; probeer het opnieuw.", "Gönderilemedi. Bilgileriniz duruyor; lütfen tekrar deneyin.")}</span></p> : null}
      <p className="form-hint">{t("We gebruiken deze gegevens alleen om uw aanvraag te beantwoorden.", "Bu bilgileri yalnızca talebinizi yanıtlamak için kullanırız.")}</p>
      <FormPrivacy t={t} />
    </form>
  </>;
}

/** Privacytekst bij het formulier; een mens moet die nakijken vóór het formulier aangaat (docs/website.md). */
function FormPrivacy({ t }: { t: Translate }) {
  return (
    <details className="l-form-privacy">
      <summary>{t("Wat gebeurt er met uw gegevens?", "Bilgilerinize ne olur?")}<span className="picker-chevron" aria-hidden="true" /></summary>
      <ul>
        <li>{t("We krijgen wat u hier invult per e-mail en gebruiken het om te antwoorden en de demo te plannen.", "Buraya yazdıklarınız bize e-postayla gelir; yanıt vermek ve demoyu planlamak için kullanırız.")}</li>
        <li>{t("De e-mail wordt bezorgd door Brevo, een Frans bedrijf. We geven uw gegevens niet aan anderen voor reclame.", "E-postayı Fransız şirketi Brevo iletir. Bilgilerinizi reklam için başkalarına vermeyiz.")}</li>
        <li>{t("U kunt altijd vragen welke gegevens we van u hebben en ze laten verbeteren of wissen.", "Hangi bilgilerinizin bizde olduğunu her zaman sorabilir, düzeltilmesini veya silinmesini isteyebilirsiniz.")} <a href={`mailto:${contactEmail}`}>{contactEmail}</a></li>
        <li>{t("Bent u niet tevreden, dan kunt u een klacht indienen bij de privacytoezichthouder van uw land.", "Memnun kalmazsanız ülkenizin veri koruma kurumuna şikâyette bulunabilirsiniz.")}</li>
      </ul>
    </details>
  );
}

function FieldError({ id, text }: { id: string; text: string }) {
  return <p className="field-error" id={id}><UiIcon name="alert" /><span>{text}</span></p>;
}
