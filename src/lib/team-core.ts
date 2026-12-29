import { AuthorizationError, type OrganizationPermission } from "./authorization-core.ts";
import type { TenantContext } from "./tenant-context-core.ts";
import { TenantContextError } from "./tenant-context-core.ts";
import { logFailure } from "./log-failure.ts";
import { ownClassesUserId } from "./team-scope.ts";

export type TeamPlayfulness = "CALM" | "FESTIVE";

export type Team = {
  id: string;
  name: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  /** Kademe 2.0 (v1.4.20): overzicht van de klas voor de pagina Klassen. */
  playfulness: TeamPlayfulness;
  leaderboardEnabled: boolean;
  archivedAt: Date | null;
  /** Aantal actieve leerlingen (rol leerling) in de klas. */
  learnerCount: number;
  /** Namen van het actieve personeel (leraar, schoolbeheerder, directeur) in de klas, alfabetisch. */
  teacherNames: string[];
};

export type TeamCreate = { name: string; description: string | null };
export type TeamUpdate = {
  name?: string;
  description?: string | null;
  /** Viering en scorebord: ook een leraar, bij zijn eigen klassen (recht MANAGE_CLASS_SETTINGS). */
  playfulness?: TeamPlayfulness;
  leaderboardEnabled?: boolean;
  /** v1.4.20: true = archiveren, false = terugzetten. */
  archived?: boolean;
};
export type TeamListFilter = { archived: boolean };

/** Met `ownUserId` alleen de klassen van die gebruiker (team-scope.ts). */
export interface TeamStore {
  /** Actieve klassen, of met `{ archived: true }` alleen de gearchiveerde. */
  list(organizationId: string, filter?: TeamListFilter, ownUserId?: string): Promise<Team[]>;
  get(organizationId: string, teamId: string, ownUserId?: string): Promise<Team | null>;
  create(organizationId: string, input: TeamCreate, actorUserId?: string): Promise<Team>;
  update(organizationId: string, teamId: string, input: TeamUpdate, actorUserId?: string, ownUserId?: string): Promise<Team | null>;
  /**
   * LMS-163 (#194): a klas whose klasboek already has attendance is only deleted with `allowRecordedAttendance`
   * (school administrator or director); otherwise the store answers "recorded_attendance".
   */
  delete(organizationId: string, teamId: string, actorUserId?: string, options?: { allowRecordedAttendance?: boolean }): Promise<boolean | "recorded_attendance">;
}

export class TeamNameConflictError extends Error {
  constructor() {
    super("Team name is already used in this organization.");
    this.name = "TeamNameConflictError";
  }
}

export type TeamDependencies = {
  requireTenantContext(): Promise<TenantContext>;
  requirePermission(organizationId: string, permission: OrganizationPermission): Promise<unknown>;
  store: TeamStore;
  isTrustedRequest(request: Request): boolean;
  readBody(request: Request): Promise<unknown>;
  logError?(operation: "list" | "get" | "create" | "update" | "delete"): void;
};

const privateJsonHeaders = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: privateJsonHeaders });
const teamNotFound = () => json({ error: "team_not_found" }, 404);
const invalidRequest = () => json({ error: "invalid_request" }, 400);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const controlCharacterPattern = /[\u0000-\u001f\u007f-\u009f\p{Cs}]/u;

export function isTeamId(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value);
}

function normalizeTeamName(value: unknown): string | null {
  if (typeof value !== "string" || controlCharacterPattern.test(value)) return null;
  const name = value.trim();
  const length = [...name].length;
  return length >= 2 && length <= 120 ? name : null;
}

type NormalizedDescription = { valid: true; value: string | null } | { valid: false };

function normalizeDescription(value: unknown): NormalizedDescription {
  if (value === null) return { valid: true, value: null };
  if (typeof value !== "string" || controlCharacterPattern.test(value)) return { valid: false };
  const description = value.trim();
  if ([...description].length > 500) return { valid: false };
  return { valid: true, value: description.length === 0 ? null : description };
}

export function parseTeamCreate(value: unknown): TeamCreate | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some((key) => key !== "name" && key !== "description")) return null;
  const name = normalizeTeamName(input.name);
  if (name === null) return null;

  let description: string | null = null;
  if (Object.hasOwn(input, "description")) {
    const normalized = normalizeDescription(input.description);
    if (!normalized.valid) return null;
    description = normalized.value;
  }
  return { name, description };
}

const teamUpdateKeys = new Set(["name", "description", "playfulness", "leaderboardEnabled", "archived"]);

