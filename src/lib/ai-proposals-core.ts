import { AuthorizationError, type OrganizationPermission } from "./authorization-core.ts";
import { isCourseId } from "./course-core.ts";
import { AI_PROPOSAL_KEEP_DAYS } from "./retention-core.ts";
import { TenantContextError, type TenantContext } from "./tenant-context-core.ts";
import { logFailure } from "./log-failure.ts";

/**
 * v1.6.0 AI-werkplek, tab "Eerder gemaakt": every AI proposal of the school with who made it, when and
 * what became of it. A teacher sees only their own proposals; the schoolbeheerder and directeur see all.
 * A proposal that is not added disappears after 30 days (see retention). Never shows cost, tokens or model.
 */

export type AiProposalKind = "QUIZ" | "TEST" | "EXAM" | "CROSSWORD" | "TASK" | "COURSE";

/** review: nog nakijken; applied: toegevoegd aan een les; course_created: cursus in concept. */
export type AiProposalStatus = "pending" | "review" | "applied" | "course_created" | "discarded" | "failed";

export type AiProposalFilter = "all" | "review" | "applied";

export type AiProposalSummary = {
  id: string;
  kind: AiProposalKind;
  status: AiProposalStatus;
  /** Lesson title for a quiz or task, course title or topic for a course outline. */
  title: string;
  authorName: string;
  mine: boolean;
  createdAt: string;
  courseId: string | null;
  courseTitle: string | null;
  lessonId: string | null;
  lessonTitle: string | null;
};

export type AiProposalDetail = AiProposalSummary & {
  /** The teacher's own choices (number of questions, language…), to make it again. Never learner data. */
  options: Record<string, unknown>;
  /** The proposal itself while it can still be reviewed or was added; null after it was thrown away. */
  output: unknown | null;
};

export type AiProposalList = {
  proposals: AiProposalSummary[];
  counts: Record<AiProposalFilter, number>;
};

/** One stored generation, as the store reads it. */
export type AiProposalRecord = {
  id: string;
  userId: string;
  authorName: string;
  kind: "QUIZ" | "TASK" | "COURSE";
  status: "PENDING" | "DRAFT" | "APPLIED" | "DISCARDED" | "FAILED";
  request: unknown;
  output: unknown;
  createdAt: Date;
  /** The lesson the quiz or task was made for, when it still exists. */
  target: { courseId: string; courseTitle: string; lessonId: string; lessonTitle: string } | null;
};

export interface AiProposalStore {
  /** Proposals created since `since` plus all added ones, newest first; only this author's when authorId is set. */
  list(organizationId: string, query: { authorId: string | null; since: Date; limit: number }): Promise<AiProposalRecord[]>;
  get(organizationId: string, id: string): Promise<AiProposalRecord | null>;
  /** Moves a proposal still waiting for review to DISCARDED and removes its content. */
  discard(organizationId: string, id: string): Promise<boolean>;
}

export const AI_PROPOSAL_LIST_LIMIT = 200;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function aiProposalKind(record: Pick<AiProposalRecord, "kind" | "request">): AiProposalKind {
  if (record.kind !== "QUIZ") return record.kind;
  const kind = isRecord(record.request) ? record.request.kind : undefined;
  return kind === "TEST" || kind === "EXAM" || kind === "CROSSWORD" ? kind : "QUIZ";
}

