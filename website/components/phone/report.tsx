"use client";

import { useState } from "react";
import { KDataList, KIconTile, KProgressBar, KStatTile } from "@/components/kademe-ui";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { percent } from "../../language";
import { PhoneHeader } from "./phone-parts";

type Period = "month" | "year";

const totals = { month: { active: 21, lessons: 53, score: 81, awards: 21 }, year: { active: 23, lessons: 312, score: 79, awards: 96 } };
const learners = 24;

export function ReportStats({ period, language }: { period: Period; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const value = totals[period];
  const when = period === "month" ? t("deze maand", "bu ay") : t("dit schooljaar", "bu öğretim yılı");
  return <>
    <KStatTile visual={<KIconTile icon="employees" size={40} />} value={value.active} label={t("Actieve leerlingen", "Aktif öğrenciler")} hint={`${t(`van ${learners}`, `${learners} öğrenciden`)} · ${when}`} />
    <KStatTile visual={<KIconTile icon="checkCircle" tone="success" size={40} />} value={value.lessons} label={t("Lessen afgerond", "Tamamlanan dersler")} hint={when} />
    <KStatTile visual={<KIconTile icon="quiz" tone="accent" size={40} />} value={percent(value.score, language)} label={t("Gem. quizscore", "Ort. test puanı")} hint={when} />
    <KStatTile visual={<KIconTile icon="award" tone="accent" size={40} />} value={value.awards} label={t("Beloningen", "Ödüller")} hint={when} />
  </>;
}

export function WeekChart({ language }: { language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const weeks = [
    { lessons: 34, label: t("16 nov", "16 Kas") }, { lessons: 29, label: t("23 nov", "23 Kas") }, { lessons: 30, label: t("30 nov", "30 Kas") },
    { lessons: 19, label: t("7 dec", "7 Ara") }, { lessons: 6, label: t("14 dec", "14 Ara") },
  ];
  const highest = Math.max(...weeks.map((week) => week.lessons));
  return (
    <section className="k-card report-chart-card">
      <h3 className="as-h2">{t("Afgeronde lessen per week", "Haftalık tamamlanan dersler")}</h3>
      <p className="k-muted">{t("Laatste 5 weken · alle klassen", "Son 5 hafta · tüm sınıflar")}</p>
      <div className="report-chart" role="img" aria-label={`${t("Afgeronde lessen per week", "Haftalık tamamlanan dersler")}: ${weeks.map((week) => `${week.label}: ${week.lessons}`).join(", ")}`}>
        {weeks.map((week) => (
          <div className="report-chart-column" aria-hidden="true" key={week.label}>
            <span className="report-chart-value">{week.lessons}</span>
            <span className="report-chart-bar" style={{ height: `${Math.round((week.lessons / highest) * 100)}%` }} />
            <span className="report-chart-label">{week.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function ReportScreen({ language }: { language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const [period, setPeriod] = useState<Period>("month");
  const courses = [
    { name: t("Geschiedenis en cultuur", "Tarih ve kültür"), assigned: 15, progress: 72, busy: 10, done: 5, score: 89 },
    { name: t("Nederlands en begrijpend lezen", "Hollandaca ve okuduğunu anlama"), assigned: 12, progress: 77, busy: 7, done: 5, score: 82 },
    { name: t("Rekenen en wiskunde", "Matematik"), assigned: 18, progress: 69, busy: 13, done: 5, score: 83 },
    { name: t("Turkse taal", "Türkçe"), assigned: 24, progress: 66, busy: 20, done: 4, score: 84 },
  ];
  return (
    <div className="admin-main">
      <div className="admin-page k-admin-page reports-page">
        <PhoneHeader eyebrow={t("Mijn school", "Okulum")} title={t("Rapportage", "Raporlar")} description={t("Hoe gaat het met leren in uw school?", "Okulunuzda öğrenme nasıl gidiyor?")} />
        <div className="report-period" role="group" aria-label={t("Periode", "Dönem")}>
          {(["month", "year"] as const).map((value) => (
            <button type="button" className="k-filter-button" key={value} aria-pressed={period === value} onClick={() => setPeriod(value)}>{value === "month" ? t("Deze maand", "Bu ay") : t("Dit schooljaar", "Bu öğretim yılı")}</button>
          ))}
        </div>
        <section className="k-stat-row report-stats" aria-label={t("Samenvatting", "Özet")}><ReportStats period={period} language={language} /></section>
        <section className="report-courses">
          <h4 className="as-h2">{t("Per cursus", "Kursa göre")}</h4>
          <KDataList caption={t("Voortgang per cursus", "Kursa göre ilerleme")}
            columns={[
              { key: "course", label: t("Cursus", "Kurs"), hideLabelOnPhone: true }, { key: "assigned", label: t("Leerlingen", "Öğrenciler") }, { key: "progress", label: t("Gem. voortgang", "Ort. ilerleme") },
              { key: "inProgress", label: t("Bezig", "Devam ediyor") }, { key: "completed", label: t("Afgerond", "Tamamlandı") }, { key: "quiz", label: t("Quizscore", "Test puanı") },
            ]}
            rows={courses.map((course) => ({
              key: course.name,
              cells: {
                course: <span className="report-course">{course.name}</span>,
                assigned: course.assigned,
                progress: <KProgressBar done={course.progress} total={100} label={course.name} text={percent(course.progress, language)} language={language} />,
                inProgress: course.busy,
                completed: course.done,
                quiz: <span className="report-quiz"><strong>{percent(course.score, language)}</strong></span>,
              },
            }))} />
        </section>
      </div>
    </div>
  );
}
