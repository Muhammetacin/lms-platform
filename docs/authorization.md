# Authorization

> The rules per role in school language are in [REGELS.md](REGELS.md), chapter 1. `ORGANIZATION_PERMISSION_ROLES` in `src/lib/authorization-core.ts` is the source of truth.

LMS-008 establishes centralized, server-side authorization on top of the identity returned by LMS-007. Authentication answers who the current user is. Authorization checks what that user may do in one explicitly supplied organization. Tenant context and tenant isolation remain separate responsibilities.

## Architecture

`src/lib/authorization.ts` is the server-only application interface. It obtains identity through `getAuthenticatedUser()` from LMS-007 and reads membership through the shared server-only Prisma client. It does not parse cookies, inspect session tokens, or duplicate session validation. `src/lib/authorization-core.ts` contains the role hierarchy, permission mapping, and fail-closed decisions in a database-independent form.

The application interface provides:

- `requireAuthenticatedUser()` returns the authenticated identity or raises an `AuthorizationError` with status 401.
- `requireOrganizationMembership(organizationId)` requires a valid, explicit organization ID and verifies the `(userId, organizationId)` membership in PostgreSQL.
- `requireOrganizationRole(organizationId, role)` verifies membership and the minimum role from that organization's membership row.
- `requireOrganizationPermission(organizationId, permission)` enforces the initial capability mapping on the server.
- `can(organizationId, permission)` returns `false` on denial or lookup failure. Use it only to support user experience, such as hiding an unavailable control. A protected route, server action, or business operation must enforce access independently with a `require*` function.

The lookup selects only `OrganizationMembership.role` and filters by both authenticated `userId` and the requested `organizationId`. The application never accepts a role or permission from a request as proof of access. Membership records and authorization results are not exposed through a public API.

## Role hierarchy

Roles are structural roles scoped to one organization. Their hierarchy is centralized in `authorization-core.ts`:

| Required role | OWNER | ADMIN | COACH | MEMBER |
| --- | ---: | ---: | ---: | ---: |
| OWNER (directeur) | ✅ | ❌ | ❌ | ❌ |
| ADMIN (schoolbeheerder) | ✅ | ✅ | ❌ | ❌ |
| COACH (leraar) | ✅ | ✅ | ✅ | ❌ |
| MEMBER (leerling) | ✅ | ✅ | ✅ | ✅ |

A higher role satisfies every lower-level check. The one platform administrator (`User.platformAdmin`) is not an `OrganizationRole`: that account acts as `OWNER` in every school that is not archived, without a membership.

## Authorization matrix

| Capability | OWNER | ADMIN | COACH | MEMBER |
| --- | ---: | ---: | ---: | ---: |
| `VIEW_ORGANIZATION`, `VIEW_OWN_MEMBERSHIP` | ✅ | ✅ | ✅ | ✅ |
| `MANAGE_OWN_PROFILE`, `MANAGE_COURSES` | ✅ | ✅ | ✅ | ❌ |
| `VIEW_EMPLOYEE_PROFILES`, `INVITE_LEARNERS`, `MANAGE_CLASS_SETTINGS`, `ASSIGN_TRAINING`, `MANAGE_CLASSBOOK` | ✅ | ✅ | own classes | ❌ |
| `MANAGE_MEMBERS`, `MANAGE_TEAMS` | ✅ | ✅ | ❌ | ❌ |
| `EXPORT_MEMBER_DATA` | ✅ | ❌ | ❌ | ❌ |
| `SUBMIT_FEEDBACK` | ✅ | ✅ | ✅ | ❌ |
| `MANAGE_ORGANIZATION_SETTINGS` (class and leaderboard settings) | ✅ | ✅ | ❌ | ❌ |
| `VIEW_ORGANIZATION_REPORTS`, `SEND_PASSWORD_RESET` | ✅ | ✅ | ❌ | ❌ |
| `DELETE_LEARNER_HISTORY`, `DELETE_RECORDED_CLASS_SESSION` | ✅ | ✅ | ❌ | ❌ |
| `RENAME_ORGANIZATION`, `EXPORT_ORGANIZATION` | ✅ | ❌ | ❌ | ❌ |
| `VIEW_AUDIT_LOG`, `VIEW_SCHOOL_FEEDBACK`, `MANAGE_ORGANIZATION_OWNERSHIP` | ✅ | ❌ | ❌ | ❌ |

`MANAGE_MEMBERS` is limited further by the role of the target: a school administrator manages learners and teachers only.

"Own classes" are the active Teams the teacher has a `TeamMembership` in. The role check alone does not enforce this: `src/lib/team-scope.ts` supplies the filter and every store that reads or writes class or learner data applies it. A row outside the scope gives the same not-found answer as a missing row. Any new store or route with learner data must use it too.

"View own membership" applies only to the authenticated user's membership. This capability does not authorize viewing other people's membership records. LMS-013 uses `VIEW_EMPLOYEE_PROFILES` for staff access to profiles and `MANAGE_OWN_PROFILE` for a teacher's writes to their own profile; the handler verifies that the target membership belongs to the authenticated user. A MEMBER cannot write profile fields. Staff profile writes use `MANAGE_MEMBERS`.

## Failures and enforcement

Authorization fails closed. Missing identity produces `AuthorizationError` code `unauthenticated` and status 401. Missing or invalid organization context, no membership, or an insufficient role produce the same generic `forbidden` error and status 403; the response does not disclose whether an organization exists or who belongs to it. An authorization database failure or unrecognized stored role produces `authorization_unavailable` with status 503. `can()` returns `false` for each failure. No failure path grants access.

Route Handlers should map the error's stable `status` and `code` to a generic response. Server Actions and business operations should let the `require*` check stop the operation. Place mandatory authorization close to the protected data read or mutation. UI state, hidden or disabled controls, a role supplied by the browser, and a previous `can()` result are not security enforcement.

Employee operations and the LMS-015 Team API call the centralized server-side checks for their protected operations. Team reads use `VIEW_ORGANIZATION`; Team create, update, and delete use the existing `MANAGE_TEAMS` capability, which requires ADMIN or higher. Authentication-only routes such as login and logout do not access organization data. Future protected operations must call the centralized server-side checks themselves.

## Responsibility boundaries

| Ticket | Question | Responsibility |
| --- | --- | --- |
| LMS-007 Authentication | Who is the user? | Validate the existing session and return a safe identity. |
| LMS-008 Authorization | What may the user do? | Verify organization membership and structural role for an explicit organization ID. |
| LMS-009 Tenant Context | Which organization is active? | Establish trusted active-organization context from the authenticated user's verified membership. |
| LMS-010 Tenant Isolation | Can data cross organization boundaries? | Design and enforce data isolation. Not implemented here. |

LMS-008 does not establish tenant context, scope all application data, add PostgreSQL RLS, or guarantee tenant isolation. A successful membership check authorizes a role decision for the supplied organization only; LMS-010 must enforce the data boundary.
