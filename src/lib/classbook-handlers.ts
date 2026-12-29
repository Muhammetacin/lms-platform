import { AuthorizationError, type OrganizationPermission } from "./authorization-core.ts";
import {
  parseIsoDate,
  readClassAttendanceEntries,
  readClassSessionInput,
  weekRange,
  brusselsToday,
  type ClassAttendanceEntry,
  type ClassSessionInput,
  type ClassSessionView,
  type ClassbookTeam,
  type ClassbookTeamWeek,
  type LearnerClassbookWeek,
} from "./classbook-core.ts";
import { isCourseId } from "./course-core.ts";
import { TenantContextError, type TenantContext } from "./tenant-context-core.ts";
import { logFailure } from "./log-failure.ts";

/** LMS-163 (#194): API van het klasboek. Alle routes antwoorden 404 zolang de module van de school uit staat. */

export type ClassbookSaveResult =
  | { kind: "saved"; session: ClassSessionView }
  | { kind: "not_found" }
  | { kind: "future_attendance" }
  | { kind: "invalid_module" };

export type ClassbookAttendanceResult =
  | { kind: "saved"; session: ClassSessionView }
  | { kind: "not_found" }
  | { kind: "future_session" }
  | { kind: "invalid_learners" };

export interface ClassbookStore {
  isEnabled(organizationId: string): Promise<boolean>;
  listTeams(organizationId: string): Promise<ClassbookTeam[]>;
  teamWeek(organizationId: string, teamId: string, weekStart: string, weekEnd: string): Promise<ClassbookTeamWeek | null>;
  createSession(organizationId: string, userId: string, teamId: string, input: ClassSessionInput): Promise<ClassbookSaveResult>;
  updateSession(organizationId: string, userId: string, sessionId: string, input: ClassSessionInput, today: string): Promise<ClassbookSaveResult>;
  /** Whether the lesson exists and already has attendance. */
  findSession(organizationId: string, sessionId: string): Promise<{ recorded: boolean } | null>;
  /** Without `allowRecorded` a lesson with attendance is refused ("recorded"), checked under the row lock. */
  deleteSession(organizationId: string, userId: string, sessionId: string, options: { allowRecorded: boolean }): Promise<"deleted" | "not_found" | "recorded">;
  recordAttendance(organizationId: string, userId: string, sessionId: string, entries: ClassAttendanceEntry[], today: string): Promise<ClassbookAttendanceResult>;
  learnerWeek(organizationId: string, userId: string, weekStart: string, weekEnd: string, today: string): Promise<LearnerClassbookWeek | null>;
}

type Dependencies = {
  requireTenantContext(): Promise<TenantContext>;
  requirePermission(organizationId: string, permission: OrganizationPermission): Promise<unknown>;
  getStore(tenant: TenantContext): Promise<ClassbookStore>;
  isTrustedRequest(request: Request): boolean;
  readBody(request: Request, maxBytes?: number): Promise<unknown>;
  now?(): Date;
};

/** 200 leerlingen met elk een opmerking van 200 tekens past ruim. */
export const CLASSBOOK_ATTENDANCE_BODY_MAX = 96 * 1024;

const headers = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

type Handler = (tenant: TenantContext, store: ClassbookStore) => Promise<Response>;

