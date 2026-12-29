# Authentication

LMS-007 establishes the identity of the current user. `getAuthenticatedUser()` returns a safe user identity or `null` for an unauthenticated request. It does not check roles, permissions, memberships, or organizations.

## Responsibility boundaries

- **LMS-007 — Authentication:** verify credentials and establish/invalidate a user session.
- **LMS-008 — Authorization:** decide what an authenticated user may do; see [Authorization](authorization.md).
- **LMS-009 — Tenant Context:** determine the trusted active organization.
- **LMS-010 — Tenant Isolation:** design and enforce organization data boundaries.

Authentication does not select a tenant, trust a client-provided organization ID, enforce the stored membership role, or provide tenant isolation. Do not treat an authenticated identity as authorization.

## Architecture

The current application has no identity-provider account or provider configuration. LMS-007 uses a small server-only email/password implementation on the existing Next.js App Router, Node.js crypto, and Prisma/PostgreSQL foundation. This avoids a new external service and gives logout immediate server-side revocation. The implementation owns its credential and session handling; the security model and boundaries are recorded in [ADR-004](decisions/ADR-004-authentication.md).

Authentication is exposed through same-origin JSON `POST /api/auth/login` and `POST /api/auth/logout` handlers. A server-only `provisionUserPassword()` helper hashes and inserts an initial credential for a known user ID; it is not exposed as an endpoint and does not create a user. There is no public registration, separate email verification, social login or SSO. LMS-014 adds the invitation path for initial activation, LMS-152 (#162) the password reset, and LMS-189 (#268) two-factor sign-in for the platform administrator, the director and the school administrators; all three are described below. A `User` without a `PasswordCredential` cannot log in. No default account or password is created.

## Credentials

`PasswordCredential` stores one password hash per user, separate from the user profile. Hashes use Node.js `scrypt` with `N=32768`, `r=8`, `p=1`, a random 16-byte salt, a 64-byte derived key, and a 64 MiB maximum-memory setting. The encoded format identifies the version and parameters. Verification compares derived keys with `timingSafeEqual`. New passwords must contain at least 12 Unicode code points and no more than 1024 UTF-8 bytes; passwords are not trimmed or normalized. This is password hashing, not a general-purpose SHA-256 password digest.

Login trims surrounding email whitespace and preserves the remaining casing. Email lookup is an exact match, consistent with the existing `User.email` unique constraint. The app does not lowercase addresses; users must sign in with the stored casing. This behavior is deliberate until a migration defines case-insensitive uniqueness and canonicalization together.

Passwords are accepted only by the server-side login handler and password-hashing helper. They are not logged, returned, or included in errors. Missing accounts use a fixed dummy scrypt hash so unknown-account and wrong-password paths perform the same KDF and both return `401 {"error":"invalid_credentials"}`. Malformed input returns a generic `400`; unexpected storage/crypto failures return a generic `503` and log only a static message plus the operation name, without exception text or request data.

## Sessions and cookies

A successful login creates a session that expires 7 days after the last visit and at most 30 days after sign-in (#267); the expiry is renewed at most once a day. The cookie carries a cryptographically random 32-byte opaque token in Base64URL form. PostgreSQL stores only the token's SHA-256 digest, never the usable token. SHA-256 is appropriate here because the input is a uniformly random 256-bit token; password hashes use scrypt. Session records include `expiresAt`, and expired sessions are rejected even if their rows remain in the database. `pnpm db:retention-cleanup` deletes expired sessions; it is not scheduled on the hosting yet.

The session cookie is `HttpOnly`, `SameSite=Lax`, scoped to `/`, and has an explicit matching expiry and max age. It is `Secure` in production. Production uses the `__Host-lms_session` prefix with no `Domain` attribute; local HTTP development uses `lms_session`. The token is not returned in JSON and is not stored in browser JavaScript storage. Login returns only `{ id, email, name }`.

`getAuthenticatedUser()` reads the server cookie, hashes its token, and looks up a non-expired session. It returns `{ id, email, name }` or `null`; it does not include membership data or authorize anything. After sign-in every user first confirms the current privacy statement on `/privacy/accept` (#228); until then all pages redirect there. Logout deletes the matching database session before expiring the browser cookie. A previously issued token then fails the server lookup.

## Request protection and operational limits

Both mutation routes require `Content-Type: application/json` and an exact `Origin` match to `NEXT_PUBLIC_APP_URL`. The login route accepts a bounded request body. Together with `SameSite=Lax`, the origin and content-type checks prevent cross-site browser forms and untrusted origins from using the cookie-authenticated endpoints. Future cookie-authenticated mutation endpoints must apply the same checks (or a reviewed stronger mechanism); this is not a global CSRF middleware.

Login uses the shared PostgreSQL limiter in [LMS-060](../tickets/LMS-060.md). Production requires a shared secret and a single trusted client address supplied by an ingress that overwrites the configured header. Use the deployment checks in [ADR-060](decisions/ADR-060-login-rate-limiting.md) before public exposure.

## Configuration and migration

`NEXT_PUBLIC_APP_URL` must be the exact canonical application origin used by login/logout; it is already present in `.env.example`. It is public origin configuration, not a secret. `DATABASE_URL` remains server-only. This design adds no session signing secret: a random 256-bit token is persisted only as a one-way digest, and the database record provides revocation. Neither setting may be exposed under a new `NEXT_PUBLIC_` secret name.

The Prisma migration adds `PasswordCredential` and `Session`, their user foreign keys, a unique credential per user, a unique session digest, and an `expiresAt` index. Existing LMS-002 migrations are unchanged. Apply the new migration through the normal Prisma Migrate workflow; do not use `db push` as a deployment workflow.

## Employee invitation and activation (LMS-014)

LMS-012 creates a `User` and an organization-specific MEMBER `OrganizationMembership`; a new identity has no password credential. LMS-014 invites only an active MEMBER membership in the trusted current organization. The flow does not choose a tenant from the browser, change the global identity, or create a session. After activation, the employee signs in through the existing LMS-007 login route.

An invitation token is 32 cryptographically random bytes encoded as Base64URL. Only its SHA-256 digest is stored in `EmployeeInvitation`. The link carries the raw token in a URL fragment, which browsers do not send in the HTTP request; the activation page removes it from the address bar before calling the API. The row links one user, organization, and membership, expires after 72 hours, and is consumed once. Re-invitation atomically consumes prior unconsumed rows for that membership before storing the replacement. Validation and activation derive the membership only from the token's server-side row and verify that its user and organization match the linked membership.

Activation reuses `hashPassword()` and the exact LMS-007 password policy and scrypt parameters. A serializable PostgreSQL transaction rechecks token expiry/consumption, the active MEMBER membership, and the absence of a credential, then consumes the invitation and inserts the unique `PasswordCredential` together. A failed insert rolls back token consumption. Existing credentials are never overwritten; invitations are refused for users who already have credentials, and activation rechecks that condition.

Invitations are sent through the LMS-052 Brevo adapter, see [Transactional Email Setup](email-delivery.md). Without email configuration the endpoint returns `503 invitation_delivery_unavailable` and creates no invitation. The admin response never contains the token. Sending and activating an invitation are recorded in the audit log (LMS-058).

A learner whose link expired asks for a new one with **Account activeren** on the sign-in page (`POST /api/auth/invitations/request`). The answer is the same whether or not the address exists. Limits: 1 request per address and 10 per network address in 5 minutes.

## Password reset (LMS-152, #162)

`/api/auth/password-reset/request`, `validate` and `complete` let a user with an existing credential choose a new password. The link works once, for 1 hour, and only its digest is stored. The answer never reveals whether an address exists. Completing a reset deletes all sessions of that user. The director and school administrators can send the link to a member they may manage; it always goes to the member's own address. Limits: 3 requests per address and 10 per network address in 5 minutes.

## Deliberate exclusions

There is no self-registration, separate email verification, OAuth/social login or Microsoft/Google SSO, and no two-factor sign-in for teachers and learners. This layer does not implement authorization/RBAC, organization access checks, active tenant context, tenant isolation, or PostgreSQL RLS. LMS-008 now owns the separate authorization layer; LMS-009 owns tenant context, and LMS-010 owns tenant isolation. LMS-014 owns employee invitation and one-time initial activation; it is not a password reset workflow.

## Two-factor sign-in (LMS-189, #268; v2.0.38)

- Time-based codes (RFC 6238, SHA-1, 6 digits, 30 seconds, one step of clock drift). Table `TwoFactorCredential`, one row per user; it counts once `enabledAt` is set.
- The secret is encrypted with AES-256-GCM. The key is derived (HKDF) from `LOGIN_RATE_LIMIT_SECRET`, so **changing that variable makes stored secrets unreadable**: turn two-factor sign-in off first, or run the reset below.
- `POST /api/auth/login` answers 401 `two_factor_required` after a correct password; the client sends the same request again with `code`. No session exists before the code is accepted.
- A code works once (`lastUsedStep`); recovery codes are stored as SHA-256 hashes and removed on use. More than 5 wrong codes in 5 minutes are refused, on top of the account limit.
- **Required per school:** `Organization.twoFactorRequired` (`null` = on when `isProductionDeployment()`, off elsewhere). `organizationMembershipStore` gives a director or school administrator without a second step no role, so pages and API refuse alike; pages send them to `/security`. The platform administrator is not forced.
- **Remembered device:** `rememberDevice: true` next to an accepted code stores a row in `TrustedDevice` (hash only) and sets the `__Host-lms_device` cookie for 7 days, never extended. It skips the code, not the password. A new password, turning two-factor sign-in on or off, and a reset delete the rows.
- Lost phone and recovery codes of a member: the platform administrator resets it on the member's profile (`POST /api/organizations/employees/:id/two-factor-reset`).
- Lost phone and recovery codes of the platform administrator: run `LMS_PLATFORM_ADMIN_EMAIL=... pnpm db:reset-two-factor` with the server's `DATABASE_URL`.
