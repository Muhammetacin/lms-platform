# LMS Platform

A multi-tenant learning platform (v1.0.4) with an Admin Portal and a Learner Portal, fully available in Dutch and Turkish.

## Features

- **Platform and organizations:** one global platform administrator, organization selection, renaming, archiving and temporarily deactivating organizations, with tenant isolation and audit logging.
- **Roles:** organization owner, organization administrator, coach/teacher and member/learner, with server-side authorization.
- **People:** employee management, invitations with single-use activation, CSV import, teams and team membership.
- **Course authoring:** courses with ordered modules and lessons, lesson media (images, video, documents), preview, publishing and taking courses offline.
- **Learning:** course catalog with self-enrolment, assignments to members and teams, progress tracking, quizzes, tests and exams (pass mark, optional attempt limit), crosswords and practical tasks with review.
- **Reporting:** course and learner progress reports for authorized administrators.
- **Achievements:** badges and certificates, shareable learner profiles and a leaderboard within the organization.
- **AI course assistant:** teachers generate a draft course outline (from a topic or PDF), a quiz, test, exam or crossword (single or multiple answers, true/false, open questions checked by the teacher), or a task with assessment criteria from text or PDF lessons (NL/TR) and review it before saving. Per-school on/off switch, monthly budget and daily limit per teacher, and a log of every AI draft with tokens and cost. Requires `ANTHROPIC_API_KEY` on the server; default model `claude-sonnet-5-5`.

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

A demo school for presentations (Weekendschool Yıldız: directeur, schoolbeheerder, leraren, klassen, leerlingen, cursussen with every quiz type, voortgang, XP, trofeeën and badges) is built with `pnpm demo:seed`; see [demo school](./docs/demo-school.md).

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

## Project structure

```text
src/app/                 App Router pages, API routes, and global styles
src/components/          Accessible Admin, Course Builder, and Preview UI
src/lib/                 Authentication, authorization, tenant, and Course domain logic
tests/e2e/               Real-browser Course Epic acceptance
docs/                    Product direction, setup, acceptance, and architecture
tickets/                 Scoped development tickets and acceptance criteria
.github/workflows/       Existing regression CI and browser E2E CI
```

## Project guidance

Read [AGENT_RULES.md](./AGENT_RULES.md) before making changes. The product direction and Course Epic completion gate are in [docs/00-product-vision.md](./docs/00-product-vision.md). The [central MVP backlog](./docs/mvp-backlog.md) records the remaining epic order, dependencies, acceptance criteria, and parallel commercial planning. Windows E2E setup and the CEO’s acceptance checklist are in [docs/course-epic-local-acceptance.md](./docs/course-epic-local-acceptance.md), with browser scenarios under `tests/e2e/`. The Course Epic remains **ACCEPTANCE PENDING** until the CEO explicitly signs off on the final reviewed commit.

### Organisaties beheren

Via **Organisaties** kiest een gebruiker een actief eigen lidmaatschap. De gekozen
organisatie geldt voor de browsersessie. Beheerders en eigenaars kunnen hun eigen
organisatie hernoemen. Bij een organisatiewissel moet een oud tabblad worden
herladen voordat het opnieuw wijzigingen kan opslaan.

De platformbeheerrol staat los van lidmaatschappen. Alleen een databasebeheerder
kan die rol via het veld `User.platformAdmin` aan een expliciet aangewezen,
bestaande account toekennen of intrekken. Toekenning verloopt per omgeving en
wordt buiten het LMS geregistreerd. De rol geeft toegang tot de organisatiecatalogus
en beheeracties. Voor toegang tot cursussen en medewerkers blijft een actief
lidmaatschap nodig. Wie een organisatie aanmaakt, wordt daar eigenaar.

Verwijderen archiveert de organisatie en blokkeert toegang voor leden. Een
platformbeheerder kan de organisatie herstellen met behoud van cursus-,
leer- en auditgegevens. Aanmaken, hernoemen, verwijderen en herstellen
worden vastgelegd in het auditlog.

Er kan per database hoogstens één platformbeheerder zijn. Stel voor een
bestaand, geactiveerd LMS-account `LMS_PLATFORM_ADMIN_EMAIL` in en voer na
de migraties `pnpm db:configure-platform-admin` uit. Het commando kan opnieuw
worden uitgevoerd voor hetzelfde account. Een wissel vereist dat een
databasebeheerder de vorige toekenning eerst intrekt.

Via een medewerkersprofiel wijst een organisatie-eigenaar extra
organisatiebeheerders aan. Eigenaars en organisatiebeheerders kunnen een
geactiveerd lid coach of leraar maken. Coaches beheren cursussen, teams en
gewone medewerkers binnen hun organisatie. Organisatie-instellingen,
roltoekenning en organisatiebrede rapportage zijn voor bevoegde beheerders.
