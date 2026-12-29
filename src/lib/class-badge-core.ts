import { AuthorizationError, type OrganizationPermission } from "./authorization-core.ts";
import { isCourseId } from "./course-core.ts";
import type { InterfaceLanguage } from "./interface-language.ts";
import { TenantContextError, type TenantContext } from "./tenant-context-core.ts";
import { logFailure } from "./log-failure.ts";

/**
 * LMS-140 — Class badges.
 *
 * A teacher defines badges for things done in class (learning a dua or surah by heart, …) and hands them out
 * to learners. A grant gives XP once by grade; revoking it takes that XP away again.
 *
 * Part 2: a badge can have a validity in months. A grant then expires that long after the last approval,
 * unless a teacher approves it again. From `CLASS_BADGE_REVIEW_DAYS` before the end it is listed for review.
 * An expired grant stays visible as expired and keeps its XP; approving it again makes it active.
 */

export type ClassBadgeGrade = "BRONZE" | "SILVER" | "GOLD";
export const classBadgeGrades: readonly ClassBadgeGrade[] = ["BRONZE", "SILVER", "GOLD"];
export const classBadgeIcons = ["BOOK", "STAR", "MOON", "HEART", "MEDAL", "LAMP", "PEN", "HANDS"] as const;
export type ClassBadgeIcon = (typeof classBadgeIcons)[number];

/** Same XP as a trophy of the same grade. */
export const classBadgeXp: Record<ClassBadgeGrade, number> = { BRONZE: 15, SILVER: 40, GOLD: 100 };

/** Teachers, school administrators and the director. */
export const classBadgePermission: OrganizationPermission = "ASSIGN_TRAINING";

export const CLASS_BADGE_TITLE_MAX = 60;
export const CLASS_BADGE_DESCRIPTION_MAX = 300;
export const CLASS_BADGE_NOTE_MAX = 200;
export const CLASS_BADGE_AWARD_BATCH_MAX = 200;
export const CLASS_BADGE_VALIDITY_MAX = 60;
export const CLASS_BADGE_DEFAULT_VALIDITY = 12;
export const CLASS_BADGE_REVIEW_DAYS = 30;

