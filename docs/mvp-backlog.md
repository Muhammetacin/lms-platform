# MVP Backlog

This document is the central planning view for the remaining functional MVP and the parallel business-readiness work. It was first prepared on 2026-10-25 after reviewing the 30 then-existing ticket files (`LMS-001`–`LMS-024` and `LMS-084`–`LMS-089`), and is updated here for LMS-090 and LMS-091 delivery.

The detailed scope and implementation history stay in the ticket files. This backlog records epic order, current epic status, dependencies, next actions, and the evidence required to accept each epic.

## Technische afronding op main

Op 29 november 2026 gaf Muhammet Cin formeel akkoord voor de technisch afgesloten epics in dit overzicht, inclusief V2. Het akkoord is vastgelegd bij [PR #32](https://github.com/Muhammetacin/lms-platform/pull/32) en [PR #33](https://github.com/Muhammetacin/lms-platform/pull/33) op basis van de gecontroleerde stand van `main` bij commit `7736049`.

| Open epic | Tickets |
| --- | --- |
| [#34 Frontendreview na de MVP](https://github.com/Muhammetacin/lms-platform/issues/34) | #38–#41 |
| [#35 Productievoorbereiding en operationele verificatie](https://github.com/Muhammetacin/lms-platform/issues/35) | #42–#46 |
| [#36 Pilot en commerciële voorbereiding](https://github.com/Muhammetacin/lms-platform/issues/36) | #47–#48 |
| [#37 Echte uitnodigingsmail via Brevo](https://github.com/Muhammetacin/lms-platform/issues/37) | #49–#50, latere release |

Op 29 november 2026 zijn de onderstaande merges gecontroleerd op `main` en is de technische oplevering goedgekeurd en gesloten namens de COO. De geautomatiseerde V2-controles op [commit `1e47a9f`](https://github.com/Muhammetacin/lms-platform/commit/1e47a9fb6769feef8d293b8e2250ccaf5a599093) zijn geslaagd, inclusief 46 browsertests en 2 controles op de productiebuild. De producteigenaar bevestigde de uitgifte van het certificaat voor **Test 1** op staging. [GitHub CI](https://github.com/Muhammetacin/lms-platform/actions/runs/46289343284)

| Epic of werkstroom | Technisch gesloten op main | Acceptatie en opvolging |
| --- | --- | --- |
| Fundering (LMS-001–017) | `main`, PR's #1–#5 en #7 | Bestaande formele QA- en acceptatienotities staan in het ticketregister. |
| Cursusbeheer en cursusbouwer (LMS-018–024, LMS-084–089) | PR's #6, #8–#19 | [Formeel geaccepteerd](course-epic-local-acceptance.md). |
| Medewerker- en teambeheer (LMS-090–091) | [PR #21](https://github.com/Muhammetacin/lms-platform/pull/21), [PR #22](https://github.com/Muhammetacin/lms-platform/pull/22) | Formeel geaccepteerd. |
| Medewerkersportaal en cursustoewijzingen (LMS-092–099) | [PR #24](https://github.com/Muhammetacin/lms-platform/pull/24), [PR #25](https://github.com/Muhammetacin/lms-platform/pull/25) | Formeel geaccepteerd. |
| Quizbouwer, voortgang en rapportage (LMS-025, LMS-100–113) | [PR #26](https://github.com/Muhammetacin/lms-platform/pull/26), [PR #27](https://github.com/Muhammetacin/lms-platform/pull/27), [PR #28](https://github.com/Muhammetacin/lms-platform/pull/28) | Formeel geaccepteerd. |
| Brevo-integratie (LMS-052) | [PR #23](https://github.com/Muhammetacin/lms-platform/pull/23), [PR #29](https://github.com/Muhammetacin/lms-platform/pull/29) | Echte uitnodigingsmail en mailboxcontrole in een latere release. |
| Audit, inlogbeperking en releasecontroles (LMS-058, LMS-060, LMS-114–116) | [PR #29](https://github.com/Muhammetacin/lms-platform/pull/29), [PR #30](https://github.com/Muhammetacin/lms-platform/pull/30), [PR #31](https://github.com/Muhammetacin/lms-platform/pull/31) | Operationele verificatie en pilotbesluit volgens het [releaseplan](mvp-release.md). |
| Zelfgestuurd leren en certificering (LMS-117–121) | [PR #32](https://github.com/Muhammetacin/lms-platform/pull/32), mergecommit `d77d879` | [Formeel geaccepteerd](v2-learning-epic.md). |

## Epic status flow

Use these statuses in this order:

`PLANNED → IN PROGRESS → QA → CEO ACCEPTANCE → DONE`

| Status | Meaning |
| --- | --- |
| `PLANNED` | Scope and dependencies are known; implementation has not started. |
| `IN PROGRESS` | The epic is being implemented against its agreed scope. |
| `QA` | Implementation is complete and is undergoing the required functional, regression, and security review. |
| `CEO ACCEPTANCE` | Required QA has passed; formal business acceptance is waiting to be recorded. |
| `DONE` | Acceptance criteria and required sign-off are recorded. |

An epic moves to `DONE` only after its acceptance record exists. Ticket-level states such as “CODE COMPLETE” do not replace these epic statuses.

## Existing Ticket Register

This register preserves each ticket's status as written in its file. The GitHub column separately reports whether the implementation is present on `main` or its implementation pull request is merged. A merge does not change a ticket's recorded status to `DONE`. Ticket delivery notes are historical and remain untouched; where an old note says that a PR is open or unmerged, use the current GitHub PR state in the adjacent column for the merge fact.

For LMS-001–LMS-012, the ticket files and implementation commits are present on GitHub `main`; no separate ticket implementation PR was found in the repository PR history. For the later tickets, the linked PR is the implementation PR, except LMS-014, whose later PR #7 only backfilled its ticket record.

| Ticket and existing file | Status recorded in ticket | GitHub implementation / merge status | Particularities or open acceptance points |
| --- | --- | --- | --- |
| [LMS-001 — Repository & Project Foundation](../tickets/LMS-001.md) | `DONE` | Present on `main`; no separate ticket PR found. | Ticket records its acceptance criteria as complete. |
| [LMS-002 — Database Foundation](../tickets/LMS-002.md) | `CODE COMPLETE` | Present on `main`; no separate ticket PR found. | QA review is separate; ticket requires CEO/PO approval before production use. It is not recorded as `DONE`. |
| [LMS-003 — Base Database Conventions](../tickets/LMS-003.md) | `CODE COMPLETE` | Present on `main`; no separate ticket PR found. | Ticket explicitly says QA review is pending and must not be marked QA, approved, or DONE by implementation alone. |
| [LMS-004 — User Model](../tickets/LMS-004.md) | `CODE COMPLETE` | Present on `main`; no separate ticket PR found. | Ticket says QA review and approval remain separate from code completion; no `DONE` status is recorded. |
| [LMS-005 — Organization Model](../tickets/LMS-005.md) | `CODE COMPLETE` | Present on `main`; no separate ticket PR found. | Ticket says QA review and approval remain separate from code completion; no `DONE` status is recorded. |
| [LMS-006 — Organization Membership](../tickets/LMS-006.md) | `CODE COMPLETE` | Present on `main`; no separate ticket PR found. | Ticket says QA review and approval remain separate from code completion; no `DONE` status is recorded. |
| [LMS-007 — Authentication](../tickets/LMS-007.md) | `CODE COMPLETE` | Present on `main`; no separate ticket PR found. | Shared brute-force protection remains under LMS-060 before public production exposure; the ticket does not record formal `DONE`. |
| [LMS-008 — Authorization](../tickets/LMS-008.md) | `CODE COMPLETE` | Present on `main`; no separate ticket PR found. | The ticket records implementation completion, not a separate formal `DONE` acceptance. |
| [LMS-009 — Tenant Context](../tickets/LMS-009.md) | `CODE COMPLETE` | Present on `main`; no separate ticket PR found. | The ticket records implementation completion, not a separate formal `DONE` acceptance. |
| [LMS-010 — Establish Tenant Isolation](../tickets/LMS-010.md) | `CODE COMPLETE — external QA/security review required` | Present on `main`; no separate ticket PR found. | Independent external QA/security review remains required; the ticket explicitly says not to mark it `DONE`. |
| [LMS-011 — Organization Settings](../tickets/LMS-011.md) | `CODE COMPLETE` | Present on `main`; no separate ticket PR found. | Ticket records external QA/security review as outstanding; it is not `DONE`. |
| [LMS-012 — Employee Management](../tickets/LMS-012.md) | `CODE COMPLETE` | Present on `main`; no separate ticket PR found. | Ticket records external QA/security review as outstanding; employee UI is outside this ticket and remains LMS-090. |
| [LMS-013 — Employee Profile](../tickets/LMS-013.md) | `CODE COMPLETE` | [PR #1](https://github.com/Muhammetacin/lms-platform/pull/1) is merged. | Ticket records independent external QA/security review as outstanding; profile audit events depend on LMS-058. |
| [LMS-014 — Employee Invitation / Account Activation](../tickets/LMS-014.md) | `DONE` | Implementation [PR #2](https://github.com/Muhammetacin/lms-platform/pull/2) is merged; ticket-record backfill [PR #7](https://github.com/Muhammetacin/lms-platform/pull/7) is also merged. | Ticket was added as a historical governance backfill after implementation and review. Real email delivery and shared audit remain LMS-052 and LMS-058 follow-ups outside this ticket's scope. |
| [LMS-015 — Team Model](../tickets/LMS-015.md) | `CODE COMPLETE` | [PR #3](https://github.com/Muhammetacin/lms-platform/pull/3) is merged. | The ticket says `DONE` requires independent QA/COO review and merge; GitHub confirms the merge, but the ticket status remains `CODE COMPLETE` and does not record the review as accepted. |
| [LMS-016 — Team Membership](../tickets/LMS-016.md) | `CODE COMPLETE` | [PR #4](https://github.com/Muhammetacin/lms-platform/pull/4) is merged. | Ticket reserves `DONE` for after merge; it still records `CODE COMPLETE`, with no formal `DONE` status. Team audit events depend on LMS-058. |
| [LMS-017 — Employee Import](../tickets/LMS-017.md) | `CODE COMPLETE — READY FOR QA/SECURITY REVIEW. Implementation and PostgreSQL CI pass; independent review and merge are still pending.` | [PR #5](https://github.com/Muhammetacin/lms-platform/pull/5) is merged. | The ticket's note that merge is pending is stale against GitHub's merged PR state. Its status remains as written; independent QA/security review and formal `DONE` are not recorded. |
| [LMS-018 — Course Model](../tickets/LMS-018.md) | `CODE COMPLETE — READY FOR QA/SECURITY REVIEW.` | [PR #6](https://github.com/Muhammetacin/lms-platform/pull/6) is merged. | Ticket says independent QA/security review is required before `DONE`; it remains recorded as code complete. |
| [LMS-019 — Course CRUD](../tickets/LMS-019.md) | `CODE COMPLETE — READY FOR QA/SECURITY REVIEW` | [PR #8](https://github.com/Muhammetacin/lms-platform/pull/8) is merged. | Ticket says independent QA/security review is required before `DONE`; merge is confirmed, but no formal `DONE` status is recorded. |
| [LMS-020 — Course Modules](../tickets/LMS-020.md) | `CODE COMPLETE — READY FOR QA/SECURITY REVIEW` | [PR #9](https://github.com/Muhammetacin/lms-platform/pull/9) is merged. | Ticket's QA/security review gate is distinct from the merge; the ticket is not recorded as `DONE`. |
| [LMS-021 — Lesson Model](../tickets/LMS-021.md) | `CODE COMPLETE — READY FOR QA/SECURITY REVIEW` | [PR #10](https://github.com/Muhammetacin/lms-platform/pull/10) is merged. | The ticket contains an older note saying PR #10 was open/unmerged; current GitHub metadata confirms it is merged. Independent QA/security review and formal `DONE` are not recorded. |
| [LMS-022 — Lesson Builder](../tickets/LMS-022.md) | `CODE COMPLETE — READY FOR QA/SECURITY REVIEW` | [PR #11](https://github.com/Muhammetacin/lms-platform/pull/11) is merged. | The ticket's open-PR delivery note is historical; current GitHub metadata confirms the merge. Its code-complete status is not `DONE`. |
| [LMS-023 — Course Publishing](../tickets/LMS-023.md) | `CODE COMPLETE — READY FOR QA/SECURITY REVIEW` | [PR #12](https://github.com/Muhammetacin/lms-platform/pull/12) is merged. | The ticket's open/unmerged note is historical; current GitHub metadata confirms the merge. The ticket does not record formal `DONE`. |
| [LMS-024 — Course Preview](../tickets/LMS-024.md) | `CODE COMPLETE — READY FOR QA/SECURITY REVIEW` | [PR #13](https://github.com/Muhammetacin/lms-platform/pull/13) is merged. | The ticket says its PR should remain open for QA/security review; GitHub confirms the merge. The ticket status remains code complete, not `DONE`. |
| [LMS-084 — Admin Portal Foundation](../tickets/LMS-084.md) | `CODE COMPLETE — READY FOR QA/SECURITY REVIEW` | [PR #14](https://github.com/Muhammetacin/lms-platform/pull/14) is merged. | Ticket's QA-ready status is retained; it does not record formal `DONE`. It is part of the Course Epic, which still awaits CEO acceptance. |
| [LMS-085 — Course Management UI](../tickets/LMS-085.md) | `CODE COMPLETE — READY FOR QA/SECURITY REVIEW` | [PR #15](https://github.com/Muhammetacin/lms-platform/pull/15) is merged. | Ticket's QA-ready status is retained; the Course Epic's later browser/local acceptance and formal CEO acceptance remain separate. |
| [LMS-086 — Course Builder UI](../tickets/LMS-086.md) | `CODE COMPLETE — READY FOR QA/SECURITY REVIEW` | [PR #16](https://github.com/Muhammetacin/lms-platform/pull/16) is merged. | Ticket states feature completion is still acceptance pending and LMS-087 is the E2E/browser and local final gate. The Course Epic is not `DONE`. |
| [LMS-087 — Course Epic E2E & Local Acceptance](../tickets/LMS-087.md) | `CODE COMPLETE — READY FOR QA/SECURITY REVIEW` | [PR #17](https://github.com/Muhammetacin/lms-platform/pull/17) is merged. | CEO local acceptance remains pending; the sign-off record is unsigned. The Course Epic remains `ACCEPTANCE PENDING`. |
| [LMS-088 — Course UX Polish & Final Acceptance](../tickets/LMS-088.md) | `CODE COMPLETE — READY FOR COO QA/SECURITY REVIEW` | [PR #18](https://github.com/Muhammetacin/lms-platform/pull/18) is merged. | The ticket's COO review, exact-head checks, local retest, and CEO acceptance are distinct from merge. It explicitly does not close the Course Epic. |
| [LMS-089 — Course Builder UX Redesign (MVP Interim)](../tickets/LMS-089.md) | `IMPLEMENTED — LOCAL DATABASE/CEO ACCEPTANCE PENDING` | [PR #19](https://github.com/Muhammetacin/lms-platform/pull/19) is merged; the ticket records passing CI on its reviewed implementation head. | Local PostgreSQL/E2E acceptance was not completed in the recorded environment; CEO local acceptance remains pending. The Course Epic is not formally accepted or `DONE`. |
| [LMS-090 — Employee Management UI](../tickets/LMS-090.md) | `CODE COMPLETE — AUTOMATED CI PASSED; COO REVIEW AND CEO ACCEPTANCE PENDING` | [PR #21](https://github.com/Muhammetacin/lms-platform/pull/21) merged as `328c800fc4ba9e78f535341661f8aba833a34424`. The merge commit's PostgreSQL, Playwright, lint, typecheck, and build CI passed in [workflow run 40221599958](https://github.com/Muhammetacin/lms-platform/actions/runs/40221599958). | CEO positive local feedback is recorded against the merge commit and CI run. It is not a formal acceptance record: the completed checklist and local environment details were not supplied. Technical closeout is recorded above. Explicit CEO acceptance is recorded above. |
| [LMS-091 — Team Management UI](../tickets/LMS-091.md) | `QA — COO local acceptance membership defect fixed; code CI green; COO review and CEO local acceptance pending` | [PR #22](https://github.com/Muhammetacin/lms-platform/pull/22) merged to `main` as `bdf7ffe`; [run 40295627817](https://github.com/Muhammetacin/lms-platform/actions/runs/40295627817) passed PostgreSQL, lint, typecheck, build, and all 30 Playwright scenarios on code head `8fcce4eae4b6ab7c16d7f30e2f3ada754fd04f7e`. | Reuses LMS-015/016 APIs; adds team overview and membership UI and a focused MEMBER profile-field redaction correction. A persisted empty-Team endpoint regression compares Team, members, and employee responses. Do not access `lms_platform`; technical closeout is recorded above. Explicit CEO acceptance is recorded above. |

### Foundation epic summary

LMS-001–LMS-017 establish the repository, database, identity, authorization, tenant context, organization, employee, and Team foundations. GitHub confirms the work is present on `main`; implementation PRs #1–#5 are merged for LMS-013–LMS-017 (LMS-014 also has the merged ticket-record backfill PR #7). The ticket files formally mark LMS-001 and LMS-014 `DONE`; the other tickets retain their recorded `CODE COMPLETE` states, including tickets with outstanding QA/security review. A merged implementation is not a formal ticket-level `DONE` acceptance.

## MVP delivery order and original acceptance criteria

The delivery sequence below preserves the original scope and acceptance criteria. The technical closeout above records the current integrations and remaining decisions.

| Priority | Epic | Status at planning | Dependencies | Acceptance work at planning | Acceptance criteria |
| --- | --- | --- | --- | --- | --- |
| Gate, parallel closeout | Course Epic: course authoring and publishing (`LMS-018`–`LMS-024`, `LMS-084`–`LMS-089`) | `CEO ACCEPTANCE` | Reviewed Course Epic commit; LMS-087 browser/local acceptance path; CEO walkthrough | Complete the LMS-087 local walkthrough and the ticket-specific LMS-088/089 UX checks against the exact reviewed commit; record the CEO's formal decision in the acceptance record. | CEO decision is recorded against the reviewed commit; the LMS-087 course creation, modules/lessons, preview, and publishing checklist and the LMS-088/089 UX checks are complete; remaining acceptance defects are resolved or explicitly recorded; epic status changes to `DONE` only after sign-off. |
| P1 — next | Employee Management UI (`LMS-090`) | `QA` | Admin Portal foundation (`LMS-084`); employee, profile, invitation, and import capabilities (`LMS-012`–`LMS-014`, `LMS-017`); authentication, authorization, and tenant context (`LMS-007`–`LMS-010`). Invitation sending is enabled by LMS-052; account, sender-domain verification, and privacy prerequisites remain operational. | Complete independent COO review of the open PR; then complete the CEO local checklist and record the decision against the reviewed commit. | OWNER/ADMIN users can find, view, add, edit profile details, deactivate, and import employees using existing tenant-scoped APIs; role restrictions and tenant boundaries hold; validation, empty, loading, success, and failure states are clear; the 100-record list limit is disclosed; invitation email acceptance is distinguished from inbox delivery and failures never claim success; responsive and keyboard checks pass; PostgreSQL and isolated Playwright CI pass; the ticket and epic remain short of `DONE` until CEO sign-off. |
| P2 | Team Management UI (`LMS-091`) | `QA` | LMS-015 Team API and LMS-016 Team Membership; employee identities from LMS-012/017; LMS-090 is merged, with formal COO/CEO acceptance still pending. | Confirm green checks on the final ticket-evidence head; obtain independent COO review; then complete the CEO local restart-and-membership checklist and record the decision. | OWNER/ADMIN users can manage organization-owned Teams and add/remove active organization employees; existing empty and populated Teams load after refresh/restart; employees can belong to multiple teams; API and tenant checks remain authoritative; MEMBER retains allowed reads but cannot manage or enter Admin Portal and does not receive another employee's protected profile fields; 100-record limits are explicit; validation, empty/loading/error, dirty-form, confirmation, keyboard, and responsive behavior pass. No managers, hierarchy, assignments, roles, or invitations are added; LMS-091 remains short of `DONE` until COO review and CEO acceptance. |
| P3 | Email delivery (`LMS-052`) | `QA` | LMS-014's invitation delivery boundary and activation flow; CEO-approved Brevo integration; account, sender-domain verification, DPA/privacy assessment, and credentials remain operational prerequisites for live sending. | Complete independent COO review, then CEO local acceptance with an approved Brevo account and verified sender; record the formal decision against the reviewed commit. | OWNER/ADMIN invitation requests use the server-side provider boundary; Brevo acceptance/failure is reported without claiming inbox delivery or exposing invitation tokens; HTML/plain-text templates support the existing one-time, 72-hour activation flow; tenant and role protections remain; secrets stay out of source/logs; automated tests use only a mock provider; live local acceptance and formal sign-off remain pending before `DONE`. |
| P4 | Learner Portal ([LMS-092](../tickets/LMS-092.md), [LMS-093](../tickets/LMS-093.md), [LMS-094](../tickets/LMS-094.md)) | `QA` | Authentication, active tenant membership, and account activation (`LMS-007`, `LMS-009`, `LMS-014`, `LMS-052`). | Verify the login routing and learner page in CI. Record the tested commit, results, review, and acceptance on the epic pull request. | Active MEMBERs land on the responsive Dutch `/learn` page and see the assigned-courses empty state. OWNER and ADMIN retain their dashboard. Unauthenticated and inactive accounts cannot access the learner page. The portal uses the existing logout flow. Course access follows in P5. |
| P5 | Course assignments ([LMS-095](../tickets/LMS-095.md), [LMS-096](../tickets/LMS-096.md), [LMS-097](../tickets/LMS-097.md), [LMS-098](../tickets/LMS-098.md), [LMS-099](../tickets/LMS-099.md)) | `QA` | Learner Portal (P4), published courses, active employee memberships, and Team Membership (LMS-016). | Run the full PostgreSQL and Playwright checks and record review and acceptance in the epic pull request. | Administrators manage direct and team grants for published courses in their organization. Active learners can list and read assigned courses through either grant, with no duplicates. Removing the last grant stops access. Shared audit persistence follows under LMS-058. |
| P6 | Quiz Builder ([LMS-025](../tickets/LMS-025.md), LMS-100–104) | `QA` | Course Builder, course publishing, and assignments (P5). | Verify authoring, publishing, assigned learner access, and scored attempts in PostgreSQL and Playwright. Record the tested commit and review on the epic pull request. | Authorized authors configure single-answer questions on quiz lessons. Publishing locks quiz definitions. Assigned learners take quizzes and can see their own saved scores and retry. |
| P7 | Learning progress ([LMS-105](../tickets/LMS-105.md), LMS-106–109) | `QA` | Course assignments (P5), learner portal (P4), and quiz attempts (P6). | Verify completion, assignment scope, quiz retries, and reassignment in PostgreSQL and Playwright. Record the reviewed commit and CI run on the epic pull request. | Learners see their own course progress and can mark ordinary lessons complete. A saved quiz attempt completes its lesson. Authorized administrators see counts for active course assignees within their organization. |
| P8 | Reporting ([LMS-110](../tickets/LMS-110.md), LMS-111–113) | `QA` | Employee and Team management, course assignments, quiz outcomes and progress (P5–P7). | Check report counts against PostgreSQL progress and verify filters, quiz results and authorization in Playwright. Record evidence on the epic pull request. | Authorized administrators can read published-course totals and assignee details in their own organization. Team and status filters apply to totals and details. Quiz scores use the last saved attempt per quiz. |
| P9 | [MVP release](mvp-release.md) ([LMS-114](../tickets/LMS-114.md)) | `QA` | All functional MVP epics above; Course Epic formal acceptance; email delivery (`LMS-052`); shared audit (`LMS-058`) and rate limiting (`LMS-060`) release gates; operational and pilot readiness. | Verify the release candidate in CI. Complete the staging and operational checks and record the CEO pilot decision. | Required CI and browser checks pass on the release commit; critical security and tenant-isolation checks pass; login brute-force protection is in place under LMS-060 before public production exposure; required audit events use LMS-058; invitation delivery works; the CEO records MVP acceptance and a named pilot cohort can be onboarded with support and rollback steps. |

## Parallel release gates and original roadmap references

These identifiers are existing roadmap references and remain part of the plan:

- **LMS-025 — Quiz:** the Quiz Builder epic at P6.
- **LMS-052 — Email delivery:** the real invitation email integration at P3.
- **LMS-058 — Audit:** the shared audit mechanism used by employee, Team, invitation, assignment, and other sensitive mutations; it is a release dependency where required events are in scope.
- **LMS-060 — Rate limiting:** shared brute-force protection required before public production exposure of login, as recorded in the authentication documentation.

Do not create duplicate tickets for these roadmap items. This planning document does not create or change product APIs, database models, or ticket scope.

| Priority | Epic | Status at planning | Dependencies | Acceptance work at planning | Acceptance criteria |
| --- | --- | --- | --- | --- | --- |
| Parallel release gate | Shared audit ([LMS-058](../tickets/LMS-058.md)) | `QA` | Existing employee, invitation, Team, and future assignment mutation boundaries; approved event and retention requirements. | Confirm the MVP audit-event list and implement it through the existing LMS-058 roadmap item. | Required sensitive MVP actions record actor, organization, action, target, and timestamp using the shared mechanism; audit data is tenant-protected and does not contain secrets or invitation tokens; required events can be verified before release. |
| Parallel release gate | Shared rate limiting ([LMS-060](../tickets/LMS-060.md)) | `QA` | Authentication routes and a deployment-aware shared limiter with a trusted client identity contract. | Confirm deployment and trusted-proxy assumptions, then complete LMS-060 before public production login exposure. | Login brute-force attempts are limited across application instances using the reviewed identity contract; limits and failure behavior are documented and tested; credentials and sensitive request data are not logged. |

## Parallel business readiness

| Priority | Epic | Current status | Dependencies | Next action | Acceptance criteria |
| --- | --- | --- | --- | --- | --- |
| Parallel with P1 onward | Pilot customers, pricing model, and commercial preparation | `PLANNED` | Product Vision and a demoable Course/Admin path; CEO/business-owner decisions; security and operational readiness for the chosen pilot profile. | Start customer discovery in parallel with LMS-090: identify candidate pilot organizations, validate their learning-management needs, and develop a pricing hypothesis. | A documented pilot profile and candidate list exist; discovery records validated needs and success measures; pricing assumptions and packaging options are documented for a decision; onboarding, support, privacy/security, and commercial materials are ready for the selected pilot; launch/no-launch decision and responsible owners are recorded. |

This work proceeds alongside engineering and does not change the feature priority order. Pilot commitments and commercial promises must match capabilities actually accepted for the MVP.

The Learner Portal may begin with its authenticated shell, navigation, and no-assignment interface before Course Assignments is implemented. Access to an individual or Team's assigned courses remains gated on P5 Course Assignments and its authorization rules; a portal interface alone grants no course access.

## V2 functional development

De uitbreiding voor zelfgestuurd leren is opgenomen in [V2 — Zelfgestuurd leren en certificering](v2-learning-epic.md). Dit is een aparte epic met LMS-117 tot en met LMS-121.

## Post-MVP frontend review

| Epic | Current status | Dependencies | Next action | Acceptance criteria |
| --- | --- | --- | --- | --- |
| Full frontend review | `PLANNED` | Functional MVP complete and accepted, including Admin, Learner, Quiz, employee management, and reporting experiences. This review follows the functional MVP and is not a release prerequisite. | After the MVP is functionally complete, review the full product across visual consistency, responsive behavior, accessibility, and end-to-end task clarity. | Findings cover Admin, Learner, Quiz, employee management, reporting, responsive behavior, visual consistency, and accessibility; each finding has severity and an owner or explicit disposition; agreed follow-up work is prioritized separately from the completed MVP. |

## Planning rules

- Keep the functional order P1 through P9; handle the Course Epic acceptance gate and business-readiness work in parallel.
- Preserve the CEO acceptance gate for the Course Epic until the formal final acceptance is recorded.
- Keep the comprehensive frontend review after functional MVP completion.
- Before implementation starts on a planned epic, agree its detailed scope and acceptance evidence in the relevant existing roadmap ticket or a newly assigned ticket. Do not reuse an existing LMS identifier for a different scope.
