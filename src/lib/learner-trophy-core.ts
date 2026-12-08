import { classBadgeXp, type ClassBadgeGrade } from "./class-badge-core.ts";
import { levelForXp, xpForLevel, xpRewards } from "./learner-xp-core.ts";

/**
 * LMS-127 — Trophies and course badge tiers.
 *
 * Trophies are derived from stored progress every time they are shown, exactly like XP.
 * To add, remove or rename a trophy, change `trophyCatalog` below: every learner's trophy case,
 * XP and the leaderboard follow automatically, also for progress made before the change.
 */

export type TrophyGrade = "BRONZE" | "SILVER" | "GOLD" | "PLATINUM";
export type CourseAwardTier = "BRONZE" | "SILVER" | "GOLD";

export const trophyXp: Record<TrophyGrade, number> = { BRONZE: 15, SILVER: 40, GOLD: 100, PLATINUM: 300 };

/** Course badge tier by average best quiz score in the course (percent). */
export const courseTierThresholds = { GOLD: 90, SILVER: 75 } as const;

/** XP needed for the "Halverwege de top" trophy; counted without trophy XP so trophies cannot unlock each other. */
const HALFWAY_LEVEL = 50;

export type LearnerEvents = {
  /** Completion times of content lessons (not quizzes or tasks). */
  lessons: Date[];
  quizAttempts: Array<{ quizId: string; courseId: string; score: number; totalQuestions: number; passed: boolean; at: Date }>;
  taskSubmissions: Array<{ lessonId: string; approved: boolean; submittedAt: Date; reviewedAt: Date | null }>;
  awards: Array<{ id: string; courseId: string; kind: "BADGE" | "CERTIFICATE"; at: Date }>;
  hasPhoto: boolean;
  /** LMS-140: class badges a teacher handed out (revoked ones are left out). */
  classBadges?: Array<{ grade: ClassBadgeGrade; at: Date }>;
};

/** Quiz ids per course, for course badge tiers. */
export type CourseQuizzes = ReadonlyMap<string, readonly string[]>;

type Earned = { at: Date | null } | null;
type TrophyContext = {
  events: LearnerEvents;
  derived: Derived;
};

type Derived = {
  quizStarts: Date[];
  firstTryPerfect: Date[];
  comebacks: Date[];
  approvedTasks: Date[];
  awards: Date[];
  certificates: Date[];
  goldAwards: Date[];
  activity: Date[];
  baseXpEvents: Array<{ xp: number; at: Date }>;
};

type TrophyDefinition = {
  id: string;
  grade: Exclude<TrophyGrade, "PLATINUM">;
  title: readonly [dutch: string, turkish: string];
  description: readonly [dutch: string, turkish: string];
  earned: (context: TrophyContext) => Earned;
};

const nth = (dates: Date[], count: number): Earned => {
  const sorted = [...dates].sort((a, b) => a.getTime() - b.getTime());
  const date = sorted[count - 1];
  return date ? { at: date } : null;
};

