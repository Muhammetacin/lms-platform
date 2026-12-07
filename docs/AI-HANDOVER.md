# AI Project Handover — LMS Platform

**Snapshot date:** 7 December 2026  
**Repository:** [Muhammetacin/lms-platform](https://github.com/Muhammetacin/lms-platform)  
**Default branch:** `main`  
**Handover branch:** `docs/claude-handover`  
**Purpose:** Give Claude Code the product, engineering, governance and current-work context needed to continue this existing product without restarting discovery or treating historical proposals as current requirements.

> This document is a navigation and status snapshot, not a replacement for the source code, ticket files, ADRs, release runbook or live GitHub state. Re-check GitHub Issues, PRs and `main` before choosing work. Do not infer completion from a merge alone.

## 1. Read these sources first

1. [`AGENTS.md`](../AGENTS.md) — Next.js-specific agent guidance. The repository warns that its installed Next.js version has breaking changes; inspect the matching documentation under `node_modules/next/dist/docs/` before changing Next.js code.
2. [`AGENT_RULES.md`](../AGENT_RULES.md) — binding engineering, scope, testing, acceptance and release rules.
3. [`README.md`](../README.md) — setup, scripts and project structure. Some older narrative text may lag behind the current learner features; verify against the implementation and later docs.
4. [Product vision](00-product-vision.md) and [central MVP backlog](mvp-backlog.md) — product intent, epic history, dependencies and ticket register.
5. [Independent QA review (30 Nov 2026)](independent-qa-review-2026-11-30.md) — risk-based QA findings; distinguishes CI evidence from real staging/operational proof.
6. [MVP release and pilot runbook](mvp-release.md) — release gates and operational acceptance.
7. [V2 learning epic](v2-learning-epic.md) — learner self-service, progress and certification acceptance.
8. Relevant domain docs: [authentication](authentication.md), [authorization](authorization.md), [tenant context](tenant-context.md), [tenant isolation](tenant-isolation.md), [database](database.md), [organization settings](organization-settings.md), [employee management](employee-management.md), [employee import](employee-import.md), [courses](courses.md), [course modules](course-modules.md), [lessons](lessons.md), [course preview](course-preview.md), [course publishing](course-publishing.md), [email delivery](email-delivery.md), [teams](teams.md).
9. Read the relevant `tickets/*.md` file(s) and linked GitHub Issue/PR before changing a feature. Read applicable `docs/decisions/ADR-*.md` records before changing architecture or security behavior.

## 2. Product overview and current product shape

LMS is an organization-aware, multi-tenant learning platform intended to become a commercial SaaS product. It has an administrator experience and a learner/employee experience. The user declared a v1.0 product milestone and requested the visible `v1.0` label beside the language selector in both portals; the corresponding GitHub issue #97 is closed and commits #96/#98 are on main. This UI label must **not** be interpreted as proof that all production-release gates or a public commercial launch are complete.

The current repository and recent merged work cover, among other things:

- User authentication, sessions, organization membership and authorization.
- Organization selection and organization-scoped administration.
- Employee/member lifecycle, invitations/activation, CSV import and profile information.
- Teams and team membership.
- Course creation/management, ordered modules and lessons, preview and publishing.
- Course assignments, learner catalog/self-enrolment and learning progress.
- Quizzes, practical task submissions/review, reporting and course awards.
- Badges/certificates, sharing achievements and a learner leaderboard.
- Dutch and Turkish localization, responsive layouts and shared UI conventions.
- Lesson media/document upload and learner-side viewing/downloading.
- Transactional invitation email integration through a replaceable provider and Brevo adapter.

Treat this as a high-level map, not a claim that every edge case has passed independent production acceptance. The source code, tests, ticket acceptance criteria and QA report determine exact behavior.

## 3. Technology and repository facts verified on GitHub

- Next.js App Router, React, TypeScript.
- Prisma ORM and PostgreSQL.
- pnpm; `package.json` pins `pnpm@11.25.0`.
- `package.json` currently declares Next.js `16.3.6`, React `19.3.0`, Prisma `7.3.0`, TypeScript `5.9.3`.
- Node.js 22 or later (see README).
- GitHub Actions workflow: `.github/workflows/ci.yml`.
- Hosting/deployment workflow used by the team: Railway (staging has been used for acceptance); do not assume production is approved.
- Invitation email provider: Brevo adapter; actual sender-domain configuration is a separate open operational item.
- Main application areas: `src/app/`, `src/components/`, `src/lib/`; Prisma schema/migrations in `prisma/`; tests in `tests/`; scoped ticket specs in `tickets/`; product/architecture docs in `docs/`.

Useful scripts (always check current `package.json` for the full list):
- `pnpm install --frozen-lockfile`
- `pnpm db:validate`
- `pnpm db:generate`
- `pnpm lint`
- `pnpm typecheck`
- `pnpm build`
- Focused domain tests such as `pnpm test:course-preview`, `pnpm test:course-publishing`, and the other `test:*` scripts.
- `pnpm test:e2e` for Playwright against a dedicated local E2E database.

Do not run destructive migrations, database resets, E2E seeding or cleanup against staging or production. Use a dedicated local/test database only.

## 4. Roles, tenant model and important product decisions

### Roles

- **Platform administrator:** one global platform-admin account per database/environment, represented by `User.platformAdmin`. It manages the organization catalog and platform-level organization actions.
- **Organization owner / administrator:** organization-scoped roles; multiple organization administrators may exist within an organization.
- **Coach / teacher:** organization-scoped role for managing courses, teams and ordinary employees within that organization, without platform-wide or organization-settings authority.
- **Member / employee / learner:** organization-scoped participant with learner access and their own progress/profile/awards.

The exact permission matrix is in [authorization.md](authorization.md), [organization-settings.md](organization-settings.md), [tenant-context.md](tenant-context.md) and [tenant-isolation.md](tenant-isolation.md). Never rely on client-side role hiding: every protected operation must enforce server-side authorization and trusted tenant context.

### Tenant/security invariants

- Organization scope must be derived from authenticated membership and trusted server-side tenant context, not accepted from arbitrary client-supplied organization IDs.
- Every tenant-owned read/write must be scoped and tested for cross-organization isolation.
- Re-check active membership and role for mutations; organization switching must not allow stale tabs to continue writing under an old tenant context.
- Preserve the database-level composite relations/constraints and transaction/locking behavior already implemented.
- Keep secrets server-side. Never print, commit, copy into docs or expose real credentials, invitation tokens, activation URLs, session tokens or provider response bodies.
- Audit events and logs must avoid unnecessary personal data and secrets.
- Invitation tokens are single-use, time-limited and stored as hashes; preserve the existing activation security design.
- Platform admin assignment is an explicit database operation; do not casually add a UI flow or bypass its safeguards.

## 5. Development and acceptance workflow — mandatory

Follow [AGENT_RULES.md](../AGENT_RULES.md). In practical terms:

1. Select one existing GitHub Issue/ticket and work only within its agreed scope.
2. Before coding, inspect current main, relevant code, tests, docs, ADRs, issue history and linked PRs. Establish whether the work is already implemented or the issue is stale.
3. Explain the intended change and impact before touching security-sensitive or data-model behavior.
4. Deliver vertical slices: **Database → Backend/API → Frontend/UI → Integration/E2E → local acceptance**.
5. Add/update tests and documentation. Keep tenant isolation, accessibility, responsive layouts and NL/TR translations in scope where relevant.
6. Run focused tests plus required `pnpm db:validate`, `pnpm lint`, `pnpm typecheck`, `pnpm build` and relevant database/Playwright CI.
7. Use a focused branch, ticket-linked commits and a PR. Do not bypass green CI or required review.
8. Report exact commit SHA, changed files, tests run/results, limitations and any migration/deployment implications.
9. Do not mark an epic DONE merely because code is merged or CI is green. Record explicit product-owner acceptance against the exact reviewed commit where required.
10. The product owner’s explicit acceptance phrase used in this project is **“ik ga akkoord”**. Do not infer acceptance from silence.
11. Do not deploy, migrate a hosted database, alter Railway settings/secrets, send live emails or invite real users unless the user has explicitly authorized that action for the specific change. The user previously authorized automatic Railway staging deploys when main is green for the former workflow, but this handover must not be interpreted as blanket permission for production deployment or external side effects.
12. Keep tickets and documentation synchronized. If an issue is already implemented, verify exact evidence and request/perform proper closure rather than re-implementing it.

## 6. UI/UX and localization decisions

The user expects a consistent, polished LMS house style. Preserve existing shared components rather than introducing one-off variants.

Known approved directions from the product owner and merged work:

- Consistent page headers, section labels and primary actions across administrator pages.
- Use the Organizations page as the reference for table/action conventions where that remains consistent with current components.
- Compact icon actions with clear accessible names; plus for create/add and pencil for edit.
- Consistent searchable dropdowns/filters and status badges.
- Sidebar/navigation remains usable at fixed viewport height; logout remains reachable.
- Dutch and Turkish are first-class languages. Language selection stays visible in the sidebar/header area as implemented; keep all new user-facing copy translated, including validation, errors, dialogs, empty states and accessibility labels.
- Responsive layouts must avoid horizontal page scrolling on narrow screens. Prefer responsive cards/tiles over forcing wide tables where appropriate.
- Preserve accessible keyboard operation, visible focus, labels, dialog semantics and meaningful loading/error/success states.
- Learner profile and achievements should remain compact and focused; follow the current implementation and open profile issue rather than reviving superseded mockups.
- Version label `v1.0` is displayed beside the language selector as delivered in issues #96–#98.

These are product decisions, not permission to redesign unrelated screens. Check issue #89 and the relevant merged UI tickets before making broad style changes.

## 7. GitHub work snapshot — checked 7 December 2026

### Open GitHub issues observed

The following issues appeared open in the repository search at the time of this snapshot. Re-query GitHub before acting because issue states can change.

**Product/UX issues whose implementation may already be partly or fully merged — verify before rework:**
- [#94 — Vereenvoudig deelnemersprofiel en vernieuw het scorebord](https://github.com/Muhammetacin/lms-platform/issues/94). The issue remained open in the snapshot; commit/PR #95 describes a profile/scoreboard refresh. Compare acceptance criteria with the merged implementation and staging, then update/close the issue if genuinely complete.
- [#89 — Vergelijk paginaopmaak en componenten voor uniforme LMS-huisstijl](https://github.com/Muhammetacin/lms-platform/issues/89). This appears to be design/inventory work; later UI changes were merged. Confirm whether the issue is a parent decision record or stale open bookkeeping.
- [#90 — Organisaties pauzeren, actie-iconen en tabbladen in cursusbeheer](https://github.com/Muhammetacin/lms-platform/issues/90). Its description records implementation in PR #91, while the issue appeared open. Verify acceptance and close if appropriate.
- [#63 — Epic: Organisaties selecteren en beheren](https://github.com/Muhammetacin/lms-platform/issues/63). Most implementation checklist items are marked complete; the remaining staging acceptance checkbox was still open in its body. Verify staging and explicit acceptance.

**Functional, operational and business follow-up:**
- [#66 — Leg leerhistoriek vast bij inhoudswijzigingen na een publicatie](https://github.com/Muhammetacin/lms-platform/issues/66). Decide and test what happens to existing enrolments, progress, quiz attempts, task submissions and awards when published lesson content changes/deletes.
- [#49 — Configureer een eigen afzenderadres voor uitnodigingsmails](https://github.com/Muhammetacin/lms-platform/issues/49). Verify the sender domain in Brevo and configure the approved sender address in the intended Railway environment; do not put credentials in GitHub.
- [#35 — Epic: productievoorbereiding en operationele verificatie](https://github.com/Muhammetacin/lms-platform/issues/35), with:
  - [#42 — Verifieer de releasekandidaat en de inloggateway](https://github.com/Muhammetacin/lms-platform/issues/42)
  - [#43 — Onafhankelijke QA- en securityreview van de fundering](https://github.com/Muhammetacin/lms-platform/issues/43)
  - [#44 — Verifieer auditlog en bewaartermijn op staging](https://github.com/Muhammetacin/lms-platform/issues/44)
  - [#45 — Back-up- en herstelproef bij de hostingprovider](https://github.com/Muhammetacin/lms-platform/issues/45)
  - [#46 — Monitoring, meldingen en support testen](https://github.com/Muhammetacin/lms-platform/issues/46)
- [#36 — Epic: pilot en commerciële voorbereiding](https://github.com/Muhammetacin/lms-platform/issues/36), with:
  - [#47 — Selecteer een pilotorganisatie en werk het prijsvoorstel uit](https://github.com/Muhammetacin/lms-platform/issues/47)
  - [#48 — Bereid de pilot voor en leg het startbesluit vast](https://github.com/Muhammetacin/lms-platform/issues/48)

### Open pull request observed

- [PR #69 — Registreer veilige Brevo-diagnostiek voor activatiemails](https://github.com/Muhammetacin/lms-platform/pull/69) appeared open. It is related to #50 and adds safe diagnostic metadata while avoiding provider response text in logs. Review the diff, exact-head CI and security implications before merging. Do not assume it is merged.

### Recently merged work visible in recent main commits

The most recent commit search returned:
- [4e35b1e — Place v1.0 to the right of language selector](https://github.com/Muhammetacin/lms-platform/commit/4e35b1ea0beabdb69736b70f4b982e69a5028e20).
- [53a0fa5 — Show v1.0 in both LMS portals](https://github.com/Muhammetacin/lms-platform/commit/53a0fa5b2cb254b7f8f598b3728092775f518a38).
- [e290041 — Simplify learner profile and refresh scoreboard](https://github.com/Muhammetacin/lms-platform/commit/e290041e05aa03bfd9215b6324090613611c3591).
- [1b15370 — Align organization columns, filters and primary actions](https://github.com/Muhammetacin/lms-platform/commit/1b15370b025c47e9da83206bf28b8186e14146cf).
- [0b15f47 — Unify page headers, status badges and mobile LMS overviews](https://github.com/Muhammetacin/lms-platform/commit/0b15f47def9e72cc7ab5ebd569b0ade19606d520).
- [e16827d — Organization inactive state, action icons and course tabs](https://github.com/Muhammetacin/lms-platform/commit/e16827d6a2996d9610c1a4152e1d54ba19f702b6).
- [974d102 — One platform admin and separate coach permissions per organization](https://github.com/Muhammetacin/lms-platform/commit/974d102841b517575b99708554d2170b732b9515).
- [61e35ef — Complete Dutch and Turkish localization](https://github.com/Muhammetacin/lms-platform/commit/61e35ef97a55028c4855ad2eb81c1181a057f00f).
- [5cd488e — Leaderboard for shared badges and certificates](https://github.com/Muhammetacin/lms-platform/commit/5cd488edf3081eb9c1ee08302c9feac3e3ac3a01).
- [7d9b2c5 — Unify media editing and normalize upload filenames](https://github.com/Muhammetacin/lms-platform/commit/7d9b2c5f4cac06c65473af4c989d906e97f1ba57).

Commit presence is evidence of code history, not by itself proof of final user acceptance or production deployment.

## 8. Release, staging and commercial readiness

The product has been exercised on Railway staging. Invitation email integration uses Brevo and a real invitation was tested successfully with the then-current Gmail sender. The verified custom-domain sender remains a separate task (#49). The user has previously asked for automatic Railway staging deployment after green main CI; confirm the current Railway connection and environment before any deploy action.

The release runbook and QA report are authoritative. Important outstanding production proof includes:
- Exact release candidate and trusted ingress/login gateway behavior.
- Independent security/QA review of the tenant/auth foundation.
- Audit access and retention decision, confirmed on staging.
- Provider-managed backups and an actual isolated restore rehearsal.
- Monitoring/alert delivery, named operational owner and support contact.
- Real Brevo sender-domain verification and mailbox delivery/activation proof with approved configuration.
- Pilot organization, pricing assumptions, participants, support and explicit go/no-go decision.

Do not describe the application as production-ready or commercially launched until the relevant gates in [mvp-release.md](mvp-release.md) are completed and the product owner explicitly approves the pilot/release.

## 9. Recommended next actions for Claude

**First session: discovery only; do not change code.**

1. Read the documents listed in section 1.
2. Fetch the latest `main` SHA and re-query all open issues and PRs. Confirm whether #69 is still open and whether any issues above have changed.
3. Inspect the current code, schema, migrations, tests, CI workflow and deployment docs. Identify any mismatch between the README, product docs, issue states and actual implementation.
4. Inspect the merged implementation for #94/#95 and #89–#92. Identify which issues need only bookkeeping/acceptance versus further code.
5. Inspect PR #69's diff and checks; do not merge without review.
6. Produce a concise current-state report with:
   - actual main SHA and CI status;
   - feature-by-feature implementation state;
   - issues/PRs grouped into stale bookkeeping, code work, QA/security, operations and business;
   - risks, blockers and next recommended ticket;
   - evidence links and confidence/unknowns.
7. Wait for the product owner's approval before implementation, merging, deployment, database changes or live email.

**Suggested priority:** first reconcile the post-v1.0 issues and the open Brevo diagnostics PR; then progress the P9 operational/security gates and pilot preparation. Treat #66 (learning history semantics) as a product/data-integrity decision that should be resolved before destructive content-lifecycle changes.

## 10. Product owner working preferences and collaboration context

- The product owner is the decision-maker and expects clear, direct progress reporting.
- Work in small, traceable tickets; do not bundle unrelated improvements.
- Preserve already approved UI decisions and avoid surprise redesigns.
- Explain trade-offs and risks before security-sensitive or irreversible changes.
- Ask for explicit acceptance at the agreed gate; the owner uses “ik ga akkoord”.
- Keep the user informed about exactly what was tested and what remains unverified.
- Do not ask the owner to repeat decisions already documented in this repository; search docs, ADRs, issues and PR discussions first.

---
**End of handover.** Revalidate every live status and environment fact before acting.