export function createClassbookHandlers(dependencies: Dependencies) {
  const now = () => dependencies.now?.() ?? new Date();
  const disabled = () => json({ error: "classbook_disabled" }, 404);
  const notFound = () => json({ error: "class_session_not_found" }, 404);
  const invalid = (field?: string) => json(field ? { error: "invalid_request", field } : { error: "invalid_request" }, 400);

  async function run(request: Request, mutate: boolean, permission: OrganizationPermission | "learner", handler: Handler) {
    if (mutate && !dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
    try {
      const tenant = await dependencies.requireTenantContext();
      if (permission === "learner") {
        if (tenant.role !== "MEMBER") return json({ error: "forbidden" }, 403);
      } else {
        await dependencies.requirePermission(tenant.organizationId, permission);
      }
      const store = await dependencies.getStore(tenant);
      if (!await store.isEnabled(tenant.organizationId)) return disabled();
      return await handler(tenant, store);
    } catch (error) {
      if (error instanceof AuthorizationError || error instanceof TenantContextError) {
        return json({ error: error.code }, error.status);
      }
      logFailure("Classbook request failed.", error);
      return json({ error: "classbook_unavailable" }, 503);
    }
  }

  function week(request: Request) {
    const value = new URL(request.url).searchParams.get("week");
    const date = value ? parseIsoDate(value) : brusselsToday(now());
    return date ? weekRange(date) : null;
  }

  function saved(result: ClassbookSaveResult, status: number) {
    if (result.kind === "not_found") return notFound();
    if (result.kind === "future_attendance") return json({ error: "future_attendance" }, 409);
    if (result.kind === "invalid_module") return invalid("homeworkModuleId");
    return json({ session: result.session }, status);
  }

  return {
    teams: (request: Request) => run(request, false, "MANAGE_CLASSBOOK", async (tenant, store) =>
      json({ teams: await store.listTeams(tenant.organizationId) })),

    teamWeek: (request: Request, teamId: string) => run(request, false, "MANAGE_CLASSBOOK", async (tenant, store) => {
      if (!isCourseId(teamId)) return json({ error: "team_not_found" }, 404);
      const range = week(request);
      if (!range) return invalid("week");
      const result = await store.teamWeek(tenant.organizationId, teamId, range.start, range.end);
      return result ? json(result) : json({ error: "team_not_found" }, 404);
    }),

    createSession: (request: Request, teamId: string) => run(request, true, "MANAGE_CLASSBOOK", async (tenant, store) => {
      if (!isCourseId(teamId)) return json({ error: "team_not_found" }, 404);
      const body = await dependencies.readBody(request);
      const input = isRecord(body) ? readClassSessionInput(body) : null;
      if (!input?.ok) return invalid(input?.field);
      const result = await store.createSession(tenant.organizationId, tenant.userId, teamId, input.value);
      return result.kind === "not_found" ? json({ error: "team_not_found" }, 404) : saved(result, 201);
    }),

    updateSession: (request: Request, sessionId: string) => run(request, true, "MANAGE_CLASSBOOK", async (tenant, store) => {
      if (!isCourseId(sessionId)) return notFound();
      const body = await dependencies.readBody(request);
      const input = isRecord(body) ? readClassSessionInput(body) : null;
      if (!input?.ok) return invalid(input?.field);
      return saved(await store.updateSession(tenant.organizationId, tenant.userId, sessionId, input.value, brusselsToday(now())), 200);
    }),

    deleteSession: (request: Request, sessionId: string) => run(request, true, "MANAGE_CLASSBOOK", async (tenant, store) => {
      if (!isCourseId(sessionId)) return notFound();
      const session = await store.findSession(tenant.organizationId, sessionId);
      if (!session) return notFound();
      const allowRecorded = await dependencies.requirePermission(tenant.organizationId, "DELETE_RECORDED_CLASS_SESSION").then(() => true, (error: unknown) => {
        if (error instanceof AuthorizationError && error.code === "forbidden") return false;
        throw error;
      });
      const result = await store.deleteSession(tenant.organizationId, tenant.userId, sessionId, { allowRecorded });
      if (result === "not_found") return notFound();
      if (result === "recorded") return json({ error: "recorded_session" }, 403);
      return new Response(null, { status: 204, headers });
    }),

    recordAttendance: (request: Request, sessionId: string) => run(request, true, "MANAGE_CLASSBOOK", async (tenant, store) => {
      if (!isCourseId(sessionId)) return notFound();
      const body = await dependencies.readBody(request, CLASSBOOK_ATTENDANCE_BODY_MAX);
      const entries = isRecord(body) ? readClassAttendanceEntries(body.entries) : null;
      if (!entries) return invalid("entries");
      const result = await store.recordAttendance(tenant.organizationId, tenant.userId, sessionId, entries, brusselsToday(now()));
      if (result.kind === "not_found") return notFound();
      if (result.kind === "future_session") return json({ error: "future_session" }, 409);
      if (result.kind === "invalid_learners") return json({ error: "invalid_learners" }, 422);
      return json({ session: result.session });
    }),

    learnerWeek: (request: Request) => run(request, false, "learner", async (tenant, store) => {
      const range = week(request);
      if (!range) return invalid("week");
      const result = await store.learnerWeek(tenant.organizationId, tenant.userId, range.start, range.end, brusselsToday(now()));
      return result ? json(result) : json({ error: "forbidden" }, 403);
    }),
  };
}

