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
  /** LMS-166: attendance from the Klasboek, one entry per recorded lesson: `at` = lesson date (midnight UTC), `startTime` HH:MM orders a day. */
  attendance?: Array<{ status: AttendanceStatus; at: Date; startTime?: string | null }>;
  /** LMS-166: the school has the Klasboek module; then its trophies count (also when a learner has attendance). */
  classbookEnabled?: boolean;
};

export type AttendanceStatus = "PRESENT" | "LATE" | "EXCUSED" | "ABSENT";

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
  /** LMS-166: recorded attendance in lesson order. */
  attendance: Array<{ status: AttendanceStatus; at: Date; startTime?: string | null }>;
  baseXpEvents: XpEvent[];
};

type TrophyDefinition = {
  id: string;
  grade: Exclude<TrophyGrade, "PLATINUM">;
  title: readonly [dutch: string, turkish: string];
  description: readonly [dutch: string, turkish: string];
  earned: (context: TrophyContext) => Earned;
  /** LMS-166: only counts (and only shows) when the school has the Klasboek or the learner has attendance. */
  classbook?: true;
};

const attended = (status: AttendanceStatus) => status === "PRESENT" || status === "LATE";

/**
 * LMS-166: first moment `length` lessons in a row were attended (present or late).
 * An unexcused absence breaks the run; an excused absence is skipped and neither counts nor breaks.
 */
export function attendanceStreak(attendance: Derived["attendance"], length: number): Earned {
  let run = 0;
  for (const entry of attendance) {
    if (attended(entry.status)) run += 1;
    else if (entry.status === "ABSENT") run = 0;
    if (run >= length) return { at: entry.at };
  }
  return null;
}

const YEAR_DAYS = 365;
/** LMS-182 (#261): a year with more excused absences than this does not count for "Een jaar lang present". */
export const MAX_EXCUSED_PER_YEAR = 6;
const dayOf = (date: Date) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

/**
 * LMS-166: "Een jaar lang present": every lesson attended (late counts) for at least a year,
 * from the first lesson of the run to a lesson 365 days or more later. An unexcused absence breaks the run.
 * LMS-182: up to six excused absences are allowed within that year. With a seventh the year starts later:
 * at the first lesson attended after the oldest excused absence.
 */
export function yearOfAttendance(attendance: Derived["attendance"]): Earned {
  // First attended lesson before, between and after the excused absences that still fit in one year.
  let starts: Array<Date | null> = [null];
  for (const entry of attendance) {
    if (entry.status === "ABSENT") { starts = [null]; continue; }
    if (entry.status === "EXCUSED") {
      starts = [...starts, null].slice(-(MAX_EXCUSED_PER_YEAR + 1));
      continue;
    }
    starts[starts.length - 1] ??= entry.at;
    const runStart = starts.find((start) => start !== null)!;
    // Calendar days between the lesson dates, without the start time.
    if (Math.round((dayOf(entry.at) - dayOf(runStart)) / DAY) >= YEAR_DAYS) return { at: entry.at };
  }
  return null;
}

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
  {
    id: "present", grade: "BRONZE", classbook: true,
    title: ["Present", "Buradayım"],
    description: ["Wees 10 lessen aanwezig in het klasboek (te laat telt mee).", "Sınıf defterinde 10 derste bulun (geç kalmak da sayılır)."],
    earned: ({ derived }) => nth(derived.attendance.filter((entry) => attended(entry.status)).map((entry) => entry.at), 10),
  },
  {
    id: "trouwe-leerling", grade: "SILVER", classbook: true,
    title: ["Trouwe leerling", "Sadık öğrenci"],
    description: ["Wees 10 lessen op rij aanwezig.", "Art arda 10 derste bulun."],
    earned: ({ derived }) => attendanceStreak(derived.attendance, 10),
  },
  {
    id: "altijd-paraat", grade: "GOLD", classbook: true,
    title: ["Altijd paraat", "Her zaman hazır"],
    description: ["Wees 30 lessen op rij aanwezig.", "Art arda 30 derste bulun."],
    earned: ({ derived }) => attendanceStreak(derived.attendance, 30),
  },
];

