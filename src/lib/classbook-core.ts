import type { ClassAttendanceStatus } from "../generated/prisma/enums.ts";
import { interfaceText, type InterfaceLanguage } from "./interface-language.ts";

/**
 * LMS-162 (#194): Klasboek. Vaste regels die database, API en schermen delen.
 * Per les (lesmoment) houdt de leraar de aanwezigheid bij en schrijft hij een lesnotitie en huiswerk.
 * Leerlingen (en hun ouders, via het leerlingaccount) zien per week de lessen van hun klassen en hun eigen aanwezigheid.
 */

export const classAttendanceStatuses = ["PRESENT", "LATE", "EXCUSED", "ABSENT"] as const satisfies readonly ClassAttendanceStatus[];

export const CLASSBOOK_LIMITS = {
  topicMax: 120,
  summaryMax: 2000,
  homeworkMax: 1000,
  noteMax: 200,
  /** Hoeveel leerlingen één keer aanwezigheid opslaan maximaal raakt. */
  attendanceBatchMax: 200,
} as const;

const startTimePattern = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const isoDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

export function classAttendanceStatusLabel(status: ClassAttendanceStatus, language: InterfaceLanguage) {
  const t = interfaceText(language);
  return {
    PRESENT: t("Aanwezig", "Var"),
    LATE: t("Te laat", "Geç kaldı"),
    EXCUSED: t("Gewettigd afwezig", "İzinli devamsız"),
    ABSENT: t("Ongewettigd afwezig", "İzinsiz devamsız"),
  }[status];
}

export function classAttendanceStatusTone(status: ClassAttendanceStatus): "success" | "warning" | "neutral" | "danger" {
  return { PRESENT: "success", LATE: "warning", EXCUSED: "neutral", ABSENT: "danger" }[status] as "success" | "warning" | "neutral" | "danger";
}

/** Aanwezig of te laat: de leerling was in de les. */
export function attendedClass(status: ClassAttendanceStatus) {
  return status === "PRESENT" || status === "LATE";
}

export function isClassAttendanceStatus(value: unknown): value is ClassAttendanceStatus {
  return typeof value === "string" && (classAttendanceStatuses as readonly string[]).includes(value);
}

/** A real calendar date written as YYYY-MM-DD, or null. */
export function parseIsoDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = isoDatePattern.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 2000 || year > 2100 || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return value;
}

/** A `@db.Date` value (midnight UTC) as YYYY-MM-DD. */
export function isoDateOf(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** YYYY-MM-DD as the midnight-UTC Date that Prisma stores in a `@db.Date` column. */
export function dateFromIso(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

const brusselsDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit" });

/** Today's calendar date in Brussels, YYYY-MM-DD. */
export function brusselsToday(now: Date) {
  return brusselsDate.format(now);
}

export function addDays(value: string, days: number) {
  return isoDateOf(new Date(dateFromIso(value).getTime() + days * DAY_MS));
}

/** Monday of the week (maandag t/m zondag, weekends tellen mee) that holds this date. */
export function weekStartOf(value: string) {
  const weekday = (dateFromIso(value).getUTCDay() + 6) % 7;
  return addDays(value, -weekday);
}

/** Monday and Sunday of the week that holds this date. */
export function weekRange(value: string) {
  const start = weekStartOf(value);
  return { start, end: addDays(start, 6) };
}

/** Aanwezigheid invullen kan pas vanaf de lesdag zelf; een geplande les in de toekomst nog niet. */
export function canRecordAttendance(sessionDate: string, now: Date) {
  return sessionDate <= brusselsToday(now);
}

export type ClassSessionInput = {
  date: string;
  startTime: string | null;
  topic: string;
  summary: string | null;
  homework: string | null;
  homeworkModuleId: string | null;
};

export type ClassSessionInputError = "date" | "startTime" | "topic" | "summary" | "homework" | "homeworkModuleId";

/** Control characters (except tab and line breaks) and lone surrogates never belong in klasboek text; PostgreSQL refuses NUL. */
const forbiddenCharacters = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\p{Cs}]/u;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function optionalText(value: unknown, max: number): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || forbiddenCharacters.test(value)) return undefined;
  const text = value.trim();
  if (!text) return null;
  return text.length <= max ? text : undefined;
}

