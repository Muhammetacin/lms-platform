import Link from "next/link";
import { KStatusText, type KStatus } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import type { ClassAttendanceStatus } from "@/generated/prisma/enums";
import { classAttendanceStatuses, dateFromIso, type LearnerClassSession } from "@/lib/classbook-core";
import { interfaceLocale, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";

/*
 * Kademe 2.0 (v1.4.18, #214): gedeelde stukken van het klasboek voor leraar en leerling:
 * de WeekNavigator op één rij, de dagtegel, en de aanwezigheid als icoon + woord.
 */

export const attendanceStatusKind: Record<ClassAttendanceStatus, KStatus> = {
  PRESENT: "done", LATE: "waiting", EXCUSED: "info", ABSENT: "error",
};

export const attendanceStatusIcon = { PRESENT: "check", LATE: "clock", EXCUSED: "info", ABSENT: "close" } as const;

/** Korte vorm voor tellers in een zin: "15 aanwezig · 1 te laat". */
export function attendanceShortLabel(status: ClassAttendanceStatus, language: InterfaceLanguage) {
  const t = interfaceText(language);
  return {
    PRESENT: t("aanwezig", "derste"),
    LATE: t("te laat", "geç kaldı"),
    EXCUSED: t("gewettigd", "izinli"),
    ABSENT: t("ongewettigd", "izinsiz"),
  }[status];
}

function capitalize(text: string, language: InterfaceLanguage) {
  return text.charAt(0).toLocaleUpperCase(interfaceLocale(language)) + text.slice(1);
}

/** "Woensdag 16 december". */
export function classbookDay(date: string, language: InterfaceLanguage) {
  return capitalize(new Intl.DateTimeFormat(interfaceLocale(language), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
    .format(dateFromIso(date)), language);
}

/** "zaterdag" (voor "Kan vanaf zaterdag"). */
export function classbookWeekday(date: string, language: InterfaceLanguage) {
  return new Intl.DateTimeFormat(interfaceLocale(language), { weekday: "long", timeZone: "UTC" }).format(dateFromIso(date));
}

/** "14 – 20 december" (het jaar alleen als de week over de jaargrens loopt). */
export function classbookWeekRange(start: string, end: string, language: InterfaceLanguage) {
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  const format = new Intl.DateTimeFormat(interfaceLocale(language), sameYear
    ? { day: "numeric", month: "long", timeZone: "UTC" }
    : { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return format.formatRange(dateFromIso(start), dateFromIso(end));
}

/** Brengt de leerling van het huiswerk naar de module (lesweek) in de cursus. */
export function ClassbookHomeworkLink({ module, language }: { module: LearnerClassSession["homeworkModule"]; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  return module && (
    <Link className="secondary-action ui-action-with-icon classbook-homework-link" prefetch={false}
      href={`/learn/courses/${module.courseId}?module=${module.id}#module-${module.id}`}>
      {t(`Open module: ${module.title}`, `Modülü aç: ${module.title}`)}<UiIcon name="arrow" />
    </Link>
  );
}

/** WeekNavigator: vorige (44x44), de week met kalendericoon als kop, volgende (44x44). Ook op 320px op één rij. */
export function ClassbookWeekNav({ start, end, previousHref, nextHref, thisWeekHref, language }: {
  start: string;
  end: string;
  previousHref: string | null;
  nextHref: string | null;
  /** Alleen als de getoonde week niet deze week is. */
  thisWeekHref?: string | null;
  language: InterfaceLanguage;
}) {
  const t = interfaceText(language);
  return (
    <nav className="classbook-weeknav" aria-label={t("Week kiezen", "Hafta seç")}>
      <div className="classbook-weeknav-row">
        {previousHref ? (
          <Link className="classbook-weeknav-step" href={previousHref} aria-label={t("Vorige week", "Önceki hafta")} title={t("Vorige week", "Önceki hafta")}>
            <UiIcon name="previous" />
          </Link>
        ) : <span className="classbook-weeknav-step" aria-hidden="true" />}
        <h2 className="classbook-weeknav-label" aria-live="polite">
          <UiIcon name="calendar" />{classbookWeekRange(start, end, language)}
        </h2>
        {nextHref ? (
          <Link className="classbook-weeknav-step" href={nextHref} aria-label={t("Volgende week", "Sonraki hafta")} title={t("Volgende week", "Sonraki hafta")}>
            <UiIcon name="next" />
          </Link>
        ) : <span className="classbook-weeknav-step" aria-hidden="true" />}
      </div>
      {thisWeekHref ? <Link className="classbook-weeknav-today" href={thisWeekHref}>{t("Deze week", "Bu hafta")}</Link> : null}
    </nav>
  );
}

/** Dagtegel van 56px: weekdag kort + dagnummer. Vandaag is gevuld. */
export function ClassbookDayTile({ date, today, language }: { date: string; today: string; language: InterfaceLanguage }) {
  const day = dateFromIso(date);
  const weekday = new Intl.DateTimeFormat(interfaceLocale(language), { weekday: "short", timeZone: "UTC" }).format(day).replace(".", "");
  return (
    <span className="classbook-daytile" data-today={date === today ? "true" : undefined}
      data-planned={date > today ? "true" : undefined} aria-hidden="true">
      <span className="classbook-daytile-weekday">{weekday}</span>
      <span className="classbook-daytile-number">{day.getUTCDate()}</span>
    </span>
  );
}

/** Tellers als icoon + woord: "15 aanwezig · 1 te laat · 0 gewettigd · 0 ongewettigd". Een nul blijft grijs. */
export function ClassbookAttendanceCounts({ counts, language, label }: {
  counts: Record<ClassAttendanceStatus, number>;
  language: InterfaceLanguage;
  label: string;
}) {
  return (
    <ul className="classbook-countline" aria-label={label}>
      {classAttendanceStatuses.map((status) => (
        <li key={status}>
          <KStatusText status={counts[status] === 0 ? "info" : attendanceStatusKind[status]}>
            {counts[status]} {attendanceShortLabel(status, language)}
          </KStatusText>
        </li>
      ))}
    </ul>
  );
}

export function initialsOf(name: string) {
  return name.trim().split(/\s+/u).slice(0, 2).map((part) => [...part][0] ?? "").join("").toLocaleUpperCase("nl-BE") || "?";
}