export const trophyCatalog: readonly TrophyDefinition[] = [
  {
    id: "eerste-stap", grade: "BRONZE",
    title: ["Eerste stap", "İlk adım"],
    description: ["Rond je eerste les af.", "İlk dersini tamamla."],
    earned: ({ events }) => nth(events.lessons, 1),
  },
  {
    id: "quizstarter", grade: "BRONZE",
    title: ["Quizstarter", "Test başlangıcı"],
    description: ["Dien je eerste quiz in.", "İlk testini gönder."],
    earned: ({ derived }) => nth(derived.quizStarts, 1),
  },
  {
    id: "aan-de-slag", grade: "BRONZE",
    title: ["Aan de slag", "İşe koyul"],
    description: ["Laat je eerste opdracht goedkeuren.", "İlk ödevin onaylansın."],
    earned: ({ derived }) => nth(derived.approvedTasks, 1),
  },
  {
    id: "eerste-badge", grade: "BRONZE",
    title: ["Eerste badge", "İlk rozet"],
    description: ["Behaal je eerste badge of certificaat.", "İlk rozetini veya sertifikanı kazan."],
    earned: ({ derived }) => nth(derived.awards, 1),
  },
  {
    id: "dat-ben-ik", grade: "BRONZE",
    title: ["Dat ben ik", "İşte benim"],
    description: ["Stel een profielfoto in.", "Bir profil fotoğrafı ekle."],
    earned: ({ events }) => (events.hasPhoto ? { at: null } : null),
  },
  {
    id: "op-dreef", grade: "BRONZE",
    title: ["Op dreef", "Hız kazandın"],
    description: ["Leer 3 weken op rij.", "Art arda 3 hafta öğren."],
    earned: ({ derived }) => weekStreak(derived.activity, 3),
  },
  {
    id: "leesrat", grade: "SILVER",
    title: ["Leesrat", "Kitap kurdu"],
    description: ["Rond 50 lessen af.", "50 ders tamamla."],
    earned: ({ events }) => nth(events.lessons, 50),
  },
  {
    id: "foutloos", grade: "SILVER",
    title: ["Foutloos", "Hatasız"],
    description: ["Haal 100% op een quiz bij je eerste poging.", "Bir testte ilk denemede %100 al."],
    earned: ({ derived }) => nth(derived.firstTryPerfect, 1),
  },
  {
    id: "herkansing", grade: "SILVER",
    title: ["Herkansing", "İkinci şans"],
    description: ["Slaag voor een quiz na een eerdere mislukte poging.", "Başarısız bir denemeden sonra testi geç."],
    earned: ({ derived }) => nth(derived.comebacks, 1),
  },
  {
    id: "gediplomeerd", grade: "SILVER",
    title: ["Gediplomeerd", "Sertifikalı"],
    description: ["Behaal je eerste certificaat.", "İlk sertifikanı kazan."],
    earned: ({ derived }) => nth(derived.certificates, 1),
  },
  {
    id: "doorzetter", grade: "SILVER",
    title: ["Doorzetter", "Azimli"],
    description: ["Leer 8 weken op rij.", "Art arda 8 hafta öğren."],
    earned: ({ derived }) => weekStreak(derived.activity, 8),
  },
  {
    id: "verzamelaar", grade: "SILVER",
    title: ["Verzamelaar", "Koleksiyoncu"],
    description: ["Behaal 5 badges of certificaten.", "5 rozet veya sertifika kazan."],
    earned: ({ derived }) => nth(derived.awards, 5),
  },
  {
    id: "boekenwurm", grade: "GOLD",
    title: ["Boekenwurm", "Bilgi avcısı"],
    description: ["Rond 200 lessen af.", "200 ders tamamla."],
    earned: ({ events }) => nth(events.lessons, 200),
  },
  {
    id: "perfectionist", grade: "GOLD",
    title: ["Perfectionist", "Mükemmeliyetçi"],
    description: ["Haal 10 keer 100% op een quiz bij je eerste poging.", "10 testte ilk denemede %100 al."],
    earned: ({ derived }) => nth(derived.firstTryPerfect, 10),
  },
  {
    id: "onstuitbaar", grade: "GOLD",
    title: ["Onstuitbaar", "Durdurulamaz"],
    description: ["Leer 20 weken op rij.", "Art arda 20 hafta öğren."],
    earned: ({ derived }) => weekStreak(derived.activity, 20),
  },
  {
    id: "gouden-standaard", grade: "GOLD",
    title: ["Gouden standaard", "Altın standart"],
    description: ["Behaal 5 cursusbadges of certificaten op niveau goud.", "Altın seviyesinde 5 kurs rozeti veya sertifikası kazan."],
    earned: ({ derived }) => nth(derived.goldAwards, 5),
  },
  {
    id: "halverwege-de-top", grade: "GOLD",
    title: ["Halverwege de top", "Zirve yolunda"],
    description: ["Bereik level 50.", "50. seviyeye ulaş."],
    earned: ({ derived }) => xpReached(derived.baseXpEvents, xpForLevel(HALFWAY_LEVEL)),
  },
];

