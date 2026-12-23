# Product Vision

## Purpose

Build a dependable learning management SaaS that helps organizations deliver and manage learning through a clear, welcoming experience for learners and the people who support them.

## Current state

Version 2.0.0 (23 December 2026) is the version for the first pilot school. The product is called Kademe and is aimed at (weekend) schools: learners follow courses, earn XP, badges and certificates, and teachers keep a classbook. What it does today is described in [REGELS.md](REGELS.md); ideas that are not decided yet are in [IDEEEN.md](IDEEEN.md).

## Product direction

The platform is intended to grow into a multi-tenant service. Its architecture should keep organizational boundaries explicit, support reliable operations, and make future product capabilities easy to evolve. LMS-007 establishes authentication and user identity. LMS-008 establishes organization-scoped authorization. LMS-009 establishes trusted tenant context. LMS-010 establishes application-layer tenant isolation for LMS-012 employee management, verified against PostgreSQL in CI; future tenant-owned resources still require their own scoped implementation and database-backed tests.

## Principles

1. **Learner-centered:** make learning understandable and approachable.
2. **Organization-aware:** support distinct organizations with clear data boundaries as the product evolves.
3. **Secure by design:** protect data and secrets through deliberate defaults and reviewable changes.
4. **Incremental delivery:** implement product capabilities through scoped tickets with verifiable acceptance criteria.
5. **Operational quality:** maintain type safety, automated checks, and clear project documentation.

## Course Epic delivery gate

The Course Epic is delivered vertically through LMS-084 Admin Portal Foundation, LMS-085 Course Management UI, LMS-086 Course Builder UI, and LMS-087 Course Epic E2E & Local Acceptance. The required path is:

```text
Database → Backend/API → Frontend/UI → Integration/E2E → Local acceptance → Epic DONE
```

LMS-087 supplies real-browser acceptance through the running Next.js application and production APIs, plus a separate Windows local acceptance checklist for the CEO. CI and code completion are necessary but do not record business acceptance. Muhammet formally accepted the epic on 29 November 2026 (see the [backlog](mvp-backlog.md)). See [LMS-087](../tickets/LMS-087.md) and the [local Course Epic acceptance guide](course-epic-local-acceptance.md).

## Post-MVP frontend review

The company-wide frontend review was done in two steps: epic #34 after the MVP, and the full redesign of every page in epic #205 (v1.4.0 to v2.0.0), with WCAG 2.2 AA contrast checks and mobile and tablet checks on every page. See the [design system](designsysteem.md).

## Initial technical direction

The web application uses Next.js App Router and TypeScript, with pnpm for package management and ESLint for static analysis. GitHub Actions validates changes. PostgreSQL and Prisma provide persistence; LMS-010 establishes application-layer isolation for employee management, while future tenant-owned resources remain separately scoped.

## Out of scope for LMS-001

Authentication, database setup, users, organizations, courses, quizzes, dashboards, LMS APIs, and tenant logic were explicitly deferred from LMS-001. Authentication is now scoped to [LMS-007](../tickets/LMS-007.md), with authorization in [LMS-008](../tickets/LMS-008.md). See [LMS-001](../tickets/LMS-001.md) for that ticket's full scope and acceptance criteria.