/** LMS-166: second platinum trophy, separate from "Meester van het platform" (which does not require it). */
export const yearPresentTrophy = {
  id: "een-jaar-lang-present",
  grade: "PLATINUM",
  title: ["Een jaar lang present", "Bir yıl boyunca derste"],
  description: [
    `Wees een jaar lang in elke les aanwezig. Te laat telt mee en je mag hoogstens ${MAX_EXCUSED_PER_YEAR} keer gewettigd afwezig zijn.`,
    `Bir yıl boyunca her derste bulun. Geç kalmak sayılır; en fazla ${MAX_EXCUSED_PER_YEAR} kez izinli olabilirsin.`,
  ],
} as const;

/** LMS-181 (#260): trofeeën die alleen van aanwezigheid afhangen; hun XP telt niet op het scorebord. */
const classbookTrophyIds: ReadonlySet<string> = new Set([
  ...trophyCatalog.filter((trophy) => trophy.classbook).map((trophy) => trophy.id), yearPresentTrophy.id,
]);

export const platinumTrophy = {
  id: "meester-van-het-platform",
  grade: "PLATINUM",
  title: ["Meester van het platform", "Platformun ustası"],
  description: ["Behaal alle trofeeën van brons, zilver en goud.", "Tüm bronz, gümüş ve altın kupaları kazan."],
} as const;

/** v1.4.16 (#213): de bronnen van XP, voor de kaart "Jouw week". */
export const xpSourceOrder = ["lesson", "quiz", "task", "attendance", "classBadge", "award", "trophy"] as const;
export type XpSource = typeof xpSourceOrder[number];
export type XpSources = Record<XpSource, { xp: number; count: number }>;
type XpEvent = { source: Exclude<XpSource, "trophy">; xp: number; at: Date };

export function emptyXpSources(): XpSources {
  return Object.fromEntries(xpSourceOrder.map((source) => [source, { xp: 0, count: 0 }])) as XpSources;
}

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
  /** v1.4.10: XP in de huidige kalendermaand (tijd van Brussel), voor het scorebord "Deze maand". */
  monthXp: number;
  /** v1.4.12: weken op rij met leeractiviteit, tot en met deze week (of vorige week als deze week nog leeg is). */
  activeWeeks: number;
  /** v1.4.16: XP van deze week per bron; `count` = lessen, goede antwoorden, opdrachten, beloningen, keren aanwezig of trofeeën. */
  weekSources: XpSources;
  /** LMS-181 (#260): dezelfde XP zonder aanwezigheid en klasboektrofeeën; alleen dit telt voor de volgorde op het scorebord. */
  board: { xp: number; weekXp: number; monthXp: number };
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

