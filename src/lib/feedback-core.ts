import type {
  FeedbackCategory,
  FeedbackPriority,
  FeedbackStatus,
} from "../generated/prisma/enums.ts";
import { interfaceText, type InterfaceLanguage } from "./interface-language.ts";
import { logFailure } from "./log-failure.ts";

/** LMS-142 (#145): meldingen en tickets. Vaste regels die database, API en schermen delen. */

export const feedbackCategories = ["BUG", "FEATURE", "CHANGE", "UX", "QUESTION", "LESSON_CONTENT"] as const satisfies readonly FeedbackCategory[];
export const feedbackStatuses = ["NEW", "IN_REVIEW", "PLANNED", "IN_PROGRESS", "DELIVERED", "REJECTED", "DUPLICATE"] as const satisfies readonly FeedbackStatus[];
export const feedbackPriorities = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const satisfies readonly FeedbackPriority[];

/** A ticket in one of these is closed: `closedAt` is set and the screenshot retention clock runs. */
export const closedFeedbackStatuses: readonly FeedbackStatus[] = ["DELIVERED", "REJECTED", "DUPLICATE"];

export const FEEDBACK_LIMITS = {
  titleMax: 120,
  descriptionMax: 5000,
  bugFieldMax: 3000,
  commentMax: 3000,
  pagePathMax: 500,
  userAgentMax: 400,
  attachmentMaxBytes: 5 * 1024 * 1024,
  attachmentsPerTicket: 5,
  bulkMax: 100,
} as const;

export const feedbackAttachmentTypes = ["image/png", "image/jpeg", "image/webp"] as const;

/** Screenshots are wiped this many months after a ticket is closed; the text stays (besluit Muhammet 12-12-2026). */
export const FEEDBACK_ATTACHMENT_RETENTION_MONTHS = 6;

export function isClosedFeedbackStatus(status: FeedbackStatus) {
  return closedFeedbackStatuses.includes(status);
}

export function feedbackAttachmentCutoff(now: Date, months = FEEDBACK_ATTACHMENT_RETENTION_MONTHS) {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
  return cutoff;
}

export function feedbackTicketCode(number: number) {
  return `KD-${String(number).padStart(4, "0")}`;
}

export function feedbackCategoryLabel(category: FeedbackCategory, language: InterfaceLanguage) {
  const t = interfaceText(language);
  return {
    BUG: t("Bug", "Hata"),
    FEATURE: t("Nieuwe feature", "Yeni özellik"),
    CHANGE: t("Wijziging bestaande feature", "Mevcut özellikte değişiklik"),
    UX: t("UX/verbetering", "Kullanım/iyileştirme"),
    QUESTION: t("Vraag", "Soru"),
    LESSON_CONTENT: t("Fout in lesinhoud", "Ders içeriğinde hata"),
  }[category];
}

export function feedbackStatusLabel(status: FeedbackStatus, language: InterfaceLanguage) {
  const t = interfaceText(language);
  return {
    NEW: t("Nieuw", "Yeni"),
    IN_REVIEW: t("In beoordeling", "İnceleniyor"),
    PLANNED: t("Gepland", "Planlandı"),
    IN_PROGRESS: t("In uitvoering", "Yapılıyor"),
    DELIVERED: t("Opgeleverd", "Tamamlandı"),
    REJECTED: t("Afgewezen", "Reddedildi"),
    DUPLICATE: t("Duplicaat", "Mükerrer"),
  }[status];
}

export function feedbackPriorityLabel(priority: FeedbackPriority, language: InterfaceLanguage) {
  const t = interfaceText(language);
  return {
    LOW: t("Laag", "Düşük"),
    MEDIUM: t("Normaal", "Normal"),
    HIGH: t("Hoog", "Yüksek"),
    URGENT: t("Dringend", "Acil"),
  }[priority];
}

export type FeedbackStatusTone = "positive" | "neutral" | "warning" | "negative" | "info";

