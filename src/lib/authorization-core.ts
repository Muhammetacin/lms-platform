import type { OrganizationRole } from "../generated/prisma/enums";
import type { AuthenticatedUser } from "./auth-core";
import { logFailure } from "./log-failure.ts";

export type AuthorizationErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "authorization_unavailable";

const authorizationFailureDetails: Record<
  AuthorizationErrorCode,
  { status: 401 | 403 | 503; message: string }
> = {
  unauthenticated: { status: 401, message: "Authentication is required." },
  forbidden: { status: 403, message: "Access is forbidden." },
  authorization_unavailable: {
    status: 503,
    message: "Authorization is temporarily unavailable.",
  },
};

export class AuthorizationError extends Error {
  readonly status: 401 | 403 | 503;
  readonly code: AuthorizationErrorCode;

  constructor(code: AuthorizationErrorCode) {
    const details = authorizationFailureDetails[code];
    super(details.message);
    this.name = "AuthorizationError";
    this.code = code;
    this.status = details.status;
  }
}

export type OrganizationPermission =
  | "VIEW_ORGANIZATION"
  | "VIEW_OWN_MEMBERSHIP"
  | "VIEW_EMPLOYEE_PROFILES"
  | "MANAGE_OWN_PROFILE"
  | "MANAGE_ORGANIZATION_SETTINGS"
  | "RENAME_ORGANIZATION"
  | "EXPORT_ORGANIZATION"
  | "MANAGE_MEMBERS"
  | "EXPORT_MEMBER_DATA"
  | "INVITE_LEARNERS"
  | "MANAGE_TEAMS"
  | "MANAGE_CLASS_SETTINGS"
  | "MANAGE_COURSES"
  | "DELETE_LEARNER_HISTORY"
  | "ASSIGN_TRAINING"
  | "VIEW_ORGANIZATION_REPORTS"
  | "MANAGE_ORGANIZATION_OWNERSHIP"
  | "VIEW_AUDIT_LOG"
  | "SUBMIT_FEEDBACK"
  | "VIEW_SCHOOL_FEEDBACK"
  | "SEND_PASSWORD_RESET"
  | "MANAGE_CLASSBOOK"
  | "DELETE_RECORDED_CLASS_SESSION";

export const ORGANIZATION_PERMISSION_ROLES = {
  VIEW_ORGANIZATION: "MEMBER",
  VIEW_OWN_MEMBERSHIP: "MEMBER",
  VIEW_EMPLOYEE_PROFILES: "COACH",
  /** Eigen naam, functie, groep en telefoon; bij een leerling doet de school dat. */
  MANAGE_OWN_PROFILE: "COACH",
  MANAGE_ORGANIZATION_SETTINGS: "ADMIN",
  /** v1.2.13: schoolnaam wijzigen alleen door de directeur (en de platformbeheerder die als directeur werkt). */
  RENAME_ORGANIZATION: "OWNER",
  /** LMS-180 (#259): alle gegevens van de school in één keer downloaden. */
  EXPORT_ORGANIZATION: "OWNER",
  MANAGE_MEMBERS: "ADMIN",
  /** Gegevens van één lid downloaden (recht op inzage). */
  EXPORT_MEMBER_DATA: "OWNER",
  /** Een leraar nodigt alleen leerlingen van zijn eigen klassen uit (team-scope.ts). */
  INVITE_LEARNERS: "COACH",
  MANAGE_TEAMS: "ADMIN",
  /** Viering en scorebord per klas; een leraar alleen bij zijn eigen klassen (team-scope.ts). */
  MANAGE_CLASS_SETTINGS: "COACH",
  MANAGE_COURSES: "COACH",
  /** Issue #66: inhoud met leerlinghistoriek definitief verwijderen (directeur, schoolbeheerder, platformbeheerder). */
  DELETE_LEARNER_HISTORY: "ADMIN",
  ASSIGN_TRAINING: "COACH",
  VIEW_ORGANIZATION_REPORTS: "ADMIN",
  MANAGE_ORGANIZATION_OWNERSHIP: "OWNER",
  // Only the directeur, and the platformbeheerder who acts as directeur (LMS-058).
  VIEW_AUDIT_LOG: "OWNER",
  /** LMS-142 (#145): melding indienen (leraar, schoolbeheerder, directeur, platformbeheerder). Eigen meldingen volgen en beantwoorden hoort erbij (v1.5.4). */
  SUBMIT_FEEDBACK: "COACH",
  /** Alle meldingen van de eigen school bekijken (directeur en platformbeheerder). Triage = alleen platformbeheerder. */
  VIEW_SCHOOL_FEEDBACK: "OWNER",
  /** LMS-152 (#162): herstellink sturen (schoolbeheerder en directeur; nooit naar een directeur). */
  SEND_PASSWORD_RESET: "ADMIN",
  /** LMS-162 (#194): klasboek bijhouden (lesmomenten, lesnotitie, huiswerk, aanwezigheid), een leraar alleen bij zijn eigen klassen; alleen als de module aanstaat. */
  MANAGE_CLASSBOOK: "COACH",
  /** Een lesmoment waarvan de aanwezigheid al is ingevuld verwijderen (zoals leerhistoriek, #66): schoolbeheerder en hoger. */
  DELETE_RECORDED_CLASS_SESSION: "ADMIN",
} satisfies Record<OrganizationPermission, OrganizationRole>;

