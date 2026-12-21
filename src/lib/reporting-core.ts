import { progressLabels } from "./learning-progress.ts";

export type ReportStatus = keyof typeof progressLabels;
export type ReportFilters = { course: string; team: string; status: ReportStatus | ""; statuses?: ReportStatus[]; page: number };

export const REPORT_PAGE_SIZE = 25;
export const REPORT_SEARCH_LIMIT = 120;

export function readReportFilters(params: Record<string, string | string[] | undefined>): ReportFilters {
  const text = (value: string | string[] | undefined) =>
    typeof value === "string" ? value.replaceAll("\0", "").trim().slice(0, REPORT_SEARCH_LIMIT) : "";
  const statuses = [...new Set(text(params.status).split(",").filter((value): value is ReportStatus =>
    value === "notStarted" || value === "inProgress" || value === "completed"))];
  const page = typeof params.page === "string" && /^\d+$/.test(params.page) ? Number(params.page) : 1;
  return {
    course: text(params.course),
    team: text(params.team),
    status: statuses.length === 1 ? statuses[0] : "",
    ...(statuses.length > 1 ? { statuses } : {}),
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

export function reportHref(path: string, filters: ReportFilters, page = 1) {
  const query = new URLSearchParams();
  if (filters.course) query.set("course", filters.course);
  if (filters.team) query.set("team", filters.team);
  if (filters.statuses?.length) query.set("status", filters.statuses.join(","));
  else if (filters.status) query.set("status", filters.status);
  if (page > 1) query.set("page", String(page));
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}

// v1.4.25 (#215d): periode voor de cijfertegels van Rapportage.
export type ReportPeriod = "month" | "schoolYear";
export const REPORT_WEEKS = 5;

export function readReportPeriod(params: Record<string, string | string[] | undefined>): ReportPeriod {
  return params.period === "schoolYear" ? "schoolYear" : "month";
}

/** Begin van de maand of van het schooljaar (1 september), in de tijdzone van de server. */
export function reportPeriodStart(now: Date, period: ReportPeriod) {
  if (period === "month") return new Date(now.getFullYear(), now.getMonth(), 1);
  const year = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return new Date(year, 8, 1);
}

/** Maandag 00:00 van de laatste weken, oudste eerst; de laatste is de huidige week. */
export function reportWeekStarts(now: Date, count = REPORT_WEEKS) {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  return Array.from({ length: count }, (_, index) =>
    new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - (count - 1 - index) * 7));
}

/** Een CSV-cel: tussen aanhalingstekens, en nooit als formule te lezen in een rekenblad. */
export function csvCell(value: string | number | null) {
  if (value === null) return "";
  const text = String(value);
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}