export const platinumTrophy = {
  id: "meester-van-het-platform",
  grade: "PLATINUM",
  title: ["Meester van het platform", "Platformun ustası"],
  description: ["Behaal alle andere trofeeën.", "Diğer tüm kupaları kazan."],
} as const;

export type TrophyStatus = {
  id: string;
  grade: TrophyGrade;
  title: readonly [string, string];
  description: readonly [string, string];
  earned: boolean;
  earnedAt: Date | null;
};

export type LearnerStats = {
  baseXp: number;
  xp: number;
  weekXp: number;
  level: number;
  trophies: TrophyStatus[];
  /** Tier per course award id; absent when the course has no quiz. */
  awardTiers: Map<string, CourseAwardTier>;
};

const DAY = 86_400_000;
const brusselsDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit" });

/** Monday of the Brussels calendar week, as days since the Unix epoch. */
export function brusselsWeek(date: Date) {
  const [year, month, day] = brusselsDate.format(date).split("-").map(Number) as [number, number, number];
  const utc = Date.UTC(year, month - 1, day);
  const weekday = (new Date(utc).getUTCDay() + 6) % 7;
  return utc / DAY - weekday;
}

/** First moment a run of `length` consecutive active weeks is complete. */
export function weekStreak(activity: Date[], length: number): Earned {
  const firstPerWeek = new Map<number, Date>();
  for (const date of activity) {
    const week = brusselsWeek(date);
    const known = firstPerWeek.get(week);
    if (!known || date < known) firstPerWeek.set(week, date);
  }
  const weeks = [...firstPerWeek.keys()].sort((a, b) => a - b);
  let run = 0;
  for (let index = 0; index < weeks.length; index += 1) {
    run = index > 0 && weeks[index]! - weeks[index - 1]! === 7 ? run + 1 : 1;
    if (run >= length) return { at: firstPerWeek.get(weeks[index]!)! };
  }
  return null;
}

function xpReached(events: Array<{ xp: number; at: Date }>, target: number): Earned {
  let total = 0;
  for (const event of [...events].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    total += event.xp;
    if (total >= target) return { at: event.at };
  }
  return null;
}

export function courseAwardTier(averagePercent: number): CourseAwardTier {
  if (averagePercent >= courseTierThresholds.GOLD) return "GOLD";
  if (averagePercent >= courseTierThresholds.SILVER) return "SILVER";
  return "BRONZE";
}

type QuizAttempt = LearnerEvents["quizAttempts"][number];

function groupByQuiz(attempts: QuizAttempt[]) {
  const byQuiz = new Map<string, QuizAttempt[]>();
  for (const attempt of [...attempts].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    byQuiz.set(attempt.quizId, [...(byQuiz.get(attempt.quizId) ?? []), attempt]);
  }
  return byQuiz;
}

/** Best attempt per quiz: highest score, earliest on ties. */
function bestAttempts(byQuiz: Map<string, QuizAttempt[]>) {
  const best = new Map<string, QuizAttempt>();
  for (const [quizId, attempts] of byQuiz) {
    best.set(quizId, attempts.reduce((top, attempt) => (attempt.score > top.score ? attempt : top)));
  }
  return best;
}

