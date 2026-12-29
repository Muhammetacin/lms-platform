# Database conventions

> `prisma/schema.prisma` is the source of truth for the current models. This page describes the conventions and the first models in detail. Added later, among others: `TwoFactorCredential`, `TrustedDevice`, `PasswordResetToken`, `LessonUpload`, `TaskSubmission`, `LessonCompletion`, `CourseEnrollment`, `Quiz` and `QuizAttempt`, `CourseAward`, `ClassBadge`, `ClassSession` and `ClassAttendance` (classbook), `AuditEvent`, `AiGeneration` and the `Feedback*` models.

The database is PostgreSQL, accessed with Prisma ORM 7 and the PostgreSQL driver adapter. The foundation contains `User`, `Organization`, and `OrganizationMembership`; LMS-007 adds the authentication-only `PasswordCredential` and `Session` models. LMS-014 adds the tenant-scoped `EmployeeInvitation` bootstrap-credential model, LMS-015 adds `Team`, LMS-016 adds the `TeamMembership` junction model, and LMS-018 adds the organization-owned `Course` model. LMS-017 adds CSV employee creation on the existing `User` and `OrganizationMembership` records and requires no schema change or stored import artifact. LMS-008 adds authorization and LMS-009 adds trusted tenant context. Tenant-owned operations are application-scoped; LMS-016 and LMS-018 prepare same-tenant composite keys for relationship integrity. This does not use RLS or automatically scope arbitrary Prisma queries.

## Local setup and configuration

1. Start a local PostgreSQL server and create a development database plus a least-privilege local role.
2. Copy `.env.example` to ignored `.env.local` and set a local `DATABASE_URL`. Keep real URLs in ignored local files or a managed secret store, never in source control or logs. Never use a `NEXT_PUBLIC_` database variable.
3. Run `pnpm install`, `pnpm db:generate`, then `pnpm db:migrate:dev --name <descriptive_name>` to apply migrations locally. Run `pnpm db:health` to check connectivity; it emits only a generic result.

Use a dedicated database and least-privilege role in each environment. Runtime production credentials must not be administrative or superuser credentials; use separately managed migration credentials when production deployment is introduced. Rotate credentials through the secret store if exposed. `prisma.config.ts` loads ignored `.env*` files for Prisma CLI commands. Keep Prisma access server-side and secrets out of Client Component bundles and responses.

## Schema and naming

- Prisma models use singular `PascalCase` names. Fields use singular `camelCase`; relation fields use the related model name in `camelCase` (`user`) or a plural for a collection (`memberships`). Foreign-key scalar fields use `<relation>Id` (`organizationId`).
- Enums use singular `PascalCase` names and stable `UPPER_SNAKE_CASE` values. Use an enum for a small, closed set enforced by the database; use validated data for values expected to be user-defined or frequently extended.
- Keep Prisma model, field, and enum names as the PostgreSQL table, column, and enum names. Use `@map` or `@@map` only for a real external/legacy naming requirement and document that mapping.
- Let Prisma derive constraint and index names from the model and fields. For exceptional explicit names, use descriptive `<Model>_<fields>_<purpose>` names and keep them within PostgreSQL's identifier limit.
- Do not rename established schema objects for style alone. A rename is a migration and must preserve existing data.

## IDs and timestamps

- Every entity has a UUID primary key: `String @id @default(uuid()) @db.Uuid`. `uuid()` is the existing Prisma-generated UUID default; PostgreSQL stores it as `UUID`. Do not add another ID strategy or generate a new ID in application code when Prisma already supplies it.
- Foreign keys use the same scalar type as the referenced primary key, have no independent default, and reference the primary key explicitly.
- Persistent models have required `createdAt DateTime @default(now())` and `updatedAt DateTime @updatedAt` fields. `createdAt` is assigned on insert; Prisma refreshes `updatedAt` on Prisma writes. Raw SQL and external writers must maintain `updatedAt` themselves.
- Treat timestamps as UTC instants at application boundaries; convert to/from a user's timezone only for display. The LMS-002 migration currently uses PostgreSQL `TIMESTAMP(3)` without timezone on these fields. The database column does not retain an offset, so direct SQL/import writers and database sessions using `now()` must use UTC. Do not imply that the current column type enforces timezone correctness. Changing the storage type requires a reviewed migration and a documented data-conversion plan.