export function feedbackStatusTone(status: FeedbackStatus): FeedbackStatusTone {
  return {
    NEW: "info",
    IN_REVIEW: "warning",
    PLANNED: "neutral",
    IN_PROGRESS: "info",
    DELIVERED: "positive",
    REJECTED: "negative",
    DUPLICATE: "neutral",
  }[status] as FeedbackStatusTone;
}

// ---------------------------------------------------------------------------
// LMS-143: indienen, eigen meldingen volgen, reacties en screenshots.
// ---------------------------------------------------------------------------

export type FeedbackContext = {
  pagePath: string | null;
  userAgent: string | null;
  viewport: string | null;
  appVersion: string | null;
  language: string | null;
  theme: string | null;
};

export type FeedbackInput = {
  category: FeedbackCategory;
  title: string;
  description: string;
  stepsToReproduce: string | null;
  expected: string | null;
  actual: string | null;
  courseId: string | null;
  lessonId: string | null;
  context: FeedbackContext;
};

/** Timeline line as the submitter (or the directeur) sees it. */
export type FeedbackTimelineEntry = {
  id: string;
  kind: "COMMENT" | "STATUS_CHANGE" | "CATEGORY_CHANGE" | "DUPLICATE";
  body: string | null;
  fromValue: string | null;
  toValue: string | null;
  authorName: string | null;
  authorIsPlatformAdmin: boolean;
  createdAt: Date;
};

export type FeedbackAttachmentInfo = { id: string; name: string; mediaType: string; size: number; createdAt: Date };

export type FeedbackTicketSummary = {
  id: string;
  number: number;
  category: FeedbackCategory;
  status: FeedbackStatus;
  title: string;
  authorName: string | null;
  isOwn: boolean;
  createdAt: Date;
  updatedAt: Date;
};

/** What a submitter or directeur sees: never the priority, the epic or internal notes. */
export type FeedbackTicketView = FeedbackTicketSummary & {
  description: string;
  stepsToReproduce: string | null;
  expected: string | null;
  actual: string | null;
  courseId: string | null;
  lessonId: string | null;
  courseTitle: string | null;
  lessonTitle: string | null;
  context: FeedbackContext;
  duplicateOfNumber: number | null;
  closedAt: Date | null;
  attachments: FeedbackAttachmentInfo[];
  timeline: FeedbackTimelineEntry[];
};

export type FeedbackViewer = {
  userId: string;
  organizationId: string;
  /** Directeur (or platformbeheerder acting as one): reads every ticket of the school. */
  canViewSchool: boolean;
};

export type FeedbackCreateResult = { kind: "created"; ticket: FeedbackTicketView } | { kind: "invalid_lesson" } | { kind: "invalid_course" };
export type FeedbackCommentResult = { kind: "added"; entry: FeedbackTimelineEntry } | { kind: "not_found" } | { kind: "forbidden" };
export type FeedbackAttachmentAddResult =
  | { kind: "added"; attachment: FeedbackAttachmentInfo }
  | { kind: "not_found" }
  | { kind: "forbidden" }
  | { kind: "closed" }
  | { kind: "too_many" };
export type FeedbackAttachmentFile = { name: string; mediaType: string; bytes: Uint8Array };
export type FeedbackAttachmentDeleteResult = "deleted" | "not_found" | "forbidden" | "closed";

/** Courses and lessons of the school, to pick the lesson of a "Fout in lesinhoud" report. */
export type FeedbackLessonOption = { courseId: string; courseTitle: string; lessons: Array<{ id: string; title: string }> };

export interface FeedbackStore {
  lessonOptions(viewer: FeedbackViewer): Promise<FeedbackLessonOption[]>;
  create(viewer: FeedbackViewer, input: FeedbackInput): Promise<FeedbackCreateResult>;
  /** Own tickets in this school, or every ticket of the school with `scope: "school"`; newest first. */
  list(viewer: FeedbackViewer, scope: "mine" | "school"): Promise<FeedbackTicketSummary[]>;
  get(viewer: FeedbackViewer, ticketId: string): Promise<FeedbackTicketView | null>;
  /** Only the submitter reacts on a ticket here; the platformbeheerder reacts through triage (LMS-144). */
  addComment(viewer: FeedbackViewer, ticketId: string, body: string): Promise<FeedbackCommentResult>;
  addAttachment(viewer: FeedbackViewer, ticketId: string, file: FeedbackAttachmentFile): Promise<FeedbackAttachmentAddResult>;
  readAttachment(viewer: FeedbackViewer, ticketId: string, attachmentId: string): Promise<FeedbackAttachmentFile | null>;
  deleteAttachment(viewer: FeedbackViewer, ticketId: string, attachmentId: string): Promise<FeedbackAttachmentDeleteResult>;
}

