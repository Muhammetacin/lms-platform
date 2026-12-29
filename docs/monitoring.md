# Monitoring en support (#46)

## Verantwoordelijke en kanaal
- Operationele eigenaar: Muhammet Cin (platformbeheerder). Meldingskanaal: e-mail.
- Supportcontact in de app: zet `SUPPORT_EMAIL` op de LMS-dienst. Leraren, schoolbeheerders en de directeur zien dan onderaan de beheerzijbalk "Hulp nodig? Mail support" (NL/TR), met de versie in het onderwerp. Zonder geldige waarde verschijnt er geen link. Elke nieuwe melding stuurt ook een mail naar dit adres (via Brevo).
- Een individuele cursusvraag (bijvoorbeeld een ontbrekende toewijzing) is een supportmelding. Escaleer naar een technisch incident bij herhaling voor meerdere gebruikers of een bevestigde fout in de applicatie.

## Gezondheidscontrole
`GET /api/health` vraagt geen sessie en wordt nooit gecachet.

| Situatie | HTTP | Body |
| --- | --- | --- |
| App en PostgreSQL antwoorden | 200 | `{"status":"ok","database":"ok","version":"v…","checkedAt":"…"}` |
| PostgreSQL faalt of antwoordt niet binnen 3 s | 503 | `status` en `database` = `"unavailable"` |

De body bevat nooit hostnamen, foutmeldingen of configuratie. Bij een 503 schrijft de app de vaste logregel `lms_health_unavailable`, zodat een logwaarschuwing daarop kan filteren.

## Een fout opzoeken in het logboek (v2.0.45)
Elke fout op de server geeft één logregel (Railway › LMS › Logs), via `logFailure` in `src/lib/log-failure.ts`:

- een vaste zin, bijvoorbeeld `Task request could not be completed.` of `Page could not be loaded.`;
- `kind` en `code`: het soort fout, bijvoorbeeld `P2002` (dubbele waarde) of `P2024` (geen vrije databaseverbinding);
- `place`: waar in de code het misging;
- soms `operation`, `page`, `model`, `status` of `database` (de code van PostgreSQL, bijvoorbeeld `57014` als een vraag te lang duurde).

De foutmelding zelf staat er nooit bij, want die kan namen, adressen of antwoorden bevatten. Zoek op het tijdstip dat de school doorgeeft. Nieuwe code gebruikt `logFailure`, niet `console.error`.

Een databasevraag stopt na 20 seconden en wachten op een vrije verbinding na 10 seconden (`databaseTimeouts` in `src/lib/database-url.ts`). Werk dat langer mag duren, zoals een school wissen, verhoogt dat met `SET LOCAL statement_timeout`.

## Inrichten op de hosting (vraagt akkoord van de eigenaar)
1. Railway: zet de healthcheck van de LMS-dienst op `/api/health` in plaats van `/login`, zodat een deploy zonder werkende database niet live gaat.
2. Externe uptime-monitor (bijvoorbeeld een gratis HTTP-monitor) op `/api/health` met e-mail naar de eigenaar. Achter de staginggateway is Basic-authenticatie nodig; in productie is het pad publiek.
3. Plan dagelijks `pnpm db:audit-cleanup` (bewaartermijn auditlog, zie ADR-058), `pnpm db:feedback-cleanup` (screenshots van meldingen, zie hieronder) en `pnpm db:retention-cleanup` (bewaartermijnen #170: inactieve leden na 12 maanden, meldingen na 2 jaar, AI-logboek na 1 jaar, verlopen sessies, uitnodigingen en herstellinks).
4. Test de route één keer met een synthetische storing (bijvoorbeeld een monitor op een ongeldig pad) en noteer tijdstip van verzending en ontvangst in #46.

## Opruimtaak screenshots van meldingen (staat uit)
`pnpm db:feedback-cleanup` wist screenshots van meldingen die meer dan 6 maanden afgesloten zijn; de tekst van de melding blijft. Met `--dry-run` telt hij alleen. Besluit 12 december 2026: **voorlopig niet inplannen** (nog niet in productie). Zonder deze taak wordt er niets automatisch gewist.

Later aanzetten op Railway (één keer, door de eigenaar):
1. Open het project, kies **+ New → GitHub Repo** en kies dezelfde repo als de LMS-dienst (of dupliceer de LMS-dienst). Noem de dienst bijvoorbeeld `feedback-cleanup`.
2. **Variables**: geef de dienst dezelfde `DATABASE_URL` als de LMS-dienst (bijvoorbeeld als verwijzing `${{Postgres.DATABASE_URL}}`).
3. **Settings → Deploy → Custom Start Command**: `pnpm db:feedback-cleanup`. Haal een eventuele healthcheck en publieke domeinnaam weg; deze dienst draait alleen even en stopt dan.
4. **Settings → Cron Schedule**: `0 3 * * *` (elke dag om 03:00 UTC, 04:00 of 05:00 in België). Railway rekent altijd in UTC.
5. Controleer na de eerste run in **Deployments → Logs** de regel `Removed N screenshot(s) …`. Een fout geeft alleen `Feedback cleanup failed …` zonder details.

Eerst proberen zonder iets te wissen: zet het startcommando tijdelijk op `pnpm db:feedback-cleanup --dry-run`, of voer dat lokaal uit met de productie-`DATABASE_URL`. Uitzetten: maak het veld Cron Schedule leeg of verwijder de dienst. Voor `pnpm db:audit-cleanup` en `pnpm db:retention-cleanup` werkt het precies hetzelfde in een eigen dienst. Probeer `db:retention-cleanup` eerst met `--dry-run`: de eerste echte run verwijdert leden die al meer dan 12 maanden inactief zijn.