## Required, nullable, and enum fields

- Persist a field as required unless absence is a meaningful, valid domain state. Use a Prisma default for a genuine system default; do not use `null`, empty strings, or sentinel values in place of a required value.
- Use `?` only when a record can validly exist without that value. Validate required request input before writing. A nullable database field is not a substitute for an optional API input type or an unvalidated workflow.
- Prefer enums for small sets whose values are controlled by the application and whose invalid values must be rejected by PostgreSQL. Use a model or validated string when values need metadata, are user-managed, or change independently of deployments. Enum changes require migrations.

## User email identity

- `User.email` is required and has a PostgreSQL unique index (`User_email_key`). The schema does not normalize the stored value, use `citext`, define an expression index, or set a case-insensitive collation. The unique index follows the configured PostgreSQL collation; case-insensitive identity is not an explicit guarantee of the current model.
- Keep the current uniqueness constraint. LMS-007 trims surrounding whitespace and matches the stored email with exact casing; it does not lowercase or otherwise canonicalize the address. This aligns lookup with the existing exact-value unique constraint. A future case-insensitive policy requires a reviewed migration and a matching database invariant; do not infer that different casing is canonicalized.

## Organization identity and responsibility

- `Organization` is the foundational organization record. It has a required UUID primary key, required `name` and `slug`, required `createdAt` and `updatedAt` timestamps, and the `memberships` relation to `OrganizationMembership`. Keep the established UUID, timestamp, unique-slug, and `createdAt` index conventions.
- LMS-018 adds `Organization.courses`, the inverse relation for courses owned by that organization. Every Course has one required organization FK and is deleted when its Organization is hard deleted; no User is the Course owner.
- `Organization.slug` is stored as required PostgreSQL `TEXT` and protected by the unique index `Organization_slug_key`. The schema does not generate or normalize slugs, lowercase them, use `citext`, define an expression index, or set an explicit collation. Uniqueness follows the configured PostgreSQL collation; this schema does not specify case-sensitive versus case-insensitive slug semantics or canonicalization. If application behavior needs canonical slug normalization, make that decision in a future ticket.
- `OrganizationMembership` is the explicit association between one `User` and one `Organization`; there is no implicit many-to-many relation. This model foundation does not implement organization CRUD, membership management, invitations, authorization, or organization UI.
- LMS-009 owns trusted tenant-context behavior, documented in [Tenant Context](tenant-context.md). LMS-010 owns tenant-isolation design and enforcement for the employee boundary documented in [Tenant Isolation](tenant-isolation.md). An organization record or foreign key alone does not provide tenant context, access control, or tenant isolation.

## Organization Membership

`OrganizationMembership` represents a user's association with an organization. It is an explicit relation with required `userId` and `organizationId` UUID foreign keys and required `user` and `organization` relations. The database unique constraint on `(userId, organizationId)` prevents duplicate memberships for the same user and organization. `User.memberships` and `Organization.memberships` expose the two sides of this relation; the schema does not use an implicit many-to-many relation.

`role` is stored on the membership because it describes the user's structural relationship to that organization, not a global property of the `User`. The `OrganizationRole` enum contains `OWNER`, `ADMIN`, `COACH`, and `MEMBER`, with `MEMBER` as the database default. LMS-008 centrally maps these structural roles to its initial organization capabilities; the schema itself does not define permissions or enforce authorization. For employee management, role is tenant-specific and can be changed only through a separately scoped capability. See [Authorization](authorization.md) for the application-layer rules.