/** Adds calendar months in UTC; the 31st of a shorter month becomes its last day. */
export function addMonths(date: Date, months: number) {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

export function classBadgeExpiry(approvedAt: Date, validityMonths: number | null) {
  return validityMonths === null ? null : addMonths(approvedAt, validityMonths);
}

/** Start of the review window: a grant expiring before this moment needs a teacher's check. */
export function classBadgeReviewHorizon(now: Date) {
  return new Date(now.getTime() + CLASS_BADGE_REVIEW_DAYS * 86_400_000);
}

export type ClassBadgeValidity = "permanent" | "valid" | "review" | "expired";

export function classBadgeValidity(expiresAt: Date | null, now: Date): ClassBadgeValidity {
  if (!expiresAt) return "permanent";
  if (expiresAt <= now) return "expired";
  return expiresAt <= classBadgeReviewHorizon(now) ? "review" : "valid";
}

export type ClassBadgeInput = {
  titleNl: string;
  titleTr: string | null;
  descriptionNl: string | null;
  descriptionTr: string | null;
  icon: ClassBadgeIcon;
  grade: ClassBadgeGrade;
  /** Months a grant stays valid after the last approval; null = forever. */
  validityMonths: number | null;
};

export type ClassBadge = ClassBadgeInput & { id: string; activeAwards: number };

export type ClassBadgeHolder = {
  awardId: string;
  membershipId: string;
  name: string;
  note: string | null;
  awardedAt: Date;
  awardedByName: string | null;
  approvedAt: Date;
  expiresAt: Date | null;
  renewalDeclined: boolean;
};

export type ClassBadgeLearner = { membershipId: string; name: string; teamIds: string[] };

export type ClassBadgeDetail = {
  badge: ClassBadge;
  holders: ClassBadgeHolder[];
  learners: ClassBadgeLearner[];
  teams: Array<{ id: string; name: string }>;
};

/** What a learner sees in a profile. */
export type LearnerClassBadge = {
  id: string;
  titleNl: string;
  titleTr: string | null;
  descriptionNl: string | null;
  descriptionTr: string | null;
  icon: ClassBadgeIcon;
  grade: ClassBadgeGrade;
  note: string | null;
  awardedAt: Date;
  awardedByName: string | null;
  expiresAt: Date | null;
};

/** A grant that needs a teacher's check: it expires within the review window or has expired. */
export type ClassBadgeReviewItem = {
  awardId: string;
  badgeId: string;
  titleNl: string;
  titleTr: string | null;
  icon: ClassBadgeIcon;
  grade: ClassBadgeGrade;
  membershipId: string;
  name: string;
  approvedAt: Date;
  expiresAt: Date;
};

export type ClassBadgeSaveResult = { kind: "saved"; badge: ClassBadge } | { kind: "not_found" } | { kind: "duplicate_title" };
export type ClassBadgeDeleteResult = "deleted" | "not_found" | "has_awards";
/** `awarded` counts new and renewed (previously expired) grants. */
export type ClassBadgeAwardResult = { kind: "awarded"; awarded: number; alreadyHeld: number } | { kind: "not_found" } | { kind: "invalid_learners" };
export type ClassBadgeRevokeResult = "revoked" | "not_found";
export type ClassBadgeRenewResult = "renewed" | "not_found";
export type ClassBadgeDeclineResult = "declined" | "not_found" | "no_expiry";

export interface ClassBadgeStore {
  list(organizationId: string): Promise<ClassBadge[]>;
  detail(organizationId: string, badgeId: string): Promise<ClassBadgeDetail | null>;
  create(organizationId: string, userId: string, input: ClassBadgeInput): Promise<ClassBadgeSaveResult>;
  update(organizationId: string, userId: string, badgeId: string, input: ClassBadgeInput): Promise<ClassBadgeSaveResult>;
  /** Only badges that were never handed out (revoked grants included) can be deleted. */
  delete(organizationId: string, userId: string, badgeId: string): Promise<ClassBadgeDeleteResult>;
  award(organizationId: string, userId: string, badgeId: string, membershipIds: string[], note: string | null): Promise<ClassBadgeAwardResult>;
  revoke(organizationId: string, userId: string, badgeId: string, awardId: string): Promise<ClassBadgeRevokeResult>;
  /** Approves a grant again: it stays valid for the badge's validity from now (forever if the badge has none). */
  renew(organizationId: string, userId: string, badgeId: string, awardId: string): Promise<ClassBadgeRenewResult>;
  /** Not renewed: the grant leaves the review list and lapses at its expiry date. */
  decline(organizationId: string, userId: string, badgeId: string, awardId: string): Promise<ClassBadgeDeclineResult>;
  /** Grants of active learners that expire within the review window or have expired, oldest first. */
  reviewQueue(organizationId: string, now: Date): Promise<ClassBadgeReviewItem[]>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function text(value: unknown, max: number, required: boolean): string | null | undefined {
  if (value === undefined || value === null) return required ? undefined : null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return required ? undefined : null;
  return trimmed.length <= max ? trimmed : undefined;
}

function multiline(value: unknown, max: number): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length <= max ? trimmed : undefined;
}

const badgeFields = new Set(["titleNl", "titleTr", "descriptionNl", "descriptionTr", "icon", "grade", "validityMonths"]);

export function parseClassBadgeInput(input: unknown): ClassBadgeInput | null {
  if (!isRecord(input) || Object.keys(input).some((key) => !badgeFields.has(key))) return null;
  const titleNl = text(input.titleNl, CLASS_BADGE_TITLE_MAX, true);
  const titleTr = text(input.titleTr, CLASS_BADGE_TITLE_MAX, false);
  const descriptionNl = multiline(input.descriptionNl, CLASS_BADGE_DESCRIPTION_MAX);
  const descriptionTr = multiline(input.descriptionTr, CLASS_BADGE_DESCRIPTION_MAX);
  const icon = classBadgeIcons.find((value) => value === input.icon);
  const grade = classBadgeGrades.find((value) => value === input.grade);
  const validityMonths = input.validityMonths ?? null;
  const validValidity = validityMonths === null
    || (Number.isInteger(validityMonths) && (validityMonths as number) >= 1 && (validityMonths as number) <= CLASS_BADGE_VALIDITY_MAX);
  if (!titleNl || titleTr === undefined || descriptionNl === undefined || descriptionTr === undefined || !icon || !grade || !validValidity) return null;
  return { titleNl, titleTr, descriptionNl, descriptionTr, icon, grade, validityMonths: validityMonths as number | null };
}

export function parseClassBadgeAwardInput(input: unknown): { membershipIds: string[]; note: string | null } | null {
  if (!isRecord(input) || Object.keys(input).some((key) => key !== "membershipIds" && key !== "note")) return null;
  const { membershipIds } = input;
  if (!Array.isArray(membershipIds) || membershipIds.length === 0 || membershipIds.length > CLASS_BADGE_AWARD_BATCH_MAX) return null;
  if (!membershipIds.every((id): id is string => typeof id === "string" && isCourseId(id))) return null;
  const note = text(input.note, CLASS_BADGE_NOTE_MAX, false);
  if (note === undefined) return null;
  return { membershipIds: [...new Set(membershipIds)], note };
}

export function classBadgeTitle(badge: { titleNl: string; titleTr: string | null }, language: InterfaceLanguage) {
  return language === "tr" && badge.titleTr ? badge.titleTr : badge.titleNl;
}

export function classBadgeDescription(badge: { descriptionNl: string | null; descriptionTr: string | null }, language: InterfaceLanguage) {
  return language === "tr" && badge.descriptionTr ? badge.descriptionTr : badge.descriptionNl;
}

const iconNames: Record<ClassBadgeIcon, readonly [string, string]> = {
  BOOK: ["Boek", "Kitap"],
  STAR: ["Ster", "Yıldız"],
  MOON: ["Maan", "Hilal"],
  HEART: ["Hart", "Kalp"],
  MEDAL: ["Medaille", "Madalya"],
  LAMP: ["Lamp", "Kandil"],
  PEN: ["Pen", "Kalem"],
  HANDS: ["Handen (dua)", "Eller (dua)"],
};

export function classBadgeIconLabel(icon: ClassBadgeIcon, language: InterfaceLanguage) {
  return iconNames[icon][language === "tr" ? 1 : 0];
}

type Dependencies = {
  requireTenantContext(): Promise<TenantContext>;
  requirePermission(organizationId: string, permission: OrganizationPermission): Promise<unknown>;
  getStore(tenant: TenantContext): Promise<ClassBadgeStore>;
  isTrustedRequest(request: Request): boolean;
  readBody(request: Request): Promise<unknown>;
};

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

type Handler = (tenant: TenantContext, store: ClassBadgeStore) => Promise<Response>;

export function createClassBadgeHandlers(dependencies: Dependencies) {
  async function run(request: Request, mutate: boolean, handler: Handler) {
    if (mutate && !dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
    try {
      const tenant = await dependencies.requireTenantContext();
      await dependencies.requirePermission(tenant.organizationId, classBadgePermission);
      return await handler(tenant, await dependencies.getStore(tenant));
    } catch (error) {
      if (error instanceof AuthorizationError || error instanceof TenantContextError) {
        return json({ error: error.code }, error.status);
      }
      logFailure("Class badge request failed.", error);
      return json({ error: "class_badges_unavailable" }, 503);
    }
  }

  const notFound = () => json({ error: "class_badge_not_found" }, 404);
  const invalid = () => json({ error: "invalid_request" }, 400);
  const saved = (result: ClassBadgeSaveResult, status: number) => {
    if (result.kind === "not_found") return notFound();
    if (result.kind === "duplicate_title") return json({ error: "duplicate_title" }, 409);
    return json({ badge: result.badge }, status);
  };

  return {
    list: (request: Request) => run(request, false, async (tenant, store) => json({ badges: await store.list(tenant.organizationId) })),

    create: (request: Request) => run(request, true, async (tenant, store) => {
      const input = parseClassBadgeInput(await dependencies.readBody(request));
      if (!input) return invalid();
      return saved(await store.create(tenant.organizationId, tenant.userId, input), 201);
    }),

    update: (request: Request, badgeId: string) => run(request, true, async (tenant, store) => {
      if (!isCourseId(badgeId)) return notFound();
      const input = parseClassBadgeInput(await dependencies.readBody(request));
      if (!input) return invalid();
      return saved(await store.update(tenant.organizationId, tenant.userId, badgeId, input), 200);
    }),

    delete: (request: Request, badgeId: string) => run(request, true, async (tenant, store) => {
      if (!isCourseId(badgeId)) return notFound();
      const result = await store.delete(tenant.organizationId, tenant.userId, badgeId);
      if (result === "not_found") return notFound();
      if (result === "has_awards") return json({ error: "has_awards" }, 409);
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }),

    award: (request: Request, badgeId: string) => run(request, true, async (tenant, store) => {
      if (!isCourseId(badgeId)) return notFound();
      const input = parseClassBadgeAwardInput(await dependencies.readBody(request));
      if (!input) return invalid();
      const result = await store.award(tenant.organizationId, tenant.userId, badgeId, input.membershipIds, input.note);
      if (result.kind === "not_found") return notFound();
      if (result.kind === "invalid_learners") return json({ error: "invalid_learners" }, 422);
      return json({ awarded: result.awarded, alreadyHeld: result.alreadyHeld });
    }),

    revoke: (request: Request, badgeId: string, awardId: string) => run(request, true, async (tenant, store) => {
      if (!isCourseId(badgeId) || !isCourseId(awardId)) return notFound();
      const result = await store.revoke(tenant.organizationId, tenant.userId, badgeId, awardId);
      if (result === "not_found") return json({ error: "class_badge_award_not_found" }, 404);
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }),

    renew: (request: Request, badgeId: string, awardId: string) => run(request, true, async (tenant, store) => {
      if (!isCourseId(badgeId) || !isCourseId(awardId)) return notFound();
      const result = await store.renew(tenant.organizationId, tenant.userId, badgeId, awardId);
      if (result === "not_found") return json({ error: "class_badge_award_not_found" }, 404);
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }),

    decline: (request: Request, badgeId: string, awardId: string) => run(request, true, async (tenant, store) => {
      if (!isCourseId(badgeId) || !isCourseId(awardId)) return notFound();
      const result = await store.decline(tenant.organizationId, tenant.userId, badgeId, awardId);
      if (result === "not_found") return json({ error: "class_badge_award_not_found" }, 404);
      if (result === "no_expiry") return json({ error: "no_expiry" }, 409);
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }),
  };
}