export function computeLearnerStats(events: LearnerEvents, courseQuizzes: CourseQuizzes, now = new Date()): LearnerStats {
  const byQuiz = groupByQuiz(events.quizAttempts);
  const best = bestAttempts(byQuiz);

  const approvedByLesson = new Map<string, Date>();
  for (const task of events.taskSubmissions) {
    if (!task.approved || !task.reviewedAt) continue;
    const known = approvedByLesson.get(task.lessonId);
    if (!known || task.reviewedAt < known) approvedByLesson.set(task.lessonId, task.reviewedAt);
  }

  const awardTiers = new Map<string, CourseAwardTier>();
  const goldAwards: Date[] = [];
  for (const award of events.awards) {
    const quizzes = courseQuizzes.get(award.courseId) ?? [];
    if (quizzes.length === 0) continue;
    let percentSum = 0;
    let latest = award.at;
    for (const quizId of quizzes) {
      const attempt = best.get(quizId);
      if (!attempt) continue;
      percentSum += (attempt.score * 100) / attempt.totalQuestions;
      if (attempt.at > latest) latest = attempt.at;
    }
    const tier = courseAwardTier(Math.round((percentSum / quizzes.length) * 100) / 100);
    awardTiers.set(award.id, tier);
    if (tier === "GOLD") goldAwards.push(latest);
  }

  const baseXpEvents = [
    ...events.lessons.map((at) => ({ xp: xpRewards.lesson, at })),
    ...[...best.values()].map((attempt) => ({ xp: attempt.score * xpRewards.quizCorrectAnswer, at: attempt.at })),
    ...[...approvedByLesson.values()].map((at) => ({ xp: xpRewards.approvedTask, at })),
    ...events.awards.map((award) => ({ xp: award.kind === "CERTIFICATE" ? xpRewards.certificate : xpRewards.badge, at: award.at })),
    ...(events.classBadges ?? []).map((badge) => ({ xp: classBadgeXp[badge.grade], at: badge.at })),
  ];

  const derived: Derived = {
    quizStarts: events.quizAttempts.map((attempt) => attempt.at),
    firstTryPerfect: [...byQuiz.values()].flatMap(([first]) => (first && first.score === first.totalQuestions ? [first.at] : [])),
    comebacks: [...byQuiz.values()].flatMap((attempts) => {
      const firstFail = attempts.findIndex((attempt) => !attempt.passed);
      const pass = firstFail === -1 ? undefined : attempts.slice(firstFail + 1).find((attempt) => attempt.passed);
      return pass ? [pass.at] : [];
    }),
    approvedTasks: [...approvedByLesson.values()],
    awards: events.awards.map((award) => award.at),
    certificates: events.awards.filter((award) => award.kind === "CERTIFICATE").map((award) => award.at),
    goldAwards,
    activity: [...events.lessons, ...events.quizAttempts.map((attempt) => attempt.at), ...events.taskSubmissions.map((task) => task.submittedAt)],
    baseXpEvents,
  };

  const context = { events, derived };
  const regular: TrophyStatus[] = trophyCatalog.map((trophy) => {
    const earned = trophy.earned(context);
    return { id: trophy.id, grade: trophy.grade, title: trophy.title, description: trophy.description, earned: Boolean(earned), earnedAt: earned?.at ?? null };
  });
  const allEarned = regular.every((trophy) => trophy.earned);
  const lastDate = regular.reduce<Date | null>((latest, trophy) => (
    trophy.earnedAt && (!latest || trophy.earnedAt > latest) ? trophy.earnedAt : latest
  ), null);
  const platinum: TrophyStatus = {
    ...platinumTrophy, earned: allEarned, earnedAt: allEarned ? lastDate : null,
  };
  const trophies = [...regular, platinum];

  const thisWeek = brusselsWeek(now);
  const inThisWeek = (at: Date | null) => at !== null && at <= now && brusselsWeek(at) === thisWeek;
  const baseXp = baseXpEvents.reduce((sum, event) => sum + event.xp, 0);
  const earnedTrophies = trophies.filter((trophy) => trophy.earned);
  const xp = baseXp + earnedTrophies.reduce((sum, trophy) => sum + trophyXp[trophy.grade], 0);
  const weekXp = baseXpEvents.filter((event) => inThisWeek(event.at)).reduce((sum, event) => sum + event.xp, 0)
    + earnedTrophies.filter((trophy) => inThisWeek(trophy.earnedAt)).reduce((sum, trophy) => sum + trophyXp[trophy.grade], 0);

  return { baseXp, xp, weekXp, level: levelForXp(xp), trophies, awardTiers };
}

const gradeNames: Record<TrophyGrade, readonly [string, string]> = {
  BRONZE: ["Brons", "Bronz"],
  SILVER: ["Zilver", "Gümüş"],
  GOLD: ["Goud", "Altın"],
  PLATINUM: ["Platina", "Platin"],
};

export function trophyGradeLabel(grade: TrophyGrade, language: "nl" | "tr") {
  return gradeNames[grade][language === "tr" ? 1 : 0];
}
