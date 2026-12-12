import { AuthorizationError, type OrganizationPermission } from "./authorization-core.ts";

/**
 * Issue #66: wat leerlingen al gedaan hebben in een les, module of cursus die definitief verwijderd zou worden.
 * Een leraar mag conceptinhoud zonder leerlinghistoriek gewoon verwijderen. Zodra er historiek is, mogen alleen
 * de directeur, de schoolbeheerder en de platformbeheerder verwijderen, en pas na een uitdrukkelijke bevestiging.
 */
export type LearnerHistoryImpact = {
  learners: number;
  lessonCompletions: number;
  taskSubmissions: number;
  quizAttempts: number;
  enrollments: number;
  awards: number;
};

export const emptyLearnerHistoryImpact: LearnerHistoryImpact = {
  learners: 0,
  lessonCompletions: 0,
  taskSubmissions: 0,
  quizAttempts: 0,
  enrollments: 0,
  awards: 0,
};

export function hasLearnerHistory(impact: LearnerHistoryImpact): boolean {
  return impact.lessonCompletions > 0 ||
    impact.taskSubmissions > 0 ||
    impact.quizAttempts > 0 ||
    impact.enrollments > 0 ||
    impact.awards > 0;
}

export function isLearnerHistoryImpact(value: unknown): value is LearnerHistoryImpact {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (Object.keys(emptyLearnerHistoryImpact) as (keyof LearnerHistoryImpact)[])
    .every((key) => Number.isSafeInteger(record[key]) && (record[key] as number) >= 0);
}

export type DeleteConfirmation = {
  /** Bevestigt dat leerlinghistoriek mee verwijderd mag worden (les en module). */
  confirmLearnerHistory: boolean;
  /** Tweede bevestiging bij een cursus: de cursustitel zoals de gebruiker hem intypte. */
  confirmTitle: string | null;
};

/** Een lege body betekent: nog niets bevestigd. Onbekende velden of verkeerde types zijn ongeldig (null). */
export function parseDeleteConfirmation(body: unknown): DeleteConfirmation | null {
  if (body === null || body === undefined) return { confirmLearnerHistory: false, confirmTitle: null };
  if (typeof body !== "object" || Array.isArray(body)) return null;
  const input = body as Record<string, unknown>;
  if (Object.keys(input).some((key) => key !== "confirmLearnerHistory" && key !== "confirmTitle")) return null;
  if (Object.hasOwn(input, "confirmLearnerHistory") && typeof input.confirmLearnerHistory !== "boolean") return null;
  if (Object.hasOwn(input, "confirmTitle") && (typeof input.confirmTitle !== "string" || input.confirmTitle.length > 400)) {
    return null;
  }
  return {
    confirmLearnerHistory: input.confirmLearnerHistory === true,
    confirmTitle: typeof input.confirmTitle === "string" ? input.confirmTitle : null,
  };
}

/** De ingetypte titel telt als bevestiging als hij, zonder spaties aan begin en eind, exact gelijk is. */
export function courseTitleConfirmed(courseTitle: string, typed: string | null): boolean {
  return typed !== null && typed.trim().length > 0 && typed.trim() === courseTitle.trim();
}

export const DELETE_LEARNER_HISTORY_PERMISSION: OrganizationPermission = "DELETE_LEARNER_HISTORY";

/** Alleen een "forbidden" telt als nee; andere fouten (bv. niet ingelogd) gaan gewoon door. */
export async function canDeleteLearnerHistory(
  requirePermission: (organizationId: string, permission: OrganizationPermission) => Promise<unknown>,
  organizationId: string,
): Promise<boolean> {
  try {
    await requirePermission(organizationId, DELETE_LEARNER_HISTORY_PERMISSION);
    return true;
  } catch (error) {
    if (error instanceof AuthorizationError && error.code === "forbidden") return false;
    throw error;
  }
}

export type LearnerHistoryErrorCode =
  | "learner_history_delete_forbidden"
  | "learner_history_confirmation_required"
  | "course_title_mismatch";

export function learnerHistoryResponse(
  code: LearnerHistoryErrorCode,
  impact: LearnerHistoryImpact,
): Response {
  return Response.json(
    { error: code, impact },
    { status: code === "learner_history_delete_forbidden" ? 403 : 409, headers: { "Cache-Control": "no-store" } },
  );
}

export type LearnerHistoryBlock = { code: LearnerHistoryErrorCode; impact: LearnerHistoryImpact };

/** Leest een 403/409-antwoord van een verwijderactie; null als het geen leerlinghistoriek-melding is. */
export function learnerHistoryFromBody(body: unknown): LearnerHistoryBlock | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  const code = record.error;
  if (
    code !== "learner_history_delete_forbidden" &&
    code !== "learner_history_confirmation_required" &&
    code !== "course_title_mismatch"
  ) return null;
  return isLearnerHistoryImpact(record.impact) ? { code, impact: record.impact } : null;
}

type Translate = (nl: string, tr: string) => string;

/** Korte regels zoals "3 leerlingen", alleen voor wat er echt is. */
export function learnerHistoryLines(impact: LearnerHistoryImpact, t: Translate): string[] {
  const line = (count: number, one: [string, string], many: [string, string]) =>
    count === 0 ? null : `${count} ${count === 1 ? t(...one) : t(...many)}`;
  return [
    line(impact.learners, ["leerling", "öğrenci"], ["leerlingen", "öğrenci"]),
    line(impact.enrollments, ["inschrijving", "kayıt"], ["inschrijvingen", "kayıt"]),
    line(impact.lessonCompletions, ["afgeronde les", "tamamlanan ders"], ["afgeronde lessen", "tamamlanan ders"]),
    line(impact.taskSubmissions, ["ingeleverde taak met beoordeling", "teslim edilen ödev ve değerlendirmesi"], ["ingeleverde taken met beoordeling", "teslim edilen ödev ve değerlendirmesi"]),
    line(impact.quizAttempts, ["quizpoging", "test denemesi"], ["quizpogingen", "test denemesi"]),
    line(impact.awards, ["uitgereikte badge of certificaat", "verilen rozet veya sertifika"], ["uitgereikte badges en certificaten", "verilen rozet ve sertifika"]),
  ].filter((value): value is string => value !== null);
}