/** JSON body limit for a new ticket: description + three bug fields, in UTF-8, with room to spare. */
export const FEEDBACK_MAX_BODY_BYTES = 64 * 1024;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isFeedbackId = (value: unknown): value is string => typeof value === "string" && uuidPattern.test(value);

/** Single line: whitespace collapsed. `undefined` = invalid. */
function line(value: unknown, max: number, required: boolean): string | null | undefined {
  if (value === undefined || value === null) return required ? undefined : null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return required ? undefined : null;
  return trimmed.length <= max ? trimmed : undefined;
}

/** Multi-line text: line breaks kept, control characters other than tab/newline refused. */
function block(value: unknown, max: number, required: boolean): string | null | undefined {
  if (value === undefined || value === null) return required ? undefined : null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.replace(/\r\n?/g, "\n").trim();
  if (!trimmed) return required ? undefined : null;
  if (/[\u0000-\u0008\u000b-\u001f\u007f]/.test(trimmed)) return undefined;
  return trimmed.length <= max ? trimmed : undefined;
}

/** Context is best effort: a bad value is dropped, never a reason to refuse a report. */
function contextValue(value: unknown, max: number, pattern?: RegExp) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  const cut = trimmed.slice(0, max);
  return pattern && !pattern.test(cut) ? null : cut;
}

