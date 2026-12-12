# ADR-058 — Shared audit events

Audit events store the organization, authenticated actor's user ID, an enumerated action, a target ID, an optional related ID and a timestamp. The actor must belong to the organization. Activation uses the verified invitation identity. Events never store field values, credentials, email addresses, request bodies or invitation tokens.

Employee creation, name and profile changes, deactivation and bulk import are recorded. A bulk import records one event against the organization. Team create, update, delete, member add and member remove are recorded. Direct and team course grants and revocations record the course and the employee membership or team. Implicit child removals are covered by the parent team deletion event. No-op grants and revocations write no event. Invitation creation records that an activation record was issued. It is independent of provider acceptance or mailbox delivery. Successful activation records the credential-creation event.

The event is inserted inside the same PostgreSQL transaction as the change. Insertion failure aborts that change. Target and actor IDs are retained when the associated record is removed, while deleting the organization cascades to its audit events.

## Access and retention (update 2026-12-12, LMS-058, #44)

- **Who can read:** only the directeur (`OWNER`) of a school, and the platformbeheerder who acts as directeur, through the read-only page `/admin/audit` (permission `VIEW_AUDIT_LOG`). Every query is scoped to the active school; names of records from another school are never resolved. There is no write or delete action in the application.
- **What is shown:** time (Europe/Brussels), actor name, action and the affected record (klas, cursus, leerling, klasbadge). Records that no longer exist show as "Niet meer aanwezig". No field values or e-mail contents are stored or shown.
- **Retention:** approved by the product owner on 2026-12-12: **365 days** (one school year). `AUDIT_RETENTION_DAYS` may override it within 30–3650 days; an invalid value stops the cleanup instead of guessing.
- **Cleanup:** `pnpm db:audit-cleanup` removes events older than the retention across all schools and prints only a count; `--dry-run` only counts. Run it daily from a scheduled job on the hosting provider (to be configured on Railway with the owner's approval). Responsible for the cleanup: the operational owner (Muhammet Cin).

See [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html#data-to-exclude).
