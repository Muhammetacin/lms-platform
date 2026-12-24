"use client";

import { useState } from "react";
import { initialsFor, medalGradeName, type MedalGrade } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { PhoneHeader } from "./phone-parts";

type Period = "week" | "month" | "all";

const self = "Yusuf Demir";
const podium: Array<{ name: string; grade: MedalGrade }> = [
  { name: "Emre Aydın", grade: "gold" }, { name: "Ela Polat", grade: "silver" }, { name: "Defne Erdoğan", grade: "bronze" },
];
const points: Record<Period, { podium: [number, number, number]; others: Record<string, number> }> = {
  week: { podium: [64, 52, 41], others: { "Zehra Koç": 30, [self]: 26, "Kerem Yalçın": 14 } },
  month: { podium: [210, 168, 139], others: { "Zehra Koç": 118, [self]: 114, "Kerem Yalçın": 62 } },
  all: { podium: [728, 530, 421], others: { "Zehra Koç": 220, [self]: 216, "Kerem Yalçın": 163 } },
};

/** Zoals in de app: 2 XP per goed antwoord, alleen de beste poging telt. */
export const quizXp = (best: number | null) => 2 * (best ?? 0);

function ranked(period: Period, best: number | null) {
  return Object.entries(points[period].others)
    .map(([name, xp]) => ({ name, xp: name === self ? xp + quizXp(best) : xp }))
    .sort((a, b) => b.xp - a.xp)
    .map((row, index) => ({ ...row, place: podium.length + 1 + index }));
}

export const rankAfterQuiz = (best: number | null) => ranked("week", best).find((row) => row.name === self)!.place;

export function RankingScreen({ best, language }: { best: number | null; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const [period, setPeriod] = useState<Period>("week");
  const rows = ranked(period, best);
  const xp = quizXp(best);
  const periods: Array<{ id: Period; name: string; range: string }> = [
    { id: "week", name: t("Deze week", "Bu hafta"), range: t("XP van deze week · zonder XP voor aanwezigheid", "Bu haftanın XP'si · derse katılım XP'si hariç") },
    { id: "month", name: t("Deze maand", "Bu ay"), range: t("XP van deze maand · zonder XP voor aanwezigheid", "Bu ayın XP'si · derse katılım XP'si hariç") },
    { id: "all", name: t("Altijd", "Tüm zamanlar"), range: t("Alle XP sinds je begon · zonder XP voor aanwezigheid", "Başladığından beri tüm XP · derse katılım XP'si hariç") },
  ];

  function gap(index: number) {
    const above = index === 0 ? points[period].podium[2] : rows[index - 1]!.xp;
    const row = rows[index]!;
    return t(`nog ${above - row.xp} XP tot plaats ${row.place - 1}`, `${row.place - 1}. sıraya ${above - row.xp} XP kaldı`);
  }

  return (
    <div className="learner-main">
      <div className="learner-ranking-page">
        <PhoneHeader eyebrow={t("Prestaties", "Başarılar")} title={t("Scorebord", "Liderlik tablosu")} description={t("Groep 3-4", "Grup 3-4")} actions={
          <div className="ranking-segment" role="group" aria-label={t("Periode", "Dönem")}>
            {periods.map(({ id, name }) => (
              <button type="button" key={id} aria-pressed={period === id} onClick={() => setPeriod(id)}>{period === id ? <UiIcon name="check" /> : null}{name}</button>
            ))}
          </div>
        } />
        <p className="ranking-range">{periods.find(({ id }) => id === period)!.range}</p>
        <div className="ranking-layout">
          <div className="ranking-main">
            <ol className="ranking-podium" aria-label={t("Podium", "Kürsü")}>
              {podium.map(({ name, grade }, index) => (
                <li data-place={index + 1} key={name}>
                  <span className="learner-avatar" aria-hidden="true">{initialsFor(name)}</span>
                  <span className="ranking-podium-name">{name}</span>
                  <span className="ranking-podium-xp">{points[period].podium[index]} XP</span>
                  <span className="ranking-podium-block" data-grade={grade}><strong>{t(`${index + 1}e`, `${index + 1}.`)}</strong><span>{medalGradeName(grade, language)}</span></span>
                </li>
              ))}
            </ol>
            <div className="learner-ranking">
              <table aria-label={t("Scorebord", "Liderlik tablosu")}>
                <thead><tr>
                  <th scope="col" className="ranking-place">{t("Plaats", "Sıra")}</th>
                  <th scope="col" className="ranking-identity">{t("Leerling", "Öğrenci")}</th>
                  <th scope="col" className="ranking-count ranking-combined">XP</th>
                </tr></thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr data-own={row.name === self || undefined} key={row.name}>
                      <td className="ranking-place">{row.place}</td>
                      <th scope="row" className="ranking-identity">
                        <span className="ranking-person"><span className="ranking-person-text">
                          <span className="ranking-person-name"><span>{row.name}</span>{row.name === self ? <span className="ranking-you">{t("Jij", "Sen")}</span> : null}</span>
                          {row.name === self ? <span className="ranking-ahead">{gap(index)}</span> : null}
                        </span></span>
                      </th>
                      <td className="ranking-count ranking-combined">{row.xp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="k-note" data-tone="info"><UiIcon name="info" /><span>{best === null
              ? t("Maak de quiz en kijk of Yusuf een plaats stijgt.", "Testi yapın, Yusuf bir sıra yükselecek mi görün.")
              : t(`De quiz gaf Yusuf ${xp} XP.`, `Test Yusuf'a ${xp} XP kazandırdı.`)}</span></p>
          </div>
        </div>
      </div>
    </div>
  );
}