LMS-012 adds nullable `employeeName` and `active` (default `true`) to this existing membership. LMS-013 adds nullable `jobTitle`, `department`, `phone`, and `employeeNumber`; the composite unique index `(organizationId, employeeNumber)` enforces organization-local employee-number uniqueness while allowing nulls and equal values across organizations. These are organization-specific employee fields; `User.email` remains the global exact-value unique authentication identity, and employee APIs do not update it. LMS-008 authorization and LMS-009 tenant context resolve only active memberships. LMS-010 established tenant-scoped selectors for LMS-012 employee operations; LMS-013 applies the same boundary to profile reads and updates. The PostgreSQL CI suite exercises the production Prisma store. This is application-level isolation, not RLS or automatic scoping for future queries. A deterministic employee list filters by `organizationId` and orders by `createdAt`, then `id`, supported by `(organizationId, createdAt, id)`.

LMS-015 adds `Team`, an organization-owned grouping with a required name, optional description, and standard timestamps. The unique index `(organizationId, name)` permits equal names in different organizations and rejects duplicates within one organization at the database boundary. PostgreSQL's existing default deterministic text collation is retained: equality is case-sensitive, so `Sales` and `sales` are distinct names. Team list/detail/update/delete queries are scoped in SQL by the trusted organization ID.

LMS-017 does not add a model, field, index, or migration. The import operation reuses the established global unique `User.email`, membership unique `(userId, organizationId)`, and organization-local unique `(organizationId, employeeNumber)` constraints. Missing global users and new MEMBER memberships are written together in a serializable transaction; the transaction creates no `EmployeeInvitation`, or `PasswordCredential` records. Since v1.6.4 the optional `class` column also creates a `TeamMembership`. The request CSV is not persisted. See [Employee CSV Import](employee-import.md).

LMS-016 adds `TeamMembership`, an explicit junction from Team to `OrganizationMembership`, with its own UUID and `createdAt`. `@@unique([teamId, membershipId])` prevents duplicate links. `Team` and `OrganizationMembership` each gain the candidate key `(id, organizationId)`; TeamMembership's composite foreign keys `(teamId, organizationId)` and `(membershipId, organizationId)` make PostgreSQL reject cross-tenant pairings. A direct organization FK keeps the tenant root relation explicit. All three FKs cascade on delete. The composite relations and database-level duplicate rule are tested against PostgreSQL. Prisma Client also requires the redundant candidate keys to model these composite references, even though each `id` is already a primary key.

LMS-018 adds `CourseStatus` (`DRAFT`, `PUBLISHED`) and an organization-owned `Course`. New rows default to `DRAFT`; there is no publishing behavior or `publishedAt` field in this ticket. Course titles are not unique. The candidate key `(id, organizationId)` is deliberately available for future tenant-owned child foreign keys, and `(organizationId, createdAt, id)` supports deterministic organization-scoped course lists. Course ownership, lifecycle, and deferred scope are described in [Courses](courses.md).

Only active memberships may be added, enforced by the transactional application store because activity is mutable state, not a relational key. Deactivation does not remove historical TeamMembership rows; operation lists filter `active = true`. Hard deletion of a Team, membership, or Organization cascades its junction rows. Team and TeamMembership API semantics are documented in [Teams](teams.md).

Both foreign keys use `ON DELETE CASCADE` and `ON UPDATE CASCADE`, matching the LMS-002 foundation migration. Deleting a user or organization therefore deletes its dependent membership rows; membership rows cannot refer to missing parents. The unique `(userId, organizationId)` index also supports lookup by its leading `userId` column, while the `(organizationId, role)` index supports membership queries filtered by organization and role. No separate index is needed for `organizationId` alone because it is the leading column of that compound index.

Responsibility boundaries: LMS-007 owns Authentication; LMS-008 owns Authorization; LMS-009 owns Tenant Context; LMS-010 owns tenant isolation for existing organization-scoped operations; LMS-012 owns Employee Management; LMS-014 owns Employee Invitations; LMS-015 owns Teams; LMS-016 owns Team membership and the composite tenant-integrity constraints; LMS-017 owns bounded create-only CSV employee import. `OrganizationMembership` remains the tenant-specific employee identity; authorization and active-state checks are enforced by server-side stores and handlers.

