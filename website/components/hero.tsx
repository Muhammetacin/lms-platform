"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";
import { KStatusText } from "@/components/kademe-ui";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import classbookNl from "../images/h-klas.webp";
import classbookTr from "../images/h-klas-tr.webp";
import lessonNl from "../images/h-les.webp";
import lessonTr from "../images/h-les-tr.webp";
import trophiesNl from "../images/h-trofee.webp";
import trophiesTr from "../images/h-trofee-tr.webp";
import type { TourStep } from "./phone/try-it";

export function GoldStar({ size, className }: { size: number; className: string }) {
  return (
    <svg viewBox="45 0 12 12" width={size} height={size} aria-hidden="true" className={className}>
      <path d="M51 0.5L52.53 4.4L56.71 4.65L53.47 7.3L54.53 11.35L51 9.1L47.47 11.35L48.53 7.3L45.29 4.65L49.47 4.4Z" fill="#E8B83A" />
    </svg>
  );
}

/** De eerste blik: drie treden (kademe) met een scherm erop; de gekozen trede is de hoogste. */
export function Hero({ language, onTry }: { language: InterfaceLanguage; onTry(step: TourStep): void }) {
  const t = interfaceText(language);
  const [selected, setSelected] = useState(2);
  const turkish = language === "tr";
  const steps: Array<{ name: string; image: typeof lessonNl; text: string; target: TourStep; link: string }> = [
    { name: t("Les", "Ders"), image: turkish ? lessonTr : lessonNl, text: t("Eén knop en de leerling gaat verder.", "Tek düğme, öğrenci devam eder."), target: "quiz", link: t("Probeer een quiz", "Bir test deneyin") },
    { name: t("Trofeeën", "Kupalar"), image: turkish ? trophiesTr : trophiesNl, text: t("22 trofeeën om te verdienen.", "Kazanılacak 22 kupa."), target: "trophies", link: t("Bekijk de trofeeën", "Kupalara bakın") },
    { name: t("Klasboek", "Sınıf defteri"), image: turkish ? classbookTr : classbookNl, text: t("Eén tik en iedereen is aanwezig.", "Tek dokunuşla herkes derste."), target: "attendance", link: t("Probeer het klasboek", "Sınıf defterini deneyin") },
  ];
  const lowest = selected === 0 ? 1 : 0;
  const columns = steps.map((_, index) => (index === selected ? "minmax(0, 1fr)" : "minmax(62px, .42fr)")).join(" ");

  return (
    <section id="top">
      <div className="l-w l-two l-hero">
        <div className="l-intro">
          <h1 className="l-h1">{t("Het leerplatform voor uw weekendschool.", "Hafta sonu okulunuzun öğrenme platformu.")}</h1>
          <p className="l-lead">{t("Les, aanwezigheid en vooruitgang op één plek. Wisselt een leraar, dan blijven de lessen en het klasboek bewaard.", "Ders, yoklama ve ilerleme tek yerde. Öğretmen değişse de dersler ve sınıf defteri yerinde kalır.")}</p>
          <div className="l-acts">
            <a className="primary-action" href="#demo">{t("Vraag een demo aan", "Demo isteyin")}</a>
            <a className="secondary-action" href="#proberen">{t("Probeer het zelf", "Kendiniz deneyin")}</a>
          </div>
          <ul className="l-checks">
            {[t("Nederlands en Turks", "Hollandaca ve Türkçe"), t("Computer, tablet en telefoon", "Bilgisayar, tablet ve telefon"), t("Klein beginnen met het klasboek", "Sınıf defteriyle küçük bir başlangıç")].map((text) => (
              <li key={text}><KStatusText status="done" icon="check">{text}</KStatusText></li>
            ))}
          </ul>
        </div>
        <div className="l-stair" role="group" aria-label={t("Kies een onderdeel", "Bir bölüm seçin")} style={{ "--l-columns": columns } as CSSProperties}>
          {steps.map((step, index) => (
            <div key={index} className="l-step" data-level={index === selected ? "high" : index === lowest ? "low" : "middle"}>
              {index === selected ? <GoldStar size={44} className="l-star" /> : null}
              <button type="button" className="l-pick" aria-pressed={index === selected} onClick={() => setSelected(index)}>
                <span className="l-tel"><Image src={step.image} alt="" priority /></span>
                <span className="l-top">{step.name}</span>
              </button>
              <div className="l-body">
                {index === selected ? <>
                  <p>{step.text}</p>
                  <a className="secondary-action" href="#proberen" onClick={() => onTry(step.target)}>{step.link}</a>
                </> : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