/** v1.4.10: kalendermaand in Brussel als getal (jaar * 12 + maand). */
export function brusselsMonth(date: Date) {
  const [year, month] = brusselsDate.format(date).split("-").map(Number) as [number, number, number];
  return year * 12 + (month - 1);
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

/**
 * v1.4.12 (#209): huidige reeks actieve weken. Een week telt als de leerling die week iets deed (les, quiz, opdracht).
 * Is deze week nog leeg, dan telt de reeks tot vorige week door: de reeks breekt pas als een hele week voorbij is.
 */
export function currentWeekStreak(activity: Date[], now = new Date()) {
  const weeks = new Set(activity.filter((date) => date <= now).map(brusselsWeek));
  let week = brusselsWeek(now);
  if (!weeks.has(week)) week -= 7;
  let streak = 0;
  while (weeks.has(week)) {
    streak += 1;
    week -= 7;
  }
  return streak;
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

  // Lessons in the future never count, even if attendance was somehow recorded for them.
  // `at` is the lesson date (midnight UTC); compare it with today's calendar date in Brussels.
  const today = brusselsDate.format(now);
  const attendance = [...(events.attendance ?? [])].filter((entry) => entry.at.toISOString().slice(0, 10) <= today)
    .sort((a, b) => a.at.getTime() - b.at.getTime() || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
  const classbookTrophies = Boolean(events.classbookEnabled) || attendance.length > 0;

  const baseXpEvents: XpEvent[] = [
    ...events.lessons.map((at) => ({ source: "lesson" as const, xp: xpRewards.lesson, at })),
    ...[...best.values()].map((attempt) => ({ source: "quiz" as const, xp: attempt.score * xpRewards.quizCorrectAnswer, at: attempt.at })),
    ...[...approvedByLesson.values()].map((at) => ({ source: "task" as const, xp: xpRewards.approvedTask, at })),
    ...events.awards.map((award) => ({ source: "award" as const, xp: award.kind === "CERTIFICATE" ? xpRewards.certificate : xpRewards.badge, at: award.at })),
    ...(events.classBadges ?? []).map((badge) => ({ source: "classBadge" as const, xp: classBadgeXp[badge.grade], at: badge.at })),
    ...attendance.flatMap((entry): XpEvent[] => (entry.status === "PRESENT" ? [{ source: "attendance", xp: xpRewards.attendedPresent, at: entry.at }]
      : entry.status === "LATE" ? [{ source: "attendance", xp: xpRewards.attendedLate, at: entry.at }] : [])),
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
    attendance,
    activity: [...events.lessons, ...events.quizAttempts.map((attempt) => attempt.at), ...events.taskSubmissions.map((task) => task.submittedAt)],
    baseXpEvents,
  };

  const context = { events, derived };
  const gradeOrder = { BRONZE: 0, SILVER: 1, GOLD: 2 } as const;
  const regular: TrophyStatus[] = trophyCatalog.filter((trophy) => !trophy.classbook || classbookTrophies)
    .sort((a, b) => gradeOrder[a.grade] - gradeOrder[b.grade]).map((trophy) => {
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
  const year = classbookTrophies ? yearOfAttendance(attendance) : null;
  const trophies = classbookTrophies
    ? [...regular, platinum, { ...yearPresentTrophy, earned: Boolean(year), earnedAt: year?.at ?? null }]
    : [...regular, platinum];

  const thisWeek = brusselsWeek(now);
  const inThisWeek = (at: Date | null) => at !== null && at <= now && brusselsWeek(at) === thisWeek;
  const baseXp = baseXpEvents.reduce((sum, event) => sum + event.xp, 0);
  const earnedTrophies = trophies.filter((trophy) => trophy.earned);
  const xp = baseXp + earnedTrophies.reduce((sum, trophy) => sum + trophyXp[trophy.grade], 0);
  const weekXp = baseXpEvents.filter((event) => inThisWeek(event.at)).reduce((sum, event) => sum + event.xp, 0)
    + earnedTrophies.filter((trophy) => inThisWeek(trophy.earnedAt)).reduce((sum, trophy) => sum + trophyXp[trophy.grade], 0);

  const thisMonth = brusselsMonth(now);
  const inThisMonth = (at: Date | null) => at !== null && at <= now && brusselsMonth(at) === thisMonth;
  const monthXp = baseXpEvents.filter((event) => inThisMonth(event.at)).reduce((sum, event) => sum + event.xp, 0)
    + earnedTrophies.filter((trophy) => inThisMonth(trophy.earnedAt)).reduce((sum, trophy) => sum + trophyXp[trophy.grade], 0);

  // LMS-181 (#260): wie ziek is, zakt niet op het scorebord. Aanwezigheid telt wel voor XP en level.
  const boardEvents = [
    ...baseXpEvents.filter((event) => event.source !== "attendance"),
    ...earnedTrophies.filter((trophy) => !classbookTrophyIds.has(trophy.id)).map((trophy) => ({ xp: trophyXp[trophy.grade], at: trophy.earnedAt })),
  ];
  const boardSum = (counts: (at: Date | null) => boolean) => boardEvents.reduce((sum, event) => (counts(event.at) ? sum + event.xp : sum), 0);
  const board = { xp: boardSum(() => true), weekXp: boardSum(inThisWeek), monthXp: boardSum(inThisMonth) };

  const activeWeeks = currentWeekStreak(derived.activity, now);

  // v1.4.16 (#213): waar de XP van deze week vandaan komt (kaart "Jouw week" op het scorebord).
  const weekSources = emptyXpSources();
  for (const event of baseXpEvents) {
    if (!inThisWeek(event.at)) continue;
    weekSources[event.source].xp += event.xp;
    weekSources[event.source].count += event.source === "quiz" ? event.xp / xpRewards.quizCorrectAnswer : 1;
  }
  for (const trophy of earnedTrophies) {
    if (!inThisWeek(trophy.earnedAt)) continue;
    weekSources.trophy.xp += trophyXp[trophy.grade];
    weekSources.trophy.count += 1;
  }

  return { baseXp, xp, weekXp, monthXp, activeWeeks, weekSources, board, level: levelForXp(xp), trophies, awardTiers };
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