const roleRank: Record<OrganizationRole, number> = {
  MEMBER: 1,
  COACH: 2,
  ADMIN: 3,
  OWNER: 4,
};

export interface AuthorizationStore {
  findOrganizationRole(
    userId: string,
    organizationId: string,
  ): Promise<OrganizationRole | null>;
}

export type OrganizationAuthorization = {
  user: AuthenticatedUser;
  organizationId: string;
  role: OrganizationRole;
};

export function requireAuthenticatedIdentity(
  user: AuthenticatedUser | null,
): AuthenticatedUser {
  if (!user) throw new AuthorizationError("unauthenticated");
  return user;
}

function isOrganizationRole(value: unknown): value is OrganizationRole {
  return typeof value === "string" && Object.hasOwn(roleRank, value);
}

function meetsMinimumRole(
  actualRole: OrganizationRole,
  requiredRole: OrganizationRole,
): boolean {
  return roleRank[actualRole] >= roleRank[requiredRole];
}

function isOrganizationId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

export async function requireOrganizationMembership(
  user: AuthenticatedUser | null,
  organizationId: string | null | undefined,
  store: AuthorizationStore,
): Promise<OrganizationAuthorization> {
  const authenticatedUser = requireAuthenticatedIdentity(user);
  if (!isOrganizationId(organizationId)) {
    throw new AuthorizationError("forbidden");
  }

  let role: OrganizationRole | null;
  try {
    role = await store.findOrganizationRole(authenticatedUser.id, organizationId);
  } catch (error) {
    logFailure("Authorization is unavailable.", error);
    throw new AuthorizationError("authorization_unavailable");
  }

  if (role === null) throw new AuthorizationError("forbidden");
  if (!isOrganizationRole(role)) {
    throw new AuthorizationError("authorization_unavailable");
  }

  return { user: authenticatedUser, organizationId, role };
}

export async function requireOrganizationRole(
  user: AuthenticatedUser | null,
  organizationId: string | null | undefined,
  requiredRole: OrganizationRole,
  store: AuthorizationStore,
): Promise<OrganizationAuthorization> {
  if (!isOrganizationRole(requiredRole)) {
    throw new AuthorizationError("forbidden");
  }

  const authorization = await requireOrganizationMembership(
    user,
    organizationId,
    store,
  );
  if (!meetsMinimumRole(authorization.role, requiredRole)) {
    throw new AuthorizationError("forbidden");
  }

  return authorization;
}

export async function requireOrganizationPermission(
  user: AuthenticatedUser | null,
  organizationId: string | null | undefined,
  permission: OrganizationPermission,
  store: AuthorizationStore,
): Promise<OrganizationAuthorization> {
  if (
    typeof permission !== "string" ||
    !Object.hasOwn(ORGANIZATION_PERMISSION_ROLES, permission)
  ) {
    throw new AuthorizationError("forbidden");
  }

  return requireOrganizationRole(
    user,
    organizationId,
    ORGANIZATION_PERMISSION_ROLES[permission],
    store,
  );
}

export async function can(
  user: AuthenticatedUser | null,
  organizationId: string | null | undefined,
  permission: OrganizationPermission,
  store: AuthorizationStore,
): Promise<boolean> {
  try {
    await requireOrganizationPermission(user, organizationId, permission, store);
    return true;
  } catch {
    return false;
  }
}
