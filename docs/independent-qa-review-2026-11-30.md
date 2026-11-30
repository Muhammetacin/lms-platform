# Onafhankelijke QA- en codeaudit — 30 november 2026

- **Repository** [Muhammetacin/lms-platform](https://github.com/Muhammetacin/lms-platform)
- **Getoetste `main`-commit** [`4468bebaccaca056131c74ae09f60ce7d25659f2`](https://github.com/Muhammetacin/lms-platform/commit/4468bebaccaca056131c74ae09f60ce7d25659f2) (PR #62)
- **Laatste gecontroleerde main-CI** [run 46332458794](https://github.com/Muhammetacin/lms-platform/actions/runs/46332458794), beide jobs geslaagd.
- **Status** Onafhankelijke repository-, code- en CI-review. Onafhankelijke runtime-acceptatie, penetratietest en productievrijgave staan open.

## Samenvatting en reikwijdte

De repository bevat 65 LMS-ticketbestanden (`LMS-001`–`LMS-025`, `LMS-052`, `LMS-058`, `LMS-060`, `LMS-084`–`LMS-121`) en 39 gemergede pull requests op het onderzochte moment. De meeste functionele epics zijn op `main` geïntegreerd en in [de MVP-backlog](mvp-backlog.md) als technisch afgerond/geaccepteerd geregistreerd, waaronder cursusbeheer, medewerkers/teams, learner portal, toewijzingen, quizzen, voortgang, rapportage, zelfinschrijving, taken en certificaten.

Gecontroleerd: GitHub-mergehistoriek, de `main`-workflow, recente PR-diffs (#32, #57, #61, #62), geselecteerde servercode en testbestanden, backlog en releaseplan. Op de genoemde SHA slaagde de CI voor PostgreSQL, lint, typecheck, build, browseracceptatie en productie-smoke-scenario's volgens GitHub Actions. Bestaande stagingacceptatie van V2 is gedocumenteerd in [v2-learning-epic.md](v2-learning-epic.md). **Deze audit heeft die tests niet opnieuw lokaal uitgevoerd**: er was voor de reviewer geen lokale checkout met testdatabase en geen zelfstandige browser-/staging- of Brevo-omgeving beschikbaar. Een groene workflow is bewijs voor de aanwezige scenario's, niet voor alle mogelijke gedragingen of een volledige securityaudit.

**Voorlopige conclusie:** voortbouwen en intern op staging testen is verantwoord; **nog geen publieke productierelease** zonder onderstaande security- en operationele acceptatie.

## QA-bevindingen (werkvoorraad)

| ID | Prioriteit | Bevinding | Onderbouwing / huidig bewijs | Vereiste vervolgactie | Acceptatiebewijs |
| --- | --- | --- | --- | --- | --- |
| QA-01 | **P1** functioneel/UX en tenantcontext | Gebruikers met meerdere actieve organisaties kunnen niet expliciet wisselen; standaard wordt het eerste actieve lidmaatschap geselecteerd. **Geen aangetoond tenant-isolatielek.** | Bestaand [issue #63](https://github.com/Muhammetacin/lms-platform/issues/63); tenant-isolatietests aanwezig. | Ontwerp expliciete organisatiekeuze, sessiecontext en bevoegdheden. Voeg negatieve cross-tenant-tests en browserflows voor organisatie A/B toe. | Gebruiker kan uitsluitend eigen actieve organisaties kiezen; contextwissel past routes/data aan; andere tenants blijven ontoegankelijk; CI + stagingreview groen. |
| QA-02 | **P2** betrouwbaarheid | Nieuwe eerste-aanmeldingsaanvraag geeft HTTP 202 en verstuurt via `after()`. Bij falen van achtergrondverwerking is geen duurzame verzendwachtrij; de aanvrager kan geen daadwerkelijke bezorging afleiden uit de bevestiging. **Geen bewezen storing.** | `src/app/api/auth/invitations/request/route.ts` (PR #62), `src/lib/employee-invitation-core.ts`. Generieke respons en rate limiting zijn positieve beveiligingsmaatregelen. | Bepaal vereiste betrouwbaarheid voor pilot; overweeg duurzame outbox/queue, gecontroleerde retries en operationele alerts. Houd de generieke respons tegen accountenumeratie. | Test provider-timeout, workeruitval, niet-bestaand adres, gelijktijdige aanvragen, limieten en herstel; geen geheimen of adressen in logs. |
| QA-03 | **P2** regressie/levenscyclus | Offline zetten zet de cursus terug naar `DRAFT` en maakt `publishedAt` leeg. Controleer de gevolgen voor eerdere inschrijvingen, voortgang, rapporten, taken, quizresultaten en reeds uitgegeven bewijzen tijdens offline/aanpassen/herpubliceren. **Geen bewezen gegevensverlies.** | `src/lib/course-publishing-core.ts`, `src/lib/course-publishing-prisma-store.ts`, PR #61; tests bestaan voor offline zetten en catalogustoegang. | Leg expliciete businessregels vast voor historiek en toegang; breid integratie-/E2E-tests uit voor volledige levenscyclus. | Gegevenshistoriek correct behouden of volgens besluit gemigreerd; offline cursus niet toegankelijk in catalogus; herpublicatie zonder onbedoelde nieuwe awards of dubbele inschrijvingen. |
| QA-04 | **P1 vóór productie** security/operations | Automatische CI gebruikt geïsoleerde DB, loopback-HTTPS en gemockte Brevo. Echte hosting-ingress, recovery, retentie, alerts en mailboxaflevering zijn daarmee niet bewezen. | [Releaseplan](mvp-release.md), [open productie-epic #35](https://github.com/Muhammetacin/lms-platform/issues/35), [echte e-mail #37](https://github.com/Muhammetacin/lms-platform/issues/37), [funderingreview #43](https://github.com/Muhammetacin/lms-platform/issues/43). | Voltooi onafhankelijke beveiligingsreview en staging-gates: TLS, trusted proxy/IP header, secrets, Brevo/DPA, mailontvangst en single-use activatie, restore, audits, monitoring en pilotbesluit. | Gedateerd reviewverslag met exacte release-SHA, staging-URL/omgeving (geen secrets), reproduceerbare resultaten en expliciete CEO-go/no-go. |

### Aanvullende openstaande afhankelijkheden

- [#42](https://github.com/Muhammetacin/lms-platform/issues/42): releasekandidaat/inloggateway; [#43](https://github.com/Muhammetacin/lms-platform/issues/43): onafhankelijke funderingsreview; [#44](https://github.com/Muhammetacin/lms-platform/issues/44): auditlog/retentie; [#45](https://github.com/Muhammetacin/lms-platform/issues/45): hosted back-up-/hersteltest; [#46](https://github.com/Muhammetacin/lms-platform/issues/46): monitoring en support.
- [#49](https://github.com/Muhammetacin/lms-platform/issues/49): Brevo-inrichting; [#50](https://github.com/Muhammetacin/lms-platform/issues/50): echte uitnodiging van inbox tot eenmalige activatie.
- [#47](https://github.com/Muhammetacin/lms-platform/issues/47) en [#48](https://github.com/Muhammetacin/lms-platform/issues/48): pilotorganisatie, prijsvoorstel en go/no-go.

## Functionele dekking en open risicogebieden

| Werkstroom | Bewijs in repository | QA-oordeel |
| --- | --- | --- |
| Prisma/database, authenticatie, rollen en tenant-isolatie | PostgreSQL-/unit-/browsercontroles in `.github/workflows/ci.yml` | **Automatisch getest**; onafhankelijke foundation/securityreview blijft open. |
| Medewerkers, teams, cursusbouwer | PRs #6–#22 en bestaande acceptatie | **Geïntegreerd/geaccepteerd**; geen nieuwe regressie vastgesteld in de onderzochte steekproef. |
| Learner portal, toewijzingen, quizzen, voortgang, rapportage | PRs #24–#28; PostgreSQL + Playwright suites | **Geïntegreerd en automatisch getest**. |
| Catalogus, teksttaken, badges en certificaten | PR #32, stagingacceptatie en `tests/e2e/v2-award-profile.spec.ts` | **V2 geaccepteerd**; herpublicatie-/historiekscenario extra toetsen (QA-03). |
| Frontendpolish/toegankelijkheid | PR #57, bijbehorende checks | **Technisch geïntegreerd**; handmatige toetsenbord-/screenreadercontrole blijft zinvol. |
| Offline zetten en zelf eerste login aanvragen | PRs #61–#62; main-CI run 46332458794 is geslaagd | **Nieuw, automatisch groen**, met aanvullende levenscyclus- en betrouwbaarheidsvragen QA-02/03. |
| Brevo-productieverzending | Serveradapter en mock mailbox-E2E | **Live provider/mailbox op staging nog niet bevestigd**. |
| Back-ups, ingress, alerts, support | Productie-simulaties in CI, releaseplan | **Operationele proof op hosted staging nog open**. |

## Voorgestelde onafhankelijke acceptatiematrix voor vervolgontwikkeling

Alle tests op een **geïsoleerde test-/stagingdatabase** uitvoeren. Nooit E2E-seeding, truncatie of destructieve reset op de ontwikkel- of productiedatabase.

1. **Identity/tenant:** OWNER, ADMIN, MEMBER; anoniem; verlopen sessie; meerdere actieve organisaties; cross-tenant ID's; organisatie wisselen; ongeldige rechten (401/403/404).
2. **Uitnodiging:** CSV-medewerker en handmatig toegevoegde medewerker; eerste login; provider-onbeschikbaar; rate limiting; single-use en 72-uursverval; bestaande credentials; echte mailbox op staging.
3. **Course lifecycle:** concept → publiceren → catalogus → inschrijven → quiz/taak → nakijken → voortgang/rapport → badge/certificaat → offline → opnieuw publiceren; herladen en opnieuw aanmelden tussen stappen.
4. **Rapportages/historiek:** score, taakbeoordeling, ingetrokken toegang, inactieve medewerker, rechten per organisatie, export/filter (indien aanwezig).
5. **UX/accessibility:** desktop/tablet/mobiel (o.a. 1440/768/375 px), toetsenbord, focus en dialogs, laden/fout/hersteltoestanden, geen horizontale overflow.
6. **Release/security:** productiebuild onder HTTPS, vertrouwde proxy, cookieflags, secrets, migraties, auditretentie, back-upherstel, monitoring en foutmeldingen zonder persoonsgegevens/tokens.

### Procedure voor een volgende QA-run

- **Freeze de SHA** van `main` of een releasecandidate en leg run-URL en omgevingsdetails vast.
- Draai `pnpm install --frozen-lockfile`, `pnpm db:validate`, `pnpm db:generate`, lint, typecheck, build en de bestaande testmatrix met **alleen** beschermde testdatabase-URLs.
- Draai Playwright-browsertests en productie-smoke met de CI-fixtures; bewaar rapporten en artifacts.
- Herhaal de acceptatiematrix op apart gehoste staging met testaccounts en testdata.
- Noteer elk defect met **stappen, expected vs actual, ernst, SHA, screenshot/log zonder secrets en een regressietest**. Fix via een aparte PR met groene exact-head CI.
- Pas na onafhankelijke COO/securityreview en expliciete CEO-acceptatie de release-status aan. **Merge betekent niet automatisch productie-vrijgave.**

## Auditgrenzen en governance

Dit document registreert observaties en rest-risico's; het herroept geen eerder formeel geaccepteerde epic. QA-01 t/m QA-04 zijn **geen bewezen productie-incidenten**. Een grondige onafhankelijke penetratietest, handmatige browseracceptatie, echte e-mailontvangst en hosted staging/backup-test zijn **niet** door deze audit uitgevoerd. Zie de bestaande issues voor uitvoering en ownership.

**Aanbevolen volgorde:** eerst SHA/CI controleren → QA-01 en QA-03 als gerichte regressie-/ontwerptaken → QA-02 op betrouwbaarheid beoordelen → QA-04/issue #35 en #37 volledig afsluiten vóór pilot of publieke release.

## Opvolging voor de interne demo

De interne demo gebruikt de afgeschermde [Railway-staging](https://staging-gateway-staging-39b6fd6e.up.railway.app/login) en de bestaande testaccounts van één organisatie. De actieve LMS-deployment gebruikt commit `4468beb`. De demo begeleidt geen echte deelnemers. Het besluit voor een klantpilot blijft onderdeel van [#48](https://github.com/Muhammetacin/lms-platform/issues/48).

| Bevinding | Opvolging |
| --- | --- |
| QA-01 | [#63](https://github.com/Muhammetacin/lms-platform/issues/63) volgt de organisatiekeuze op. Controleer bij het ontwerp dat een wissel de actieve organisatie en rol valideert. Test ook dat een formulier dat vóór de wissel is geopend geen gegevens in de andere organisatie kan aanmaken. De demo gebruikt één organisatie. |
| QA-02 | Het demoaccount is al geactiveerd. De app gebruikt een generiek antwoord voor aanvragen en begrenst aanvragen per adres en bron. De bestaande unitproeven toetsen een providertime-out en verwerking van een mislukte verzending. Voor echte onboarding staan bezorging en herstelaanpak open in [#50](https://github.com/Muhammetacin/lms-platform/issues/50). |
| QA-03 | De uitgebreide Playwright-proef vergelijkt inschrijving, lesafronding, pogingen, taakbeoordeling en hetzelfde certificaat vóór en na offline zetten, een wijziging van de beschrijving en herpublicatie. Ook onbeschikbaarheid van de leerroute en rapportage tijdens offline staan wordt gecontroleerd. Een wijziging aan lessen, vragen of slaaggrenzen heeft eigen gevolgen voor historiek en valt buiten dit scenario. |
| QA-04 | De applicatie, gateway en PostgreSQL staan op Railway online. Geverifieerde stagingrollen, de auditproef en herstel met een echte Railway-back-up blijven deel van [#35](https://github.com/Muhammetacin/lms-platform/issues/35). Voor de Railway Pro-proefmelding is de beslissing vastgelegd in [#46](https://github.com/Muhammetacin/lms-platform/issues/46). |

De lokale PostgreSQL-proef bracht een afwijking in het audittijdstip aan het licht. De schrijfroute geeft voortaan expliciet een tijdstip in UTC mee aan PostgreSQL. De integratietest schrijft in `Europe/Brussels` en leest het opgeslagen tijdstip in beide sessietijdzones terug. Het PostgreSQL-schema en bestaande auditregels blijven buiten deze wijziging.

De gerichte lokale Playwright-run slaagde met 13 scenario's voor cursusgeschiedenis, catalogus, medewerkersbeheer en releasecontroles. De PostgreSQL-auditsuite slaagde apart met drie controles. Beide runs gebruikten databases op loopback met uitsluitend testgegevens.

### Demoscenario

1. Open als beheerder **Medewerkers**. Toon handmatige toevoeging en CSV-import met fictieve gegevens.
2. Open als medewerker **Catalogus**, voltooi een les en toon een resultaat of bestaand certificaat onder **Prestaties**. Toon de voortgang vervolgens als beheerder in **Rapportage**.
3. Zet als beheerder een aparte democursus offline. Toon dat de medewerker die niet meer kan openen. Gebruik voor definitief verwijderen alleen een cursus die voor deze proef is aangemaakt.
4. Toon desgewenst **Eerste keer aanmelden?** als onderdeel van het aanmeldscherm. Voor een live e-mailproef moet [#50](https://github.com/Muhammetacin/lms-platform/issues/50) worden afgerond.
