# Beveiligingsaudit — december 2026 (LMS-154, #164)

- **Epic**: #163 (beveiligingsaudit en AVG/privacy op orde)
- **Onderzochte versie**: v1.1.9, `main` op commit `2fe2805`
- **Soort audit**: eigen code-audit (geen externe pentest, besluit van Muhammet op 14 december 2026). Geen tests tegen staging of productie.
- **Uitgevoerd door**: Claude, in opdracht van Muhammet

## Samenvatting

De basis is sterk. Inloggen, sessies, uitnodigingen, rechten per rol en de afscherming tussen scholen zijn zorgvuldig gebouwd en worden in CI getest. De grootste bevinding was een **verouderde Next.js-versie met bekende kritieke lekken**; die is in deze PR bijgewerkt. Daarnaast ontbreken **beveiligingsheaders** (ticket #165). Er zijn geen lekken gevonden waarmee iemand gegevens van een **andere school** kan zien. Binnen een school kon een leerling wel de namen en e-mailadressen van alle leden opvragen (SA-09, opgelost in v1.2.2).

| Ernst | Aantal | Status |
| --- | --- | --- |
| Kritiek | 1 | Opgelost in deze PR |
| Hoog | 1 | Opgelost in deze PR |
| Middel | 3 | Alle drie opgelost (SA-03, SA-04, SA-09) |
| Laag | 4 | Zie hieronder, kleine vervolgacties |
| Info / goed | 12 | Geen actie |

## Bevindingen

| ID | Ernst | Bevinding | Actie |
| --- | --- | --- | --- |
| SA-01 | **Kritiek** | Next.js 16.3.6 heeft bekende lekken: uitvoeren van code op de server zonder inloggen (Image Optimization met SVG, en `use cache`), SSRF in Image Optimization, DoS via Server Actions. Kademe gebruikt `next/image` (met `unoptimized`) en staat geen SVG-uploads toe, wat het risico verkleint, maar het eindpunt `/_next/image` bestaat wel. | **Opgelost**: bijgewerkt naar Next.js 16.4.6 (ook `eslint-config-next`). |
| SA-02 | **Hoog** | Afhankelijkheden met bekende lekken in de app zelf: `zod` 4.6.5 (via de Anthropic-SDK, geheugen uitputten) en `source-map-js` 1.2.1 (via Next.js/PostCSS, DoS). | **Opgelost**: overrides in `pnpm-workspace.yaml` naar `zod` ^4.6.6 en `source-map-js` ^1.2.2. |
| SA-03 | Middel | Geen beveiligingsheaders: geen Content-Security-Policy, HSTS, X-Frame-Options/`frame-ancestors`, Referrer-Policy of Permissions-Policy. Hierdoor is Kademe te tonen in een frame van een andere site (clickjacking) en ontbreekt een extra vangnet tegen XSS. | **Opgelost** in v1.2.1 (#165): headers in `next.config.ts` via `src/lib/security-headers.ts`. De CSP staat `'unsafe-inline'` toe voor scripts omdat Next.js inline scripts gebruikt; een strengere CSP met nonce vraagt dat alle pagina's dynamisch renderen (later te overwegen). |
| SA-04 | Middel | Een wachtwoord wijzigen of herstellen bestaat nog niet. Wie zijn wachtwoord kwijt is, kan niet zelf herstellen; een gelekt wachtwoord kan niet worden vervangen. | **Opgelost** in v1.2.6 (#162): wachtwoord vergeten en herstellink door de school; na herstel worden alle sessies gewist. |
| SA-05 | Laag | Prisma-hulpprogramma's (`prisma` CLI, `@prisma/dev`) trekken pakketten met bekende lekken binnen (`hono`, `@hono/node-server`, `cross-spawn`, `lodash`, `effect`, `mysql2`, `deepmerge-ts`). Die draaien alleen bij migraties en lokale ontwikkeling, niet in de webapp. | Prisma bijwerken van 7.3.0 naar de nieuwste 7.x in een apart ticket (raakt migraties en de gegenereerde client, dus met volledige CI). |
| SA-06 | Laag | Lesbestanden (PDF, Word) worden `inline` vanaf hetzelfde domein getoond. Een kwaadaardige PDF met scripts kan in sommige PDF-lezers draaien. Alleen leraren kunnen lesbestanden uploaden. | **Opgelost** in v1.2.1 (#165) voor afbeeldingen, video's en profielfoto's (`sandbox`). PDF's blijven zonder sandbox, want browsers tonen een PDF niet in een sandbox. |
| SA-07 | Laag | Een sessie blijft 7 dagen geldig, ook na deactiveren van een lid. De toegang tot de school wordt wel meteen geweigerd (lidmaatschap wordt bij elk verzoek gecontroleerd), maar de sessie zelf blijft bestaan. | Bij wachtwoordherstel opgelost in v1.2.6 (alle sessies gewist). Bij deactiveren nog niet: dat zou de persoon ook in andere scholen afmelden; de toegang tot de school wordt wel meteen geweigerd. |
| SA-08 | Laag | Geen geautomatiseerde controle op afhankelijkheden in CI. Het kritieke Next.js-lek is pas nu opgemerkt. | `pnpm audit --prod --audit-level=critical` als CI-stap, of Dependabot-meldingen aanzetten op GitHub (instelling van de repo-eigenaar). **Opgelost in v1.2.8**: `.github/dependabot.yml` (wekelijks npm, maandelijks Actions). |
| SA-09 | **Middel** | Gevonden met de rolproef (#166): een **leerling** kon via `GET /api/organizations/employees` de naam en het e-mailadres van **alle leden van de school** opvragen (andere leerlingen, leraren, directeur), en via een klaslijst de e-mailadressen van klasgenoten. De leeromgeving gebruikt die gegevens niet. Bij minderjarigen is dat een onnodige verwerking (dataminimalisatie). | **Opgelost** in v1.2.2: een leerling ziet alleen zichzelf in de ledenlijst, krijgt 404 op het profiel van een ander, en ziet van klasgenoten alleen de naam. |
| SA-10 | Laag | Gevonden met de ZAP-scan: de header `X-Powered-By: Next.js` verraadt welk framework draait. | **Opgelost** in v1.2.10: `poweredByHeader: false` in `next.config.ts`, gecontroleerd in de e2e-test. |
| SA-11 | **Middel** | Gevonden met de pentestmatrix (16-12): een **schoolbeheerder** kon de naam en het profiel van de **directeur** en van een **andere schoolbeheerder** wijzigen, een andere schoolbeheerder deactiveren, heractiveren of verwijderen, en van beiden de persoonsgegevens exporteren. Volgens de regels beheert een schoolbeheerder alleen leerlingen en leraren. | **Opgelost** in v1.2.11: de server beperkt die acties voor een schoolbeheerder tot leerlingen, leraren en het eigen profiel; getest in `tests/employee-profile-postgres.test.ts` en `tests/e2e/pentest-matrix.spec.ts`. |

## Wat goed is (geen actie)

1. **Wachtwoorden** met scrypt (N=32768, r=8, p=1, 16 bytes zout), minimaal 12 tekens, vergelijken in constante tijd, en een dummy-hash zodat een onbekend e-mailadres even lang duurt als een fout wachtwoord.
2. **Sessies**: 32 willekeurige bytes, in de database alleen als hash; cookie `__Host-lms_session` in productie met `HttpOnly`, `Secure`, `SameSite=Lax`.
3. **Inlogpogingen beperkt**: 10 per account en 150 per IP-adres per 5 minuten, met HMAC-sleutels; in productie weigert de app te starten zonder geheim en vertrouwde IP-header.
4. **CSRF-bescherming**: elke wijzigende API-route controleert de `Origin` tegen `NEXT_PUBLIC_APP_URL` en het verwachte content-type; de proxy weigert schrijfverzoeken die wel een schoolcookie maar geen schoolheader meesturen.
5. **Afscherming tussen scholen**: de gekozen school (cookie of header) wordt bij elk verzoek opnieuw getoetst aan een actief lidmaatschap van een actieve school; queries filteren op `organizationId`. Getest in `test:tenant-context` en `test:authorization`.
6. **Uitnodigingen**: token van 32 bytes, alleen als SHA-256-hash bewaard, met vervaldatum en eenmalig gebruik; generieke antwoorden tegen het raden van e-mailadressen.
7. **Uploads**: vaste lijst bestandstypes (geen SVG of HTML), controle op de echte inhoud (magic bytes), groottegrenzen, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`.
8. **XSS**: geen `dangerouslySetInnerHTML`, `innerHTML` of `eval` in de code; React escapet alle tekst.
9. **SQL-injectie**: alleen Prisma en getagde `$queryRaw`-templates, geen `$queryRawUnsafe`.
10. **Quizzen**: de juiste antwoorden gaan nooit naar de browser van de leerling; bij een kruiswoordraadsel alleen de posities en lengtes.
11. **AI**: naar Anthropic gaan alleen lesinhoud en door de leraar gekozen opties, nooit gegevens van leerlingen.
12. **Geheimen**: geen echte sleutels of wachtwoorden in de repo of de git-geschiedenis gevonden (alleen testwaarden); `.env` staat in `.gitignore`.

## Werkwijze

- Alle 68 API-routes en de server action gecontroleerd op inloggen, `Origin`-controle en rechten (via de gedeelde handlers in `src/lib/*-server.ts`).
- Kernbestanden gelezen: `auth-core.ts`, `auth-server.ts`, `tenant-context.ts`, `login-rate-limit.ts`, `proxy.ts`, uitnodigingen, uploads, quizweergave voor leerlingen, AI-aanroepen.
- Zoeken naar gevaarlijke patronen (XSS, onveilige SQL, `eval`) en naar geheimen in de hele git-geschiedenis.
- `pnpm audit --prod` voor en na de update.

## ZAP-scan tegen staging (15 december 2026)

Passieve scan (`baseline`) met OWASP ZAP via `.github/workflows/security-scan.yml`, ingelogd op de staging-poort, tegen **v1.2.8** op staging. 38 adressen bekeken: **0 fouten, 60 controles geslaagd, 8 waarschuwingen**.

| Waarschuwing | Oordeel |
| --- | --- |
| `X-Powered-By`-header (5 adressen) | Echt, laag: SA-10, opgelost in v1.2.10. |
| CSP: `script-src 'unsafe-inline'` (10) | Bekend uit SA-03: Next.js gebruikt inline scripts. Een CSP met nonce is een later ticket. |
| Geen anti-CSRF-tokens in formulieren (4: aanmelden, eerste aanmelding, wachtwoord vergeten) | Vals alarm: formulieren posten via `fetch` met JSON; de server weigert verzoeken met een vreemde `Origin` of zonder JSON, en de sessiecookie is `SameSite`. |
| Cross-Origin-Embedder-Policy ontbreekt (7) | Laag, bewust zo gelaten: `require-corp` kan geüploade media blokkeren en voegt voor Kademe weinig toe. |
| Grote redirect (2: `/` naar `/login`) | Vals alarm: de inhoud van de redirect bevat alleen het doeladres. |
| Niet-cachebare inhoud, moderne webapp, aanmeldverzoek herkend | Informatief, geen actie. |

Geslaagd zijn onder meer: HSTS, X-Frame-Options, X-Content-Type-Options, Permissions-Policy, cookies met `HttpOnly`, `Secure` en `SameSite`, geen kwetsbare JavaScript-bibliotheken, geen lekkende foutmeldingen of broncode, geen persoonsgegevens in adressen.

### Volledige scan (16 december 2026)

Actieve scan (`full`, ook aanvalspogingen zoals SQL-injectie, XSS, padtraversal en commando-injectie) tegen **v1.2.10** op staging: **0 fouten, 137 controles geslaagd, 6 waarschuwingen**.

| Waarschuwing | Oordeel |
| --- | --- |
| Cross-Origin-Resource-Policy ontbreekt (10) | Echt, laag: andere sites konden onze antwoorden insluiten. **Opgelost** in v1.2.12 (`same-origin`). |
| CSP: `script-src 'unsafe-inline'` (10) | Bekend uit SA-03. |
| Geen anti-CSRF-tokens (3) | Vals alarm, zie hierboven; de pentestmatrix bevestigt dat verzoeken vanaf een vreemde site geweigerd worden. |
| Proxy Disclosure (38) | Informatief: ZAP ziet dat er een proxy (Railway en de staging-poort) voor de app staat. Geen gegevens van Kademe. |
| Bypassing 403 (3, op `/`) | Vals alarm: ZAP kreeg 200 op de startpagina met omleidingstrucs (zoals `X-Original-URL`), maar Next.js en Kademe gebruiken die headers niet; de 403-routes blijven 403. |
| Grote redirect (2) | Vals alarm, zie hierboven. |

## Pentest en rolproef per route (16 december 2026)

`tests/e2e/pentest-matrix.spec.ts` probeert ongeveer 100 API-verzoeken (alle 74 routes, ook wijzigen en verwijderen) als: niemand ingelogd, directeur van een andere school (met de eigen en met een vervalste schoolheader), leerling, leraar en schoolbeheerder zonder het recht, en de directeur via een vreemde site (CSRF). Elke 2xx waar de regels nee zeggen en elke serverfout telt als bevinding. Eerste ronde: **SA-11** (opgelost in v1.2.11); daarna 0 bevindingen. De test draait bij elke PR in CI.

Daarnaast handmatig nagekeken, zonder nieuwe lekken: uploads (grootte begrensd tijdens het lezen, type uit de inhoud), herstel- en uitnodigingslinks (256 bits, in het `#`-deel, adres uit de configuratie en niet uit de `Host`-header), quizpogingen (limiet ook bij gelijktijdige pogingen), zelf inschrijven (alleen gepubliceerde catalogus), AI-budget (reservering per school), meldingen en screenshots (alleen zichtbare meldingen), klasbadges en klassen (alleen leden van de eigen school), en invoer (alleen toegestane velden).

## Nog niet gedaan

- ZAP-scan als ingelogde gebruiker van Kademe (de huidige scans loggen alleen in op de staging-poort, dus ZAP ziet alleen de openbare pagina's; de ingelogde kant dekt de pentestmatrix).
- Rolproef per rol als e2e-tests: gedaan in #166 (`tests/e2e/role-matrix.spec.ts`), leverde SA-09 op.
- Een externe pentest: voorlopig niet gewenst (besluit 14 december 2026).