## Authentication persistence

`PasswordCredential` stores one versioned password hash per user, separate from profile and membership data. `Session` stores only a digest of the random cookie token and an explicit expiry; its indexed expiry supports future cleanup. Both records cascade when their user is deleted. Authentication semantics and credential/session handling are documented in [Authentication](authentication.md). These records establish identity only; the membership role is not consulted for authentication.

## Relations, foreign keys, and deletes

- Give each relation a clear singular or plural field name. Declare both Prisma relation fields and the scalar FK on the owning side. Required relations use a non-null FK; make both the FK and relation optional only when the child can validly outlive or exist without the parent.
- Define `onDelete` deliberately. Use `Cascade` only when child rows have no independent meaning without their parent; use `Restrict`/`NoAction` when deletion must be blocked; use `SetNull` only for an optional FK. IDs are stable, so do not change referenced IDs; retain the established `onUpdate: Cascade` behavior unless a migration decision says otherwise.
- The foundation has required `OrganizationMembership.user` and `.organization` relations, each with `onDelete: Cascade` and `onUpdate: Cascade`. A membership is unique per `(userId, organizationId)`. Preserve these relationships and invariants.
- LMS-016's `TeamMembership` relates to both `Team` and `OrganizationMembership`, carrying one `organizationId` scalar across the organization and both composite relations. The composite foreign keys ensure the three organization IDs agree, and all parent deletions cascade to the junction row.
- LMS-018's `Course.organization` is required and cascades on Organization delete. `Course` also has the candidate key `(id, organizationId)`; a future child can reference that tuple so PostgreSQL rejects a child whose tenant differs from its Course.
- LMS-020's `CourseModule` has a direct cascading Organization FK and a composite cascading Course FK `(courseId, organizationId) → Course(id, organizationId)`. It also has candidate key `(id, organizationId)` for LMS-021, unique `(courseId, position)`, a list index `(organizationId, courseId, position)`, and a migration-level `CHECK (position >= 1)` constraint.
- LMS-021's `Lesson` has a direct cascading Organization FK and a composite cascading Module FK `(moduleId, organizationId) → CourseModule(id, organizationId)`. Its candidate key `(id, organizationId)` prepares tenant-safe progress/child references; `(moduleId, position)` is unique and `position >= 1` is checked by PostgreSQL. LMS-022 adds nullable `textContent` and `contentUrl` columns plus `Lesson_type_content_consistency_check`; the CHECK permits empty draft content but keeps content columns consistent with the Lesson type.
- A foreign key proves referential integrity only. It does not authorize access or isolate tenants.

## Uniqueness and indexes

- Put durable invariants in PostgreSQL with `@unique`, `@@unique`, primary keys, or foreign keys; application pre-checks alone cannot protect against concurrent writes. Translate a database conflict into a useful validation/conflict response.
- Decide whether a string invariant is case-sensitive. Existing PostgreSQL unique indexes compare the stored value using the column's normal equality semantics. If an identifier is meant to be case-insensitive, canonicalize it consistently before writes and choose a database constraint/index that protects that invariant; do not assume `@unique` folds case.
- Add an index for a real lookup, filter, sort, join, or delete workload. Consider FK access paths: an existing unique composite index covers queries by its leading field, while a different FK may need its own index. Add compound indexes in the order queries filter/sort, and avoid speculative indexes or indexes duplicating a primary/unique constraint.
- Existing examples: `User.email` and `Organization.slug` are unique; `(userId, organizationId)` is unique; `(organizationId, role)` supports membership lookup by organization and role. Course titles intentionally have no uniqueness constraint. Its `(organizationId, createdAt, id)` index supports future tenant-scoped list filtering and deterministic ordering. Revisit an index only with a query/workload reason and migration.

## Prisma client and database access