/** Path of the page only: no host, query string or fragment (those may hold tokens or names). */
export function feedbackPagePath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return null;
  const path = value.split(/[?#]/, 1)[0];
  return contextValue(path, FEEDBACK_LIMITS.pagePathMax, /^\/[\w\-./~%@]*$/);
}

export function parseFeedbackContext(value: unknown): FeedbackContext {
  const input = isRecord(value) ? value : {};
  return {
    pagePath: feedbackPagePath(input.pagePath),
    userAgent: contextValue(input.userAgent, FEEDBACK_LIMITS.userAgentMax),
    viewport: contextValue(input.viewport, 20, /^\d{2,5}x\d{2,5}$/),
    appVersion: contextValue(input.appVersion, 20, /^v?\d+\.\d+\.\d+$/),
    language: contextValue(input.language, 5, /^(nl|tr)$/),
    theme: contextValue(input.theme, 30, /^[a-z]+(-[a-z]+)?$/),
  };
}

const ticketFields = new Set(["category", "title", "description", "stepsToReproduce", "expected", "actual", "courseId", "lessonId", "context"]);

export function parseFeedbackInput(input: unknown): FeedbackInput | null {
  if (!isRecord(input) || Object.keys(input).some((key) => !ticketFields.has(key))) return null;
  const category = feedbackCategories.find((value) => value === input.category);
  const title = line(input.title, FEEDBACK_LIMITS.titleMax, true);
  const description = block(input.description, FEEDBACK_LIMITS.descriptionMax, true);
  if (!category || !title || !description) return null;
  const isBug = category === "BUG";
  const stepsToReproduce = block(input.stepsToReproduce, FEEDBACK_LIMITS.bugFieldMax, isBug);
  const expected = block(input.expected, FEEDBACK_LIMITS.bugFieldMax, isBug);
  const actual = block(input.actual, FEEDBACK_LIMITS.bugFieldMax, isBug);
  if (stepsToReproduce === undefined || expected === undefined || actual === undefined) return null;
  const courseId = input.courseId ?? null;
  const lessonId = input.lessonId ?? null;
  if ((courseId !== null && !isFeedbackId(courseId)) || (lessonId !== null && !isFeedbackId(lessonId))) return null;
  if (category === "LESSON_CONTENT" && lessonId === null) return null;
  return {
    category,
    title,
    description,
    // Bug fields only belong to a bug.
    stepsToReproduce: isBug ? stepsToReproduce : null,
    expected: isBug ? expected : null,
    actual: isBug ? actual : null,
    courseId: courseId as string | null,
    lessonId: lessonId as string | null,
    context: parseFeedbackContext(input.context),
  };
}

export function parseFeedbackComment(input: unknown): string | null {
  if (!isRecord(input) || Object.keys(input).some((key) => key !== "body")) return null;
  return block(input.body, FEEDBACK_LIMITS.commentMax, true) ?? null;
}

/** File name as shown: no path, no control characters, at most 120 characters, a sane fallback. */
export function feedbackAttachmentName(value: string | null, mediaType: string) {
  const extension = mediaType === "image/png" ? "png" : mediaType === "image/webp" ? "webp" : "jpg";
  const base = (value ?? "").split(/[\\/]/).pop() ?? "";
  const clean = base.replace(/[\u0000-\u001f\u007f"<>]/g, "").trim().slice(0, 120);
  return clean || `screenshot.${extension}`;
}

/** Headers for a private screenshot: never cached, never sniffed, never run as a page. */
export function feedbackAttachmentHeaders(file: Pick<FeedbackAttachmentFile, "name" | "mediaType">) {
  return {
    "Content-Type": file.mediaType,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
  };
}

type FeedbackTenant = { userId: string; organizationId: string; role: string };

export type FeedbackDependencies = {
  requireTenantContext(): Promise<FeedbackTenant>;
  requirePermission(organizationId: string, permission: "SUBMIT_FEEDBACK"): Promise<unknown>;
  hasPermission(organizationId: string, permission: "VIEW_SCHOOL_FEEDBACK"): Promise<boolean>;
  getStore(): Promise<FeedbackStore>;
  isTrustedRequest(request: Request, contentType?: string): boolean;
  readBody(request: Request, maxBytes: number): Promise<unknown>;
  readUpload(request: Request, limit: number): Promise<Uint8Array | null>;
  detectImageType(bytes: Uint8Array): string | null;
  /** Lets the core map access errors without importing server modules. */
  accessErrorStatus(error: unknown): { status: number; code: string } | null;
  /** Mails the new ticket to support after the response; never makes the report fail. */
  notifyCreated(viewer: FeedbackViewer, ticket: FeedbackTicketView): void;
};

const noStore = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: noStore });
const empty = (status: number) => new Response(null, { status, headers: noStore });

export function createFeedbackHandlers(dependencies: FeedbackDependencies) {
  /**
   * v1.5.4 (LMS-184): leraren en schoolbeheerders melden, volgen en beantwoorden hun eigen meldingen;
   * de store geeft hun nooit een andere melding. De hele school lezen mogen alleen de directeur en de platformbeheerder.
   */
  async function run(request: Request, trust: string | null, handler: (viewer: FeedbackViewer, store: FeedbackStore) => Promise<Response>) {
    if (trust !== null && !dependencies.isTrustedRequest(request, trust)) return json({ error: "invalid_request" }, 403);
    try {
      const tenant = await dependencies.requireTenantContext();
      await dependencies.requirePermission(tenant.organizationId, "SUBMIT_FEEDBACK");
      const canViewSchool = await dependencies.hasPermission(tenant.organizationId, "VIEW_SCHOOL_FEEDBACK");
      const viewer = { userId: tenant.userId, organizationId: tenant.organizationId, canViewSchool };
      return await handler(viewer, await dependencies.getStore());
    } catch (error) {
      const access = dependencies.accessErrorStatus(error);
      if (access) return json({ error: access.code }, access.status);
      logFailure("Feedback request failed.", error);
      return json({ error: "feedback_unavailable" }, 503);
    }
  }

  const notFound = () => json({ error: "feedback_not_found" }, 404);
  const invalid = () => json({ error: "invalid_request" }, 400);

  return {
    list: (request: Request) => run(request, null, async (viewer, store) => {
      const scope = new URL(request.url).searchParams.get("scope") === "school" ? "school" : "mine";
      if (scope === "school" && !viewer.canViewSchool) return json({ error: "forbidden" }, 403);
      return json({ tickets: await store.list(viewer, scope) });
    }),
    lessonOptions: (request: Request) => run(request, null, async (viewer, store) => json({ courses: await store.lessonOptions(viewer) })),
    create: (request: Request) => run(request, "application/json", async (viewer, store) => {
      const input = parseFeedbackInput(await dependencies.readBody(request, FEEDBACK_MAX_BODY_BYTES));
      if (!input) return invalid();
      const result = await store.create(viewer, input);
      if (result.kind === "invalid_lesson") return json({ error: "invalid_lesson" }, 422);
      if (result.kind === "invalid_course") return json({ error: "invalid_course" }, 422);
      dependencies.notifyCreated(viewer, result.ticket);
      return json({ ticket: result.ticket }, 201);
    }),
    get: (request: Request, ticketId: string) => run(request, null, async (viewer, store) => {
      if (!isFeedbackId(ticketId)) return notFound();
      const ticket = await store.get(viewer, ticketId);
      return ticket ? json({ ticket }) : notFound();
    }),
    comment: (request: Request, ticketId: string) => run(request, "application/json", async (viewer, store) => {
      if (!isFeedbackId(ticketId)) return notFound();
      const body = parseFeedbackComment(await dependencies.readBody(request, 16 * 1024));
      if (!body) return invalid();
      const result = await store.addComment(viewer, ticketId, body);
      if (result.kind === "not_found") return notFound();
      if (result.kind === "forbidden") return json({ error: "forbidden" }, 403);
      return json({ entry: result.entry }, 201);
    }),
    upload: async (request: Request, ticketId: string) => {
      const mediaType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() ?? "";
      if (!(feedbackAttachmentTypes as readonly string[]).includes(mediaType)) return json({ error: "unsupported_type" }, 415);
      return run(request, mediaType, async (viewer, store) => {
        if (!isFeedbackId(ticketId)) return notFound();
        const bytes = await dependencies.readUpload(request, FEEDBACK_LIMITS.attachmentMaxBytes);
        if (!bytes) return json({ error: "too_large" }, 413);
        if (bytes.byteLength === 0 || dependencies.detectImageType(bytes) !== mediaType) return json({ error: "unsupported_type" }, 415);
        const name = feedbackAttachmentName(new URL(request.url).searchParams.get("name"), mediaType);
        const result = await store.addAttachment(viewer, ticketId, { name, mediaType, bytes });
        if (result.kind === "not_found") return notFound();
        if (result.kind === "forbidden") return json({ error: "forbidden" }, 403);
        if (result.kind === "closed") return json({ error: "ticket_closed" }, 409);
        if (result.kind === "too_many") return json({ error: "too_many_attachments" }, 409);
        return json({ attachment: result.attachment }, 201);
      });
    },
    download: (request: Request, ticketId: string, attachmentId: string) => run(request, null, async (viewer, store) => {
      if (!isFeedbackId(ticketId) || !isFeedbackId(attachmentId)) return empty(404);
      const file = await store.readAttachment(viewer, ticketId, attachmentId);
      if (!file) return empty(404);
      return new Response(new Uint8Array(file.bytes), { headers: feedbackAttachmentHeaders(file) });
    }),
    /** The client sends `Content-Type: application/json` (no body) so the origin check applies. */
    removeAttachment: (request: Request, ticketId: string, attachmentId: string) => run(request, "application/json", async (viewer, store) => {
      if (!isFeedbackId(ticketId) || !isFeedbackId(attachmentId)) return notFound();
      const result = await store.deleteAttachment(viewer, ticketId, attachmentId);
      if (result === "not_found") return notFound();
      if (result === "forbidden") return json({ error: "forbidden" }, 403);
      if (result === "closed") return json({ error: "ticket_closed" }, 409);
      return empty(204);
    }),
  };
}