export function aiProposalStatus(record: Pick<AiProposalRecord, "kind" | "status">): AiProposalStatus {
  switch (record.status) {
    case "PENDING": return "pending";
    case "DRAFT": return "review";
    case "APPLIED": return record.kind === "COURSE" ? "course_created" : "applied";
    case "DISCARDED": return "discarded";
    default: return "failed";
  }
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function aiProposalTitle(record: Pick<AiProposalRecord, "kind" | "request" | "output" | "target">) {
  if (record.kind === "COURSE") {
    const outline = isRecord(record.output) ? text(record.output.title) : null;
    const topic = isRecord(record.request) ? text(record.request.topic) : null;
    return (outline ?? topic ?? "").slice(0, 200);
  }
  return record.target?.lessonTitle ?? "";
}

const keptOptions = ["questionCount", "difficulty", "language", "questionTypes", "kind", "focus", "topic", "audience", "goals",
  "moduleCount", "lessonsPerModule", "sourceLessonIds"];

/** Only the teacher's own choices leave the server, nothing else from the stored request. */
export function aiProposalOptions(request: unknown): Record<string, unknown> {
  if (!isRecord(request)) return {};
  return Object.fromEntries(keptOptions.filter((key) => key in request).map((key) => [key, request[key]]));
}

export function summarizeAiProposal(record: AiProposalRecord, viewerId: string): AiProposalSummary {
  return {
    id: record.id,
    kind: aiProposalKind(record),
    status: aiProposalStatus(record),
    title: aiProposalTitle(record),
    authorName: record.authorName,
    mine: record.userId === viewerId,
    createdAt: record.createdAt.toISOString(),
    courseId: record.target?.courseId ?? null,
    courseTitle: record.target?.courseTitle ?? null,
    lessonId: record.target?.lessonId ?? null,
    lessonTitle: record.target?.lessonTitle ?? null,
  };
}

export function countAiProposals(proposals: AiProposalSummary[]): Record<AiProposalFilter, number> {
  return {
    all: proposals.length,
    review: proposals.filter(({ status }) => status === "review").length,
    applied: proposals.filter(({ status }) => status === "applied" || status === "course_created").length,
  };
}

export function filterAiProposals(proposals: AiProposalSummary[], filter: AiProposalFilter) {
  if (filter === "review") return proposals.filter(({ status }) => status === "review");
  if (filter === "applied") return proposals.filter(({ status }) => status === "applied" || status === "course_created");
  return proposals;
}

export function parseAiProposalFilter(value: string | null | undefined): AiProposalFilter {
  return value === "review" || value === "applied" ? value : "all";
}

/** The schoolbeheerder and the directeur (also the platform administrator working as directeur) see every proposal. */
export function seesAllAiProposals(role: TenantContext["role"]) {
  return role === "ADMIN" || role === "OWNER";
}

export function aiProposalWindowStart(now: Date) {
  return new Date(now.getTime() - AI_PROPOSAL_KEEP_DAYS * 24 * 60 * 60 * 1000);
}

/** A proposal that was not added is only visible for 30 days, even before the nightly cleanup ran. */
function visible(record: AiProposalRecord, now: Date) {
  return record.status === "APPLIED" || record.createdAt >= aiProposalWindowStart(now);
}

export type AiProposalDependencies = {
  requireTenantContext(): Promise<TenantContext>;
  requirePermission(organizationId: string, permission: OrganizationPermission): Promise<unknown>;
  getStore(): Promise<AiProposalStore>;
  now?(): Date;
};

async function viewer(dependencies: AiProposalDependencies) {
  const tenant = await dependencies.requireTenantContext();
  await dependencies.requirePermission(tenant.organizationId, "MANAGE_COURSES");
  return tenant;
}

export async function listAiProposals(dependencies: AiProposalDependencies): Promise<AiProposalList> {
  const tenant = await viewer(dependencies);
  const now = dependencies.now?.() ?? new Date();
  const store = await dependencies.getStore();
  const records = await store.list(tenant.organizationId, {
    authorId: seesAllAiProposals(tenant.role) ? null : tenant.userId,
    since: aiProposalWindowStart(now),
    limit: AI_PROPOSAL_LIST_LIMIT,
  });
  const proposals = records.filter((record) => visible(record, now)).map((record) => summarizeAiProposal(record, tenant.userId));
  return { proposals, counts: countAiProposals(proposals) };
}

async function readable(dependencies: AiProposalDependencies, id: string) {
  const tenant = await viewer(dependencies);
  if (!isCourseId(id)) return null;
  const now = dependencies.now?.() ?? new Date();
  const store = await dependencies.getStore();
  const record = await store.get(tenant.organizationId, id);
  // Someone else's proposal looks the same as one that does not exist.
  if (!record || !visible(record, now)) return null;
  if (record.userId !== tenant.userId && !seesAllAiProposals(tenant.role)) return null;
  return { tenant, store, record };
}

export async function getAiProposal(dependencies: AiProposalDependencies, id: string): Promise<AiProposalDetail | null> {
  const found = await readable(dependencies, id);
  if (!found) return null;
  const { record, tenant } = found;
  const keepsOutput = record.status === "DRAFT" || record.status === "APPLIED";
  return {
    ...summarizeAiProposal(record, tenant.userId),
    options: aiProposalOptions(record.request),
    output: keepsOutput ? record.output ?? null : null,
  };
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function errorResponse(error: unknown) {
  if (error instanceof AuthorizationError || error instanceof TenantContextError) {
    return json({ error: error.code }, error.status);
  }
  logFailure("AI proposal request could not be completed.", error);
  return json({ error: "ai_proposals_unavailable" }, 503);
}

export function createAiProposalHandlers(dependencies: AiProposalDependencies & { isTrustedRequest(request: Request): boolean }) {
  return {
    async list(request: Request) {
      try {
        const result = await listAiProposals(dependencies);
        const filter = parseAiProposalFilter(new URL(request.url).searchParams.get("status"));
        return json({ proposals: filterAiProposals(result.proposals, filter), counts: result.counts });
      } catch (error) {
        return errorResponse(error);
      }
    },

    async get(_request: Request, id: string) {
      try {
        const proposal = await getAiProposal(dependencies, id);
        return proposal ? json({ proposal }) : json({ error: "ai_generation_not_found" }, 404);
      } catch (error) {
        return errorResponse(error);
      }
    },

    /** Weggooien: the author, or the schoolbeheerder or directeur. Only a proposal still waiting for review. */
    async discard(request: Request, id: string) {
      if (!dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
      try {
        const found = await readable(dependencies, id);
        if (!found || found.record.status !== "DRAFT") return json({ error: "ai_generation_not_found" }, 404);
        const discarded = await found.store.discard(found.tenant.organizationId, id);
        return discarded ? json({ success: true }) : json({ error: "ai_generation_not_found" }, 404);
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}
