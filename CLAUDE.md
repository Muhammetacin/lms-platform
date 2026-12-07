@AGENTS.md

# Claude Code — LMS Platform

Before doing any work, read:
- `AGENT_RULES.md` (mandatory repository scope, testing and acceptance rules)
- `docs/AI-HANDOVER.md` (product context, decisions, GitHub snapshot and next steps)
- The relevant product/domain docs, ADRs and ticket file for the active task

## Working contract

- This is an existing production-oriented multi-tenant LMS. Do not scaffold a replacement or assume the README's older product summary is current.
- Treat code, migrations, tests and current GitHub issue/PR state as the implementation truth. Treat product docs, ADRs and accepted decisions as requirements truth. Where they conflict, report the discrepancy; do not silently choose.
- Re-check `main`, open issues and PRs before selecting work. The handover document is a dated snapshot, not live status.
- Work on one approved ticket at a time and only within its scope.
- Preserve tenant isolation, server-side authorization, audit/security controls, accessibility, responsive behavior and complete Dutch/Turkish localization.
- Before changing Next.js code, read the matching installed Next.js guide under `node_modules/next/dist/docs/`; this repository uses a newer Next.js version with breaking changes.
- Never commit secrets, credentials, real environment values, invitation tokens, activation URLs or session data. Never print them in reports.
- Never run destructive database actions against staging or production. Use isolated local/test databases only.
- Do not send live emails, alter hosted secrets/settings, deploy, migrate hosted databases, merge PRs or invite real users unless the product owner explicitly authorizes that specific action.
- Follow the vertical delivery path: Database → Backend/API → Frontend/UI → Integration/E2E → local acceptance.
- Run relevant focused tests and required lint, typecheck, build and CI checks. Report exact commit SHA and evidence.
- A merged PR or green CI is not equivalent to business acceptance. Do not mark an epic DONE without its required explicit acceptance record.
- Do not reimplement a feature just because an issue remains open; compare issue acceptance criteria with main, merged PRs and staging evidence first. Flag stale issue bookkeeping.

## First-run behavior

If no task is specified, perform discovery only. Read the handover and repo docs, re-query GitHub, inspect main/CI/open PRs/issues, then produce a prioritized status report. Do not modify code or deploy until the product owner approves a concrete next task.