/** Validates a lesmoment from a form or API body; text is trimmed and empty optional text becomes null. */
export function readClassSessionInput(body: Record<string, unknown>):
  | { ok: true; value: ClassSessionInput }
  | { ok: false; field: ClassSessionInputError } {
  const date = parseIsoDate(body.date);
  if (!date) return { ok: false, field: "date" };
  const rawStart = typeof body.startTime === "string" ? body.startTime.trim() : body.startTime;
  if (rawStart !== undefined && rawStart !== null && rawStart !== "" && !(typeof rawStart === "string" && startTimePattern.test(rawStart))) {
    return { ok: false, field: "startTime" };
  }
  const topic = typeof body.topic === "string" && !forbiddenCharacters.test(body.topic) && !/[\r\n\t]/.test(body.topic) ? body.topic.trim() : "";
  if (!topic || topic.length > CLASSBOOK_LIMITS.topicMax) return { ok: false, field: "topic" };
  const summary = optionalText(body.summary, CLASSBOOK_LIMITS.summaryMax);
  if (summary === undefined) return { ok: false, field: "summary" };
  const homework = optionalText(body.homework, CLASSBOOK_LIMITS.homeworkMax);
  if (homework === undefined) return { ok: false, field: "homework" };
  const homeworkModuleId = body.homeworkModuleId || null;
  if (homeworkModuleId !== null && !(typeof homeworkModuleId === "string" && uuidPattern.test(homeworkModuleId))) {
    return { ok: false, field: "homeworkModuleId" };
  }
  return {
    ok: true,
    value: { date, startTime: typeof rawStart === "string" && rawStart ? rawStart : null, topic, summary, homework, homeworkModuleId: homeworkModuleId?.toLowerCase() ?? null },
  };
}

export type ClassAttendanceEntry = { membershipId: string; status: ClassAttendanceStatus; note: string | null };

/** Validates the attendance list of one lesmoment: each leerling once, a known status, a short note. */
export function readClassAttendanceEntries(value: unknown): ClassAttendanceEntry[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > CLASSBOOK_LIMITS.attendanceBatchMax) return null;
  const seen = new Set<string>();
  const entries: ClassAttendanceEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const { membershipId, status, note } = item as Record<string, unknown>;
    if (typeof membershipId !== "string" || !uuidPattern.test(membershipId) || seen.has(membershipId.toLowerCase())) return null;
    if (!isClassAttendanceStatus(status)) return null;
    const text = optionalText(note, CLASSBOOK_LIMITS.noteMax);
    if (text === undefined) return null;
    seen.add(membershipId.toLowerCase());
    entries.push({ membershipId: membershipId.toLowerCase(), status, note: text });
  }
  return entries;
}

/** The school year starts on 1 September; the teller in the weekoverzicht counts from there. */
export function schoolYearStart(today: string) {
  const year = Number(today.slice(0, 4));
  return today.slice(5) >= "09-01" ? `${year}-09-01` : `${year - 1}-09-01`;
}

export type ClassbookTeam = { id: string; name: string };
export type ClassbookLearner = { membershipId: string; name: string };
export type ClassSessionAttendance = { membershipId: string; name: string; status: ClassAttendanceStatus; note: string | null };

/** A module (lesweek) that homework can point to. */
export type ClassbookModule = { id: string; title: string; courseTitle: string };

export type ClassSessionView = {
  id: string;
  teamId: string;
  date: string;
  startTime: string | null;
  topic: string;
  summary: string | null;
  homework: string | null;
  homeworkModule: ClassbookModule | null;
  attendanceTakenAt: string | null;
  attendance: ClassSessionAttendance[];
};

/** The teacher's week of one klas: its lessons with attendance, and who is in the klas now. */
export type ClassbookTeamWeek = {
  team: ClassbookTeam;
  week: { start: string; end: string };
  learners: ClassbookLearner[];
  sessions: ClassSessionView[];
  /** Modules of the courses assigned to the klas; a module of a course in draft is not visible to learners yet. */
  modules: Array<ClassbookModule & { published: boolean }>;
};

export type LearnerClassSession = {
  id: string;
  team: ClassbookTeam;
  date: string;
  startTime: string | null;
  topic: string;
  summary: string | null;
  homework: string | null;
  /** Only when the learner can open the course now. */
  homeworkModule: { id: string; title: string; courseId: string } | null;
  /** The learner's own attendance; never that of classmates. */
  attendance: { status: ClassAttendanceStatus; note: string | null } | null;
};

export type LearnerClassbookWeek = {
  week: { start: string; end: string };
  today: string;
  teams: ClassbookTeam[];
  sessions: LearnerClassSession[];
  /** Own attendance since 1 September, per status. */
  schoolYear: { from: string; counts: Record<ClassAttendanceStatus, number> };
};

export function hasHomework(session: Pick<LearnerClassSession, "homework" | "homeworkModule">) {
  return session.homework !== null || session.homeworkModule !== null;
}

/** Homework stays on the start page across a holiday, but not forever when no next lesson is entered. */
export const HOMEWORK_WINDOW_DAYS = 28;

/** Per class the homework of its last lesson, until that class has had its next lesson. On a lesson day without new homework the old one stays. */
export function openHomework({ sessions, teams, today }: Pick<LearnerClassbookWeek, "sessions" | "teams" | "today">) {
  return teams.flatMap((team) => {
    const held = sessions
      .filter((session) => session.team.id === team.id && session.date <= today)
      .sort((a, b) => b.date.localeCompare(a.date) || (b.startTime ?? "").localeCompare(a.startTime ?? ""));
    const last = held.find((session) => hasHomework(session) || session.date < today);
    return last && hasHomework(last) ? [last] : [];
  });
}
