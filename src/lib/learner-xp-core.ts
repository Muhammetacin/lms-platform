import type { InterfaceLanguage } from "./interface-language.ts";

/** XP per learning activity (LMS-126). XP is always derived from stored progress, never stored as a balance. */
export const xpRewards = {
  lesson: 10,
  quizCorrectAnswer: 2,
  approvedTask: 20,
  badge: 50,
  certificate: 100,
  /** LMS-166 (#194): attendance in the Klasboek, per lesson, at the lesson date. */
  attendedPresent: 5,
  attendedLate: 3,
} as const;

export const MAX_LEVEL = 99;
const FIRST_STEP = 20;
const GROWTH = 1.045;
const CURVE_DIVISOR = 3;

/** Total XP needed to reach each level; index 0 is level 1. Each step costs ~4.5% more than the previous one. */
const levelThresholds: readonly number[] = (() => {
  const thresholds = [0];
  for (let level = 1; level < MAX_LEVEL; level += 1) {
    const step = Math.round((FIRST_STEP / CURVE_DIVISOR) * GROWTH ** (level - 1));
    thresholds.push(thresholds[level - 1]! + step);
  }
  return thresholds;
})();

export function xpForLevel(level: number) {
  const clamped = Math.min(Math.max(Math.trunc(level), 1), MAX_LEVEL);
  return levelThresholds[clamped - 1]!;
}

export function levelForXp(xp: number) {
  let level = 1;
  while (level < MAX_LEVEL && xp >= levelThresholds[level]!) level += 1;
  return level;
}

export type LevelProgress = {
  level: number;
  rank: number;
  xp: number;
  levelXp: number;
  nextLevelXp: number | null;
  /** 0..1 progress within the current level; 1 at the maximum level. */
  progress: number;
};

export function levelProgress(xp: number): LevelProgress {
  const safeXp = Math.max(0, Math.trunc(xp));
  const level = levelForXp(safeXp);
  const levelXp = xpForLevel(level);
  const nextLevelXp = level < MAX_LEVEL ? xpForLevel(level + 1) : null;
  const progress = nextLevelXp === null ? 1 : (safeXp - levelXp) / (nextLevelXp - levelXp);
  return { level, rank: levelRank(level), xp: safeXp, levelXp, nextLevelXp, progress };
}

/** Rank band per 10 levels: 1-9 → 0, 10-19 → 1, …, 90-99 → 9. */
export function levelRank(level: number) {
  return Math.min(Math.floor(level / 10), 9);
}

const rankNames: ReadonlyArray<readonly [string, string]> = [
  ["Starter", "Başlangıç"],
  ["Verkenner", "Kâşif"],
  ["Doorzetter", "Azimli"],
  ["Kenner", "Bilgin"],
  ["Vakkundige", "Yetkin"],
  ["Expert", "Uzman"],
  ["Meester", "Usta"],
  ["Grootmeester", "Büyük usta"],
  ["Kampioen", "Şampiyon"],
  ["Legende", "Efsane"],
];

export function levelRankName(level: number, language: InterfaceLanguage) {
  const [dutch, turkish] = rankNames[levelRank(level)]!;
  return language === "tr" ? turkish : dutch;
}

export type LeaderboardPeriod = "week" | "month" | "all";

export function parseLeaderboardPeriod(value: string | string[] | undefined): LeaderboardPeriod {
  // v1.4.10: "maand" erbij. v1.4.16 (#213, designtafel): standaard "Deze week", zodat iedereen elke week opnieuw kans maakt.
  if (value === "maand" || value === "month") return "month";
  return value === "all" || value === "altijd" ? "all" : "week";
}

/** v1.4.16: de periode van het scorebord in woorden, in de tijd van Brussel: "14 – 20 december", "december 2026". */
export function leaderboardPeriodRange(period: LeaderboardPeriod, now: Date, locale: string) {
  if (period === "all") return null;
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" })
    .formatToParts(now).map(({ type, value }) => [type, value]));
  const today = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
  if (period === "month") return new Intl.DateTimeFormat(locale, { timeZone: "UTC", month: "long", year: "numeric" }).format(today);
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(String(parts.weekday));
  const monday = new Date(today.getTime() - weekday * 86_400_000);
  const sunday = new Date(monday.getTime() + 6 * 86_400_000);
  const day = new Intl.DateTimeFormat(locale, { timeZone: "UTC", day: "numeric" });
  const dayMonth = new Intl.DateTimeFormat(locale, { timeZone: "UTC", day: "numeric", month: "long" });
  const first = monday.getUTCMonth() === sunday.getUTCMonth() ? day.format(monday) : dayMonth.format(monday);
  return `${first} – ${dayMonth.format(sunday)}`;
}

export const LEADERBOARD_TOP = 10;

/** `xp` is all XP and decides the level; `board` leaves out attendance (LMS-181, #260) and decides the place. */
type XpMember = { id: string; name: string; xp: number; board: { xp: number; weekXp: number; monthXp: number } };
export type RankedXpMember = XpMember & { rank: number; level: number; points: number };

/**
 * Ranks members with XP in the chosen period. Equal XP shares a place.
 * Returns the top entries and, when the viewer ranks outside the top, the viewer's own entry.
 */
export function rankXpLeaderboard(members: XpMember[], period: LeaderboardPeriod, viewerId: string, locale: string) {
  const ranked = members
    .map((member) => ({
      ...member,
      points: period === "week" ? member.board.weekXp : period === "month" ? member.board.monthXp : member.board.xp,
      level: levelForXp(member.xp),
    }))
    .filter((member) => member.points > 0)
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, locale) || a.id.localeCompare(b.id));

  let rank = 0;
  const entries: RankedXpMember[] = ranked.map((entry, index) => {
    if (entry.points !== ranked[index - 1]?.points) rank = index + 1;
    return { ...entry, rank };
  });
  const top = entries.slice(0, LEADERBOARD_TOP);
  const own = top.some((entry) => entry.id === viewerId) ? null : entries.find((entry) => entry.id === viewerId) ?? null;
  // v1.4.16 (#213): "nog 16 XP tot plaats 4": de plaats net boven de kijker (bij gelijke XP deel je de plaats).
  const viewer = entries.find((entry) => entry.id === viewerId);
  const above = viewer ? entries.filter((entry) => entry.points > viewer.points).at(-1) : undefined;
  const ahead = viewer && above ? { rank: above.rank, xp: above.points - viewer.points } : null;
  return { top, own, ahead };
}
