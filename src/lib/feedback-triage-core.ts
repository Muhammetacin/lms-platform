import type {
  FeedbackCategory,
  FeedbackEpicStatus,
  FeedbackPriority,
  FeedbackStatus,
  OrganizationRole,
} from "../generated/prisma/enums.ts";
import {
  FEEDBACK_LIMITS,
  feedbackAttachmentHeaders,
  feedbackCategories,
  feedbackPriorities,
  feedbackStatuses,
  isFeedbackId,
  parseFeedbackComment,
  type FeedbackAttachmentFile,
  type FeedbackAttachmentInfo,
  type FeedbackContext,
} from "./feedback-core.ts";
import { logFailure } from "./log-failure.ts";

/**
 * LMS-144 (#148): triage door de platformbeheerder, over alle scholen heen.
 * Wachtrij met filters, sorteren, status/prioriteit/categorie, epics, bulk, duplicaten en interne notities.
 */

export const feedbackEpicStatuses = ["OPEN", "IN_PROGRESS", "DONE"] as const satisfies readonly FeedbackEpicStatus[];
export const feedbackSorts = ["newest", "oldest", "priority", "updated"] as const;
export type FeedbackSort = (typeof feedbackSorts)[number];
export const FEEDBACK_PAGE_SIZE = 50;
export const FEEDBACK_EPIC_TITLE_MAX = 120;
export const FEEDBACK_EPIC_DESCRIPTION_MAX = 2000;
/** How far a duplicate chain is followed to its original. */
export const FEEDBACK_DUPLICATE_DEPTH = 20;

export type FeedbackQueueFilters = {
  status: FeedbackStatus | "open" | "closed" | null;
  category: FeedbackCategory | null;
  priority: FeedbackPriority | "none" | null;
  organizationId: string | null;
  epicId: string | "none" | null;
  q: string | null;
  sort: FeedbackSort;
  page: number;
};

export type FeedbackQueueItem = {
  id: string;
  number: number;
  title: string;
  category: FeedbackCategory;
  status: FeedbackStatus;
  priority: FeedbackPriority | null;
  organizationId: string;
  organizationName: string;
  epicId: string | null;
  epicTitle: string | null;
  authorName: string | null;
  attachmentCount: number;
  duplicateOfNumber: number | null;
  createdAt: Date;
  updatedAt: Date;
};

export type FeedbackQueue = {
  tickets: FeedbackQueueItem[];
  total: number;
  page: number;
  pageSize: number;
  /** Over all tickets, not only the filtered page. */
  counts: Record<FeedbackStatus, number>;
  /** Open bugs with priority high or urgent. */
  urgentOpenBugs: number;
};

export type FeedbackTriageEntry = {
  id: string;
  kind: "COMMENT" | "INTERNAL_NOTE" | "STATUS_CHANGE" | "PRIORITY_CHANGE" | "CATEGORY_CHANGE" | "EPIC_CHANGE" | "DUPLICATE";
  body: string | null;
  fromValue: string | null;
  toValue: string | null;
  authorName: string | null;
  authorIsPlatformAdmin: boolean;
  createdAt: Date;
};

export type FeedbackTriageTicket = Omit<FeedbackQueueItem, "attachmentCount"> & {
  description: string;
  stepsToReproduce: string | null;
  expected: string | null;
  actual: string | null;
  authorEmail: string | null;
  authorRole: OrganizationRole | null;
  courseId: string | null;
  lessonId: string | null;
  courseTitle: string | null;
  lessonTitle: string | null;
  context: FeedbackContext;
  duplicateOfId: string | null;
  duplicates: Array<{ id: string; number: number; title: string }>;
  closedAt: Date | null;
  attachments: FeedbackAttachmentInfo[];
  timeline: FeedbackTriageEntry[];
};

export type FeedbackEpic = {
  id: string;
  title: string;
  description: string | null;
  status: FeedbackEpicStatus;
  ticketCount: number;
  closedCount: number;
  createdAt: Date;
};

