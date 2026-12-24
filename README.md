# Kademe

Kademe is a multi-tenant learning platform for schools (v2, see [CHANGELOG.md](./CHANGELOG.md)), with a school administration area and a learner area, fully available in Dutch and Turkish. The current business rules, roles and permissions are described in [docs/REGELS.md](./docs/REGELS.md) (in Dutch). In the code a school is an `Organization`, a class is a `Team` and a learner is a `MEMBER`.

## Features

- **Platform and schools:** one global platform administrator with full access to every school, a start page with what needs attention, creating, deactivating, archiving and restoring schools, two-factor sign-in, tenant isolation and audit logging.
- **Roles:** director (`OWNER`), school administrator (`ADMIN`), teacher (`COACH`) and learner (`MEMBER`), with server-side authorization.
- **People and classes:** learner management with search and paging, invitations with single-use activation (one by one or for a whole class), CSV import with a class column, password reset, and classes that can be archived.
- **Course authoring:** courses with ordered modules and lessons, lesson media (images, documents and video links; video upload is switched off during the pilot), preview, publishing and taking courses offline.
- **Learning:** course catalog with self-enrolment, assignments to learners and classes, progress tracking, quizzes, tests and exams (pass mark, optional attempt limit), crosswords and practical tasks. Teachers review submitted work on one page.
- **Classbook:** attendance per lesson, lesson notes and homework, with a weekly overview for the learner (and a parent through the learner's account). Switched on per school.
- **Rewards:** XP and 99 levels, trophies, course badges and certificates, class badges awarded by the teacher, and a leaderboard within the learner's own class. Classmates see someone's rewards only when that learner turns this on.
- **Reporting:** monthly and school-year figures, progress per course and CSV download for the director and school administrators.
- **AI assistant:** one workplace where teachers generate a draft quiz, test, exam, crossword, task or course outline from lessons or a PDF (NL/TR) and review it in the regular editor before saving. The platform administrator switches it on per school and sets the model, monthly budget and daily limit; the school only sees its usage as a percentage. No learner data is sent to the AI. Requires `ANTHROPIC_API_KEY` on the server; default model `claude-sonnet-5-5`.
- **Reports to Kademe:** school staff report a bug, idea or question in the app and follow the answer; the platform administrator handles them in one queue.
- **Privacy:** privacy statement that every user confirms, download of one person's data or of the whole school (zip), retention periods and the GDPR file in [docs/avg/](./docs/avg/).

## Requirements

- Node.js 22 or later
- pnpm 11.25.0 (Corepack can activate the version pinned in `package.json`)
- PostgreSQL for local development

## Setup

Copy `.env.example` to `.env.local`, set `DATABASE_URL` for a dedicated development database named `lms_platform`, and add local `DEV_BOOTSTRAP_*` values. Then apply migrations and provision an Owner:

```powershell
corepack enable
corepack prepare pnpm@11.25.0 --activate
pnpm install --frozen-lockfile
Copy-Item .env.example .env.local
# Edit .env.local before continuing.
pnpm db:migrate:deploy
pnpm dev:bootstrap
pnpm db:health
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with the bootstrap email and password. Keep real credentials in ignored environment files; never commit them. See [database setup](./docs/database.md), [the browser smoke flow](./docs/local-admin-smoke-test.md), [Course Epic local acceptance](./docs/course-epic-local-acceptance.md), and the [central MVP backlog](./docs/mvp-backlog.md).

Transactional invitation email setup and safe local testing are documented in [Email Delivery Setup](./docs/email-delivery.md). Brevo credentials and a verified sender address are required for live sends; automated tests use a mock provider.

Three demo schools for presentations (Weekendschool Yıldız in Dutch and Turkish, Çınar Okulu in Turkish, School De Zonnewijzer in Dutch; each with a director, school administrator, teachers, classes, learners, courses with every quiz type, progress, XP, trophies, badges and a classbook) are built with `pnpm demo:seed`; see [demo school](./docs/demo-school.md).

The AI course assistant needs a server-side `ANTHROPIC_API_KEY` from the Anthropic Console (optional `AI_MODEL`, default `claude-sonnet-5-5`). Without a key the AI features stay off; automated tests use a fake generator and never call the API.

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the local development server |
| `pnpm lint` | Run ESLint |
| `pnpm typecheck` | Check TypeScript without emitting files |
| `pnpm build` | Create a production build |
| `pnpm start` | Serve the production build locally |
| `pnpm db:generate` | Generate the Prisma client |
| `pnpm db:migrate:dev --name <name>` | Create and apply a local development migration |
| `pnpm db:health` | Check local database connectivity without printing credentials |
| `pnpm test:db-config` | Test database configuration validation |
| `pnpm test:e2e` | Run real Chromium acceptance against a dedicated local `lms_platform_e2e` database |
| `pnpm test:e2e:headed` | Run the same browser acceptance with a visible browser |
| `pnpm test:visual` | Compare the key pages with their baseline screenshots, see [screenshot tests](./docs/schermafbeeldingstests.md) |
| `pnpm website:dev` / `pnpm website:build` | Run or build the separate marketing website in `website/`, see [website](./docs/website.md) |
| `pnpm test:website` | Test every button, link and text of the built website |
| `pnpm tokens:generate` | Generate the design token stylesheet from `src/lib/design-tokens.ts` |
| `pnpm demo:seed` | Build the demo school named in `DEMO_SEED_CONFIRM` (never in production) |
| `pnpm db:create-platform-admin` | Create the first platform administrator in an empty database, see [production](./docs/productie.md) |
| `pnpm db:configure-platform-admin` | Grant the platform administrator role to an existing account |
| `pnpm db:reset-two-factor` | Switch off two-factor sign-in when phone and recovery codes are lost |
| `pnpm db:retention-cleanup`, `db:feedback-cleanup`, `db:audit-cleanup` | Delete data past its retention period (`--dry-run` only counts). Not scheduled yet |

## Project structure

```text
src/app/                 App Router pages, API routes, and global styles
src/components/          Shared Kademe components and page views
src/lib/                 Authentication, authorization, tenant, and domain logic
tests/e2e/               Real-browser acceptance, role and security checks
tests/visual/            Screenshot and mobile layout checks
docs/                    Business rules, setup, design system, GDPR file, and architecture
tickets/                 Scoped development tickets and acceptance criteria
.github/workflows/       Existing regression CI and browser E2E CI
```

## Project guidance

Read [AGENT_RULES.md](./AGENT_RULES.md) before making changes. Every change to a rule or permission also updates [docs/REGELS.md](./docs/REGELS.md); ideas for later are in [docs/IDEEEN.md](./docs/IDEEEN.md). The product direction is in [docs/00-product-vision.md](./docs/00-product-vision.md), the visual design in [docs/designsysteem.md](./docs/designsysteem.md). The [central MVP backlog](./docs/mvp-backlog.md) is the record of the first version; open work is tracked in GitHub issues. Windows E2E setup and the CEO’s acceptance checklist are in [docs/course-epic-local-acceptance.md](./docs/course-epic-local-acceptance.md), with browser scenarios under `tests/e2e/`. The Course Epic was formally accepted on 29 November 2026.

### Scholen beheren

Alleen de platformbeheerder ziet de pagina **Scholen** (`/organizations`). Daar
maakt hij scholen aan, zet hij ze op inactief of actief, archiveert en herstelt hij
ze, en zet hij het klasboek per school aan. In elke school die niet gearchiveerd is
heeft hij de rechten van een directeur, zonder lidmaatschap. Alleen hij benoemt een
directeur. Archiveren blokkeert de toegang voor iedereen; herstellen behoudt alle
cursus-, leer- en auditgegevens.

De schoolnaam wijzigt de directeur (of de platformbeheerder) op het dashboard bij
**Schoolgegevens**. Daar downloadt hij ook alle gegevens van de school.

Er kan per database hoogstens één platformbeheerder zijn. Stel voor een
bestaand, geactiveerd account `LMS_PLATFORM_ADMIN_EMAIL` in en voer na
de migraties `pnpm db:configure-platform-admin` uit. Het commando kan opnieuw
worden uitgevoerd voor hetzelfde account. Een wissel vereist dat een
databasebeheerder de vorige toekenning eerst intrekt. Zet de tweestapslogin aan
(`/platform/security`) vóór de eerste echte leerling in Kademe staat.

De volledige rechtentabel per rol staat in [docs/REGELS.md](./docs/REGELS.md), hoofdstuk 1.