- Database access is server-side. Import the shared `db` from `src/lib/db.ts` only in server code. That module imports `server-only` and owns the single Prisma client, including the development global reuse pattern.
- Do not instantiate `PrismaClient` elsewhere, import the client from a Client Component, expose credentials, or return database error details. Use `DATABASE_URL` only on the server; never define `NEXT_PUBLIC_DATABASE_URL` or another public-prefixed database setting. Do not add a public connectivity endpoint.
- Keep queries near the server-side operation that needs them. Do not add a generic repository layer without a concrete reuse or consistency need. Validate and authorize inputs at the application boundary before mutation; database constraints remain the final invariant check.

## Queries and pagination

- Select only the fields needed by the operation or response (`select`); avoid broad `include`/whole-record reads and unnecessary relation loading. Load relations only when the caller needs them.
- Build filters from validated, allowlisted inputs. Parameterize any raw SQL; never interpolate user input into SQL text. Keep database access on the server and return only the data needed by the caller.
- Sort explicitly whenever order matters. List endpoints use a default page size of 25 and a maximum of 100, validate page-size inputs, and apply a deterministic order with a unique tie-breaker such as `id`.
- Prefer cursor pagination for large or changing result sets when a stable unique cursor is available. Offset pagination is acceptable for small, bounded lists or a product requirement for page-number navigation. Define supported filters and sort keys per endpoint; do not add pagination behavior to this foundation ticket.

## Transactions and error handling

- Use a Prisma transaction when multiple writes must commit or roll back together, when related writes maintain one invariant, or when partial completion would leave invalid state. Use a batch transaction for known independent operations; use an interactive transaction only when later writes depend on earlier results.
- Keep transactions short and limited to database work. Do not include network calls, user interaction, or slow unrelated work inside one. Do not wrap a single independent query in a transaction by default. Prefer a database constraint plus conflict handling for uniqueness races rather than check-then-insert alone.
- Validate input before querying. Handle expected outcomes at the operation boundary: not found, unique conflict (Prisma `P2002`), foreign-key violation (`P2003`), and stale/missing mutation target (for example `P2025`) should map to the existing application response pattern. Do not convert every database error into “not found” or success.
- Unexpected database failures should follow the server's error path and be logged only with safe operational context. Never return or log `DATABASE_URL`, credentials, SQL parameters containing sensitive data, raw connection details, or an unfiltered database exception to a client. Preserve unexpected failures for monitoring rather than hiding them behind a generic success response.

## Migrations

- Change `prisma/schema.prisma` through Prisma Migrate. Generate a descriptive lowercase `snake_case` migration name, review the generated SQL, and commit the schema and migration together. Never use `prisma db push` as the normal schema-change workflow.
- Treat every committed/applied migration as immutable. Correct a mistake with a new forward migration; do not edit migration SQL that has been applied in a shared environment.
- Review every production migration before deployment. Review destructive operations explicitly for data loss, locking, rollout order, backup/restore needs, and compatibility with deployed code. Do not make manual production schema edits as a normal workflow.
- Keep the Prisma schema and ordered migration history synchronized. Validate the schema and migration diff in CI/review; investigate drift instead of silently editing a live database. Prisma 7 CLI configuration and local commands are in `prisma.config.ts`.

## Seeds and tests

