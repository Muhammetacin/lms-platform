# Monitoring en support (#46)

## Verantwoordelijke en kanaal
- Operationele eigenaar: Muhammet Cin (platformbeheerder). Meldingskanaal: e-mail.
- Supportcontact in de app: zet `SUPPORT_EMAIL` op de LMS-dienst. Leraren, schoolbeheerders en de directeur zien dan onderaan de beheerzijbalk "Hulp nodig? Mail support" (NL/TR), met de versie in het onderwerp. Zonder geldige waarde verschijnt er geen link.
- Een individuele cursusvraag (bijvoorbeeld een ontbrekende toewijzing) is een supportmelding. Escaleer naar een technisch incident bij herhaling voor meerdere gebruikers of een bevestigde fout in de applicatie.

## Gezondheidscontrole
`GET /api/health` vraagt geen sessie en wordt nooit gecachet.

| Situatie | HTTP | Body |
| --- | --- | --- |
| App en PostgreSQL antwoorden | 200 | `{"status":"ok","database":"ok","version":"v…","checkedAt":"…"}` |
| PostgreSQL faalt of antwoordt niet binnen 3 s | 503 | `status` en `database` = `"unavailable"` |

De body bevat nooit hostnamen, foutmeldingen of configuratie. Bij een 503 schrijft de app de vaste logregel `lms_health_unavailable`, zodat een logwaarschuwing daarop kan filteren.

## Inrichten op de hosting (vraagt akkoord van de eigenaar)
1. Railway: zet de healthcheck van de LMS-dienst op `/api/health` in plaats van `/login`, zodat een deploy zonder werkende database niet live gaat.
2. Externe uptime-monitor (bijvoorbeeld een gratis HTTP-monitor) op `/api/health` met e-mail naar de eigenaar. Achter de staginggateway is Basic-authenticatie nodig; in productie is het pad publiek.
3. Plan dagelijks `pnpm db:audit-cleanup` (bewaartermijn auditlog, zie ADR-058).
4. Test de route één keer met een synthetische storing (bijvoorbeeld een monitor op een ongeldig pad) en noteer tijdstip van verzending en ontvangst in #46.
