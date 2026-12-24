"use client";

import { useState } from "react";
import { InterfaceLanguageContext } from "@/components/interface-language-context";
import { interfaceLocale, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { languagePaths, pageTitle } from "../language";
import { DemoSection } from "./demo-form";
import { Hero } from "./hero";
import { Audience, Director, Footer, Privacy, Questions, Start } from "./sections";
import { SiteHeader } from "./site-header";
import { TryIt, type TourStep } from "./phone/try-it";

export function LandingPage({ initialLanguage }: { initialLanguage: InterfaceLanguage }) {
  const [language, setLanguage] = useState(initialLanguage);
  const [step, setStep] = useState<TourStep>("attendance");
  const t = interfaceText(language);

  /** Wisselt zonder de pagina opnieuw te laden: wat de bezoeker al invulde, blijft staan. */
  function changeLanguage(next: InterfaceLanguage) {
    setLanguage(next);
    document.documentElement.lang = interfaceLocale(next);
    document.title = pageTitle(next);
    window.history.replaceState(null, "", languagePaths[next] + window.location.hash);
  }

  return (
    <InterfaceLanguageContext.Provider value={language}>
      <SiteHeader language={language} onLanguageChange={changeLanguage} />
      <main>
        <Hero language={language} onTry={setStep} />
        <TryIt language={language} step={step} onStepChange={setStep} />
        <Director language={language} />
        <Start t={t} />
        <Audience t={t} />
        <Privacy t={t} />
        <Questions t={t} />
        <DemoSection t={t} />
      </main>
      <Footer t={t} />
    </InterfaceLanguageContext.Provider>
  );
}