- Seed data is for local development and isolated tests only. Use synthetic data, deterministic fixtures, and idempotent upserts where repeat runs are useful. Never include customer data, real credentials, production secrets, or hardcoded production accounts. Production reference data, if ever needed, requires a separately reviewed deployment decision.
- Database-related tests should use an isolated disposable database when integration is needed and apply committed migrations. Test relevant FK behavior, unique constraints, relationships, transaction rollback/atomicity, and database error mapping. Keep pure validation/configuration checks runnable without PostgreSQL. Never point tests at production data.
- CI runs PostgreSQL tenant-boundary tests for employee operations, Teams, and LMS-016 TeamMembership using the production Prisma stores. The TeamMembership suite tests composite FK rejection, duplicate and concurrent inserts, active filtering, and cascade behavior.
- LMS-014 adds PostgreSQL checks for invitation scope, digest-only tokens, unique hashes, expiry/consumption, concurrent activation, inactive memberships, existing credentials, and rollback. Run them with `pnpm test:employee-invitation:db` against the dedicated test database.
- LMS-017 adds PostgreSQL tests for production employee-import handlers/stores, same-user memberships across organizations, organization-scoped employee-number conflicts, atomic rollback, and concurrent duplicate imports. Run them with `pnpm test:employee-import:db`; like the other database suites, they require the dedicated `TEST_DATABASE_URL`.
- LMS-018 adds `pnpm test:course-model:db`, which tests Course defaults, allowed duplicate titles, FK rejection, the composite candidate key, tenant-separated rows, and Organization cascade on the dedicated PostgreSQL 16 CI database.
- LMS-020 adds `pnpm test:course-module` and `pnpm test:course-module:db`. The PostgreSQL suite exercises production handlers and store, composite tenant FK rejection, unique/positive positions, reordering rollback, create/move races, DRAFT locking, and Course/Organization cascades.
- LMS-021 adds `pnpm test:lesson-model:db`. The PostgreSQL suite inserts every `LessonType`, directly tests required fields and position constraints, verifies composite tenant FKs and the Lesson candidate key, checks cross-module ordering, and proves Module/Course/Organization cascades.
- LMS-022 adds `pnpm test:lesson-builder` and `pnpm test:lesson-builder:db`. The PostgreSQL suite calls the production Lesson Builder handlers and Prisma store, tests type/content CHECK violations by direct SQL, tenant and role isolation, HTTPS/TEXT semantics, rollback, ordering races, Course publish races, and Module deletion interaction.

## Future tenant context and isolation

Tenant-owned entities must have an explicit organization/tenant relationship where the domain requires one, and their reads and writes must be scoped using trusted server-side tenant context derived from the authenticated identity and validated membership. A tenant ID from a browser, URL, or other client input is untrusted and cannot establish that context. LMS-009 provides the context API; LMS-010 applies it to employee operations and documents the limits of application enforcement. Organization foreign keys alone do not provide tenant isolation. See [Tenant Isolation](tenant-isolation.md) before introducing another tenant-owned model or query.

## Local database commands

| Command | Purpose |
| --- | --- |
| `pnpm db:generate` | Generate Prisma Client from the schema |
| `pnpm db:validate` | Validate the Prisma schema; also runs in CI |
| `pnpm db:migrate:dev --name <descriptive_name>` | Create and apply a local development migration |
| `pnpm db:health` | Run the server-side connectivity check |
| `pnpm test:db-config` | Test database URL validation |
| `pnpm test:employee-import` | Run employee CSV parser and handler tests |
| `pnpm test:employee-import:db` | Run production employee import tests against PostgreSQL |
| `pnpm test:course-model:db` | Run Course model tests against PostgreSQL |

LMS-014 migration `20261005140000_employee_invitations` adds cascading references from invitation rows to the user, organization, and membership, a unique token digest, and indexes for tenant/membership, user, and expiry lookups. It never stores a usable token or password data. Local setup and safe environment configuration are in the repository README. Prisma 7 reads migration configuration from `prisma.config.ts`; schema validation and client generation do not require a running database.

LMS-018 migration `20261006140000_course_model` adds the Course status enum and table, organization cascade FK, composite tenant candidate key, and organization list index. It adds no Course API or application mutation workflow.

LMS-023 migration `20261008140000_course_publishing` adds nullable `Course.publishedAt`, backfills historical PUBLISHED rows from `updatedAt`, then adds `Course_status_publishedAt_check`. PostgreSQL now rejects `DRAFT` with a timestamp and `PUBLISHED` without one. New drafts keep `publishedAt` null; the first application transition sets it in the same Course-locked transaction as the status update. See [Course Publishing](course-publishing.md).