/** One change; omitted fields stay as they are. `duplicateOfId` only together with status DUPLICATE. */
export type FeedbackChange = {
  status?: FeedbackStatus;
  priority?: FeedbackPriority | null;
  category?: FeedbackCategory;
  epicId?: string | null;
  duplicateOfId?: string;
};

export type FeedbackChangeResult =
  | { kind: "updated"; ticket: FeedbackTriageTicket }
  | { kind: "not_found" }
  | { kind: "invalid_epic" }
  | { kind: "invalid_duplicate" }
  | { kind: "needs_lesson" };

export type FeedbackBulkResult = { kind: "updated"; updated: number } | { kind: "not_found"; missing: string[] } | { kind: "invalid_epic" };
export type FeedbackEpicInput = { title: string; description: string | null; status: FeedbackEpicStatus };

export interface FeedbackTriageStore {
  queue(filters: FeedbackQueueFilters): Promise<FeedbackQueue>;
  get(ticketId: string): Promise<FeedbackTriageTicket | null>;
  change(actorUserId: string, ticketId: string, change: FeedbackChange): Promise<FeedbackChangeResult>;
  bulk(actorUserId: string, ticketIds: string[], change: Omit<FeedbackChange, "duplicateOfId" | "category">): Promise<FeedbackBulkResult>;
  comment(actorUserId: string, ticketId: string, body: string, internal: boolean): Promise<FeedbackTriageEntry | null>;
  deleteTicket(ticketId: string): Promise<boolean>;
  readAttachment(ticketId: string, attachmentId: string): Promise<FeedbackAttachmentFile | null>;
  deleteAttachment(ticketId: string, attachmentId: string): Promise<boolean>;
  epics(): Promise<FeedbackEpic[]>;
  /** Schools that have at least one ticket, for the school filter. */
  schools(): Promise<Array<{ id: string; name: string }>>;
  createEpic(input: FeedbackEpicInput): Promise<FeedbackEpic>;
  updateEpic(epicId: string, input: FeedbackEpicInput): Promise<FeedbackEpic | null>;
  /** Removes screenshots of tickets closed before the cutoff; returns how many. */
  purgeAttachments(cutoff: Date): Promise<number>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function pick<T extends string>(list: readonly T[], value: unknown): T | undefined {
  return list.find((item) => item === value);
}

export function parseFeedbackQueueFilters(params: URLSearchParams): FeedbackQueueFilters {
  const status = params.get("status");
  const priority = params.get("priority");
  const epicId = params.get("epic");
  const organizationId = params.get("school");
  const q = params.get("q")?.trim().slice(0, 120) || null;
  const page = Number(params.get("page"));
  return {
    status: status === "open" || status === "closed" ? status : pick(feedbackStatuses, status) ?? null,
    category: pick(feedbackCategories, params.get("category")) ?? null,
    priority: priority === "none" ? "none" : pick(feedbackPriorities, priority) ?? null,
    organizationId: isFeedbackId(organizationId) ? organizationId : null,
    epicId: epicId === "none" ? "none" : isFeedbackId(epicId) ? epicId : null,
    q,
    sort: pick(feedbackSorts, params.get("sort")) ?? "newest",
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
  };
}

/** "KD-0042", "kd42" or "42" → 42. */
export function feedbackNumberQuery(q: string | null) {
  const match = q ? /^(?:kd-?)?0*(\d{1,9})$/i.exec(q) : null;
  return match ? Number(match[1]) : null;
}

const changeFields = new Set(["status", "priority", "category", "epicId", "duplicateOfId"]);

export function parseFeedbackChange(input: unknown): FeedbackChange | null {
  if (!isRecord(input) || Object.keys(input).length === 0 || Object.keys(input).some((key) => !changeFields.has(key))) return null;
  const change: FeedbackChange = {};
  if ("status" in input) {
    const status = pick(feedbackStatuses, input.status);
    if (!status) return null;
    change.status = status;
  }
  if ("priority" in input) {
    if (input.priority === null) change.priority = null;
    else {
      const priority = pick(feedbackPriorities, input.priority);
      if (!priority) return null;
      change.priority = priority;
    }
  }
  if ("category" in input) {
    const category = pick(feedbackCategories, input.category);
    if (!category) return null;
    change.category = category;
  }
  if ("epicId" in input) {
    if (input.epicId !== null && !isFeedbackId(input.epicId)) return null;
    change.epicId = input.epicId as string | null;
  }
  if ("duplicateOfId" in input) {
    if (!isFeedbackId(input.duplicateOfId) || change.status !== "DUPLICATE") return null;
    change.duplicateOfId = input.duplicateOfId;
  }
  // Marking a duplicate always names the original.
  if (change.status === "DUPLICATE" && !change.duplicateOfId) return null;
  return change;
}

export function parseFeedbackBulk(input: unknown): { ticketIds: string[]; change: Omit<FeedbackChange, "duplicateOfId" | "category"> } | null {
  if (!isRecord(input) || Object.keys(input).some((key) => !["ticketIds", "status", "priority", "epicId"].includes(key))) return null;
  const { ticketIds, ...rest } = input;
  if (!Array.isArray(ticketIds) || ticketIds.length === 0 || ticketIds.length > FEEDBACK_LIMITS.bulkMax) return null;
  if (!ticketIds.every(isFeedbackId)) return null;
  const change = parseFeedbackChange(rest);
  // Duplicates need one original per ticket: not in bulk.
  if (!change || change.status === "DUPLICATE") return null;
  return { ticketIds: [...new Set(ticketIds as string[])], change };
}

export function parseFeedbackTriageComment(input: unknown): { body: string; internal: boolean } | null {
  if (!isRecord(input) || typeof (input.internal ?? false) !== "boolean") return null;
  const { internal, ...rest } = input;
  const body = parseFeedbackComment(rest);
  return body ? { body, internal: internal === true } : null;
}

export function parseFeedbackEpicInput(input: unknown): FeedbackEpicInput | null {
  if (!isRecord(input) || Object.keys(input).some((key) => !["title", "description", "status"].includes(key))) return null;
  if (typeof input.title !== "string") return null;
  const title = input.title.trim().replace(/\s+/g, " ");
  if (!title || title.length > FEEDBACK_EPIC_TITLE_MAX) return null;
  let description: string | null = null;
  if (input.description !== undefined && input.description !== null) {
    if (typeof input.description !== "string" || input.description.trim().length > FEEDBACK_EPIC_DESCRIPTION_MAX) return null;
    description = input.description.trim() || null;
  }
  const status = input.status === undefined ? "OPEN" : pick(feedbackEpicStatuses, input.status);
  if (!status) return null;
  return { title, description, status };
}

export type FeedbackTriageDependencies = {
  /** Throws an access error unless the signed-in account is the platformbeheerder; returns its user id. */
  requirePlatformAdmin(): Promise<string>;
  getStore(): Promise<FeedbackTriageStore>;
  isTrustedRequest(request: Request, contentType?: string): boolean;
  readBody(request: Request, maxBytes: number): Promise<unknown>;
  accessErrorStatus(error: unknown): { status: number; code: string } | null;
};

const noStore = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: noStore });
const empty = (status: number) => new Response(null, { status, headers: noStore });

