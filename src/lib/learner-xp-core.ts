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
  // v1.4.10: "maand" erbij.
  if (value === "maand" || value === "month") return "month";
  return value === "week" ? "week" : "all";
}

export const LEADERBOARD_TOP = 10;

type XpMember = { id: string; name: string; xp: number; weekXp: number; monthXp?: number };
export type RankedXpMember = XpMember & { rank: number; level: number; points: number };

/**
 * Ranks members with XP in the chosen period. Equal XP shares a place.
 * Returns the top entries and, when the viewer ranks outside the top, the viewer's own entry.
 */
export function rankXpLeaderboard(members: XpMember[], period: LeaderboardPeriod, viewerId: string, locale: string) {
  const ranked = members
    .map((member) => ({
      ...member,
      points: period === "week" ? member.weekXp : period === "month" ? member.monthXp ?? 0 : member.xp,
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
  return { top, own };
}
