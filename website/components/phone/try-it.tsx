"use client";

import { useState } from "react";
import { KChip } from "@/components/kademe-ui";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { Section, SectionHeading } from "../sections";
import { Brand } from "../site-header";
import { AiScreen } from "./ai";
import { AttendanceForm, AttendanceSaved } from "./attendance";
import { emptyMarks, parentOf, pupils, type Mark } from "./class";
import { ParentScreen } from "./parent";
import { emptyQuiz, QuizScreen } from "./quiz";
import { RankingScreen } from "./ranking";
import { ReportScreen } from "./report";
import { TrophyScreen } from "./trophies";

export type TourStep = "attendance" | "parent" | "quiz" | "ranking" | "trophies" | "report" | "ai";

/** De telefoon waarin een bezoeker Kademe zelf probeert. Alles blijft in het geheugen van de pagina. */
export function TryIt({ language, step, onStepChange }: { language: InterfaceLanguage; step: TourStep; onStepChange(step: TourStep): void }) {
  const t = interfaceText(language);
  const [marks, setMarks] = useState<Mark[]>(emptyMarks);
  const [saved, setSaved] = useState<Mark[] | null>(null);
  const [editing, setEditing] = useState(true);
  const [quiz, setQuiz] = useState(emptyQuiz);
  const [bestQuiz, setBestQuiz] = useState<number | null>(null);

  const tour: Array<{ id: TourStep; name: string; who: string; icon: UiIconName; text: string }> = [
    { id: "attendance", name: t("Klasboek", "Sınıf defteri"), who: t("Leraar", "Öğretmen"), icon: "calendar", text: t("Zet iedereen met één tik op aanwezig en pas daarna alleen de uitzonderingen aan. Kies bij Emre eens \"Te laat\" en schrijf er iets bij.", "Tek dokunuşla herkesi derste gösterin, sonra yalnızca istisnaları değiştirin. Emre için \"Geç kaldı\" seçip bir not yazmayı deneyin.") },
    { id: "parent", name: t("Klasboek thuis", "Evde sınıf defteri"), who: t("Ouder", "Veli"), icon: "home", text: t("Ouders kijken mee via het account van hun kind, in het Nederlands of het Turks. Wat u bij Emre invult, staat hier.", "Veliler çocuklarının hesabından Hollandaca veya Türkçe takip eder. Emre için ne yazarsanız burada görünür.") },
    { id: "quiz", name: t("Quiz", "Test"), who: t("Leerling", "Öğrenci"), icon: "quiz", text: t("Eén vraag per scherm. Antwoorden blijven bewaard als het internet even wegvalt.", "Her ekranda bir soru. İnternet kısa süre kesilse de cevaplar korunur.") },
    { id: "ranking", name: t("Scorebord", "Liderlik tablosu"), who: t("Leerling", "Öğrenci"), icon: "trophy", text: t("Elke week een nieuwe kans, alleen binnen de eigen klas. Aanwezigheid telt niet mee, dus een gemiste les kost geen plaats.", "Her hafta yeni bir şans, yalnızca kendi sınıfında. Yoklama sayılmaz, yani kaçırılan bir ders sıra kaybettirmez.") },
    { id: "trophies", name: t("Trofeeën", "Kupalar"), who: t("Leerling", "Öğrenci"), icon: "award", text: t("22 trofeeën in brons, zilver, goud en platina. Voor wie elke week een stap zet.", "Bronz, gümüş, altın ve platin olmak üzere 22 kupa. Her hafta bir adım atanlar için.") },
    { id: "report", name: t("Rapport", "Rapor"), who: t("Directeur", "Müdür"), icon: "reports", text: t("Kies een periode en zie per cursus hoeveel leerlingen bezig of klaar zijn.", "Bir dönem seçin; her kursta kaç öğrencinin devam ettiğini veya bitirdiğini görün.") },
    { id: "ai", name: t("Lesmateriaal met AI", "Yapay zekâyla ders malzemesi"), who: t("Leraar", "Öğretmen"), icon: "sparkle", text: t("Naar keuze. De AI doet een voorstel uit uw eigen les, de leraar beslist. Alles kan ook met de hand.", "İsteğe bağlı. Yapay zekâ kendi dersinizden bir öneri hazırlar, kararı öğretmen verir. Her şey elle de yapılabilir.") },
  ];
  const current = tour.find((item) => item.id === step)!;
  const childMark = saved?.[pupils.indexOf(parentOf)];

  const screens: Record<TourStep, () => React.ReactNode> = {
    attendance: () => (saved && !editing
      ? <AttendanceSaved marks={saved} language={language} onEdit={() => setEditing(true)} onShowParent={() => onStepChange("parent")} />
      : null),
    parent: () => <ParentScreen mark={childMark} t={t} />,
    quiz: () => <QuizScreen state={quiz} onChange={setQuiz} best={bestQuiz} onBest={setBestQuiz} language={language} onShowRanking={() => onStepChange("ranking")} />,
    ranking: () => <RankingScreen best={bestQuiz} language={language} />,
    trophies: () => <TrophyScreen language={language} />,
    report: () => <ReportScreen language={language} />,
    ai: () => <AiScreen t={t} />,
  };
  const screen = screens[step]();

  return (
    <Section id="proberen" tone="white">
      <SectionHeading title={t("Neem Kademe even in de hand.", "Kademe'yi elinize alın.")} lead={t("Kies een onderdeel en probeer het in de telefoon. U ziet de schermen van Kademe, met verzonnen namen. Niets wordt opgeslagen.", "Bir bölüm seçin ve telefonda deneyin. Kademe'nin ekranlarını uydurma isimlerle görürsünüz. Hiçbir şey kaydedilmez.")} />
      <div className="l-two l-tour">
        <div className="l-choice">
          <fieldset className="l-field">
            <legend className="k-visually-hidden">{t("Kies een onderdeel om te proberen", "Denemek için bir bölüm seçin")}</legend>
            <div className="ai-workplace-tiles">
              {tour.map((item) => (
                <label className="ai-workplace-tile" data-selected={item.id === step || undefined} key={item.id}>
                  <input type="radio" name="tour" checked={item.id === step} onChange={() => onStepChange(item.id)} />
                  <UiIcon name={item.icon} />
                  <span className="ai-workplace-tile-title">{item.name}</span>
                  <span className="ai-workplace-tile-text">{item.id === step ? item.text : item.who}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="l-said">{current.text}</p>
        </div>
        <div className="l-phone app">
          <div className="l-phead"><span className="admin-brand"><Brand /></span><KChip icon="person">{current.who}</KChip></div>
          {screen ? <div className="l-screen" key={step} tabIndex={0} role="region" aria-label={current.name}>{screen}</div> : (
            <AttendanceForm marks={marks} onChange={setMarks} language={language} onSave={() => { setSaved(marks); setEditing(false); }} />
          )}
        </div>
      </div>
    </Section>
  );
}