export function parseTeamUpdate(value: unknown): TeamUpdate | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const keys = Object.keys(input);
  if (keys.length === 0 || keys.some((key) => !teamUpdateKeys.has(key))) return null;

  const update: TeamUpdate = {};
  if (Object.hasOwn(input, "name")) {
    const name = normalizeTeamName(input.name);
    if (name === null) return null;
    update.name = name;
  }
  if (Object.hasOwn(input, "description")) {
    const description = normalizeDescription(input.description);
    if (!description.valid) return null;
    update.description = description.value;
  }
  if (Object.hasOwn(input, "playfulness")) {
    if (input.playfulness !== "CALM" && input.playfulness !== "FESTIVE") return null;
    update.playfulness = input.playfulness;
  }
  for (const key of ["leaderboardEnabled", "archived"] as const) {
    if (!Object.hasOwn(input, key)) continue;
    if (typeof input[key] !== "boolean") return null;
    update[key] = input[key];
  }
  return update;
}

/** Een leraar kiest alleen de viering en het scorebord van zijn klas; naam, beschrijving en archief zijn van de school. */
export function teamUpdateNeedsManagement(update: TeamUpdate) {
  return update.name !== undefined || update.description !== undefined || update.archived !== undefined;
}

function errorResponse(
  error: unknown,
  operation: "list" | "get" | "create" | "update" | "delete",
  logError?: TeamDependencies["logError"],
) {
  if (error instanceof AuthorizationError || error instanceof TenantContextError) {
    return json({ error: error.code }, error.status);
  }
  if (error instanceof TeamNameConflictError) return json({ error: "team_name_conflict" }, 409);
  if (logError) logError(operation);
  else logFailure("Team request could not be completed.", error, { operation });
  return json({ error: "team_management_unavailable" }, 503);
}

export function createTeamHandlers(dependencies: TeamDependencies) {
  return {
    async GET(request?: Request) {
      try {
        const tenant = await dependencies.requireTenantContext();
        await dependencies.requirePermission(tenant.organizationId, "VIEW_ORGANIZATION");
        const status = request ? new URL(request.url).searchParams.get("status") : null;
        if (status !== null && status !== "active" && status !== "archived") return invalidRequest();
        if (status === "archived") await dependencies.requirePermission(tenant.organizationId, "MANAGE_TEAMS");
        return json({ teams: await dependencies.store.list(tenant.organizationId, { archived: status === "archived" }, ownClassesUserId(tenant)) });
      } catch (error) {
        return errorResponse(error, "list", dependencies.logError);
      }
    },

    async POST(request: Request) {
      if (!dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
      try {
        const tenant = await dependencies.requireTenantContext();
        await dependencies.requirePermission(tenant.organizationId, "MANAGE_TEAMS");
        const input = parseTeamCreate(await dependencies.readBody(request));
        if (!input) return invalidRequest();
        return json({ team: await dependencies.store.create(tenant.organizationId, input, tenant.userId) }, 201);
      } catch (error) {
        return errorResponse(error, "create", dependencies.logError);
      }
    },

    async GET_ONE(teamId: string) {
      try {
        const tenant = await dependencies.requireTenantContext();
        await dependencies.requirePermission(tenant.organizationId, "VIEW_ORGANIZATION");
        if (!isTeamId(teamId)) return teamNotFound();
        const team = await dependencies.store.get(tenant.organizationId, teamId, ownClassesUserId(tenant));
        if (!team) return teamNotFound();
        return json({ team });
      } catch (error) {
        return errorResponse(error, "get", dependencies.logError);
      }
    },

    async PATCH(request: Request, teamId: string) {
      if (!dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
      try {
        const tenant = await dependencies.requireTenantContext();
        await dependencies.requirePermission(tenant.organizationId, "MANAGE_CLASS_SETTINGS");
        if (!isTeamId(teamId)) return teamNotFound();
        const input = parseTeamUpdate(await dependencies.readBody(request));
        if (!input) return invalidRequest();
        if (teamUpdateNeedsManagement(input)) await dependencies.requirePermission(tenant.organizationId, "MANAGE_TEAMS");
        const team = await dependencies.store.update(tenant.organizationId, teamId, input, tenant.userId, ownClassesUserId(tenant));
        if (!team) return teamNotFound();
        return json({ team });
      } catch (error) {
        return errorResponse(error, "update", dependencies.logError);
      }
    },

    async DELETE(request: Request, teamId: string) {
      if (!dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
      try {
        const tenant = await dependencies.requireTenantContext();
        await dependencies.requirePermission(tenant.organizationId, "MANAGE_TEAMS");
        if (!isTeamId(teamId)) return teamNotFound();
        const allowRecordedAttendance = await dependencies.requirePermission(tenant.organizationId, "DELETE_RECORDED_CLASS_SESSION")
          .then(() => true, (error: unknown) => {
            if (error instanceof AuthorizationError && error.code === "forbidden") return false;
            throw error;
          });
        const deleted = await dependencies.store.delete(tenant.organizationId, teamId, tenant.userId, { allowRecordedAttendance });
        if (deleted === "recorded_attendance") return json({ error: "recorded_attendance" }, 409);
        if (!deleted) return teamNotFound();
        return json({ deleted: true });
      } catch (error) {
        return errorResponse(error, "delete", dependencies.logError);
      }
    },
  };
}
