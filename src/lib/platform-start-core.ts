import type { InterfaceLanguage } from "./interface-language.ts";

/** v1.4.35 (#216): de startpagina van de platformbeheerder. Pure hulpfuncties, zonder database. */

export type PlatformStartSchool = {
  name: string;
  archived: boolean;
  inactiveAt: Date | null;
  learnerCount: number;
};

export type PlatformSchoolSummary = {
  /** Scholen die niet gearchiveerd zijn. */
  total: number;
  active: number;
  /** Inactieve scholen, de langst inactieve eerst. */
  inactive: Array<{ name: string; since: Date }>;
  /** Leerlingen in alle scholen die niet gearchiveerd zijn. */
  learners: number;
};

export function summarizePlatformSchools(schools: PlatformStartSchool[]): PlatformSchoolSummary {
  const current = schools.filter((school) => !school.archived);
  const inactive = current
    .flatMap((school) => school.inactiveAt ? [{ name: school.name, since: school.inactiveAt }] : [])
    .sort((a, b) => a.since.getTime() - b.since.getTime() || a.name.localeCompare(b.name));
  return {
    total: current.length,
    active: current.length - inactive.length,
    inactive,
    learners: current.reduce((sum, school) => sum + school.learnerCount, 0),
  };
}

const brusselsHour = new Intl.DateTimeFormat("nl-BE", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Brussels" });
const brusselsDay = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Europe/Brussels" });

/** Groet volgens het uur in Brussel: morgen tot 12 uur, middag tot 18 uur, daarna avond. */
export function platformGreeting(now: Date, language: InterfaceLanguage) {
  const hour = Number(brusselsHour.format(now));
  if (hour >= 5 && hour < 12) return language === "tr" ? "Günaydın" : "Goedemorgen";
  if (hour >= 12 && hour < 18) return language === "tr" ? "İyi günler" : "Goedemiddag";
  return language === "tr" ? "İyi akşamlar" : "Goedenavond";
}

/** Aantal kalenderdagen (Brussel) tussen twee momenten; nooit negatief. */
export function calendarDaysBetween(from: Date, to: Date) {
  const day = (date: Date) => Date.parse(`${brusselsDay.format(date)}T00:00:00Z`);
  return Math.max(0, Math.round((day(to) - day(from)) / 86_400_000));
}

/** "vandaag", "gisteren", "3 dagen geleden" (NL) of "bugün", "dün", "3 gün önce" (TR). */
export function relativeDaysLabel(from: Date, to: Date, language: InterfaceLanguage) {
  const days = calendarDaysBetween(from, to);
  if (language === "tr") return days === 0 ? "bugün" : days === 1 ? "dün" : `${days} gün önce`;
  return days === 0 ? "vandaag" : days === 1 ? "gisteren" : `${days} dagen geleden`;
}