export function createFeedbackTriageHandlers(dependencies: FeedbackTriageDependencies) {
  async function run(request: Request, mutate: boolean, handler: (actorUserId: string, store: FeedbackTriageStore) => Promise<Response>) {
    if (mutate && !dependencies.isTrustedRequest(request, "application/json")) return json({ error: "invalid_request" }, 403);
    try {
      const actorUserId = await dependencies.requirePlatformAdmin();
      return await handler(actorUserId, await dependencies.getStore());
    } catch (error) {
      const access = dependencies.accessErrorStatus(error);
      if (access) return json({ error: access.code }, access.status);
      logFailure("Feedback triage request failed.", error);
      return json({ error: "feedback_unavailable" }, 503);
    }
  }
  const notFound = () => json({ error: "feedback_not_found" }, 404);
  const invalid = () => json({ error: "invalid_request" }, 400);
  const body = (request: Request) => dependencies.readBody(request, 16 * 1024);

  return {
    queue: (request: Request) => run(request, false, async (_actor, store) =>
      json(await store.queue(parseFeedbackQueueFilters(new URL(request.url).searchParams)))),
    get: (request: Request, ticketId: string) => run(request, false, async (_actor, store) => {
      if (!isFeedbackId(ticketId)) return notFound();
      const ticket = await store.get(ticketId);
      return ticket ? json({ ticket }) : notFound();
    }),
    change: (request: Request, ticketId: string) => run(request, true, async (actor, store) => {
      if (!isFeedbackId(ticketId)) return notFound();
      const change = parseFeedbackChange(await body(request));
      if (!change) return invalid();
      const result = await store.change(actor, ticketId, change);
      if (result.kind === "not_found") return notFound();
      if (result.kind !== "updated") return json({ error: result.kind }, 422);
      return json({ ticket: result.ticket });
    }),
    bulk: (request: Request) => run(request, true, async (actor, store) => {
      const input = parseFeedbackBulk(await body(request));
      if (!input) return invalid();
      const result = await store.bulk(actor, input.ticketIds, input.change);
      if (result.kind === "not_found") return json({ error: "feedback_not_found", missing: result.missing }, 404);
      if (result.kind === "invalid_epic") return json({ error: "invalid_epic" }, 422);
      return json({ updated: result.updated });
    }),
    comment: (request: Request, ticketId: string) => run(request, true, async (actor, store) => {
      if (!isFeedbackId(ticketId)) return notFound();
      const input = parseFeedbackTriageComment(await body(request));
      if (!input) return invalid();
      const entry = await store.comment(actor, ticketId, input.body, input.internal);
      return entry ? json({ entry }, 201) : notFound();
    }),
    deleteTicket: (request: Request, ticketId: string) => run(request, true, async (_actor, store) => {
      if (!isFeedbackId(ticketId)) return notFound();
      return (await store.deleteTicket(ticketId)) ? empty(204) : notFound();
    }),
    download: (request: Request, ticketId: string, attachmentId: string) => run(request, false, async (_actor, store) => {
      if (!isFeedbackId(ticketId) || !isFeedbackId(attachmentId)) return empty(404);
      const file = await store.readAttachment(ticketId, attachmentId);
      return file ? new Response(new Uint8Array(file.bytes), { headers: feedbackAttachmentHeaders(file) }) : empty(404);
    }),
    deleteAttachment: (request: Request, ticketId: string, attachmentId: string) => run(request, true, async (_actor, store) => {
      if (!isFeedbackId(ticketId) || !isFeedbackId(attachmentId)) return notFound();
      return (await store.deleteAttachment(ticketId, attachmentId)) ? empty(204) : notFound();
    }),
    epics: (request: Request) => run(request, false, async (_actor, store) => json({ epics: await store.epics() })),
    createEpic: (request: Request) => run(request, true, async (_actor, store) => {
      const input = parseFeedbackEpicInput(await body(request));
      return input ? json({ epic: await store.createEpic(input) }, 201) : invalid();
    }),
    updateEpic: (request: Request, epicId: string) => run(request, true, async (_actor, store) => {
      if (!isFeedbackId(epicId)) return json({ error: "epic_not_found" }, 404);
      const input = parseFeedbackEpicInput(await body(request));
      if (!input) return invalid();
      const epic = await store.updateEpic(epicId, input);
      return epic ? json({ epic }) : json({ error: "epic_not_found" }, 404);
    }),
  };
}
