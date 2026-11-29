# V2 — Zelfgestuurd leren en certificering

Status **QA — stagingacceptatie en akkoord open**

Medewerkers kiezen binnen hun organisatie een cursus, volgen lessen, maken toetsen en dienen taken in. Wie alle verplichte onderdelen behaalt, krijgt een bewijs dat terug te vinden is op het eigen profiel.

| Ticket | Resultaat | Afhankelijkheid |
| --- | --- | --- |
| [LMS-117](../tickets/LMS-117.md) | Catalogus en zelfinschrijving met leervoortgang en rapportage | Huidig LMS |
| [LMS-118](../tickets/LMS-118.md) | Instelbare slaaggrenzen voor toetsen | LMS-117 |
| [LMS-119](../tickets/LMS-119.md) | Praktische taken indienen, beoordelen en opnieuw indienen | LMS-117 |
| [LMS-120](../tickets/LMS-120.md) | Automatisch een badge of certificaat registreren na behalen | LMS-118 en LMS-119 |
| [LMS-121](../tickets/LMS-121.md) | Prestaties op het eigen profiel, delen met collega's en acceptatie van V2 | LMS-120 |

## Acceptatie

[PR #32](https://github.com/Muhammetacin/lms-platform/pull/32) bevat de acceptatiecommit, de CI-run en de bevindingen op staging. De geautomatiseerde V2-ketentest staat in `tests/e2e/v2-award-profile.spec.ts`.

- De beheerder publiceert een cursus en stelt die beschikbaar in de catalogus. Een medewerker uit dezelfde organisatie schrijft zichzelf in, ziet de cursus onder **Mijn cursussen** en opent de cursus.
- De medewerker voltooit lessen, behaalt de verplichte toets en dient een taak in. Het rapport toont de voortgang en het resultaat. De cursus is pas behaald zodra de benodigde beoordeling en score zijn geregistreerd.
- Een behaalde cursus krijgt één bewijs dat terugkomt op het profiel. Historiek, toegang tussen organisaties en zichtbaarheid voor collega's worden getest.
- Registreer de geteste commit, CI-run, resultaten in staging en het expliciete akkoord van de CEO voordat de epic op **DONE** gaat.

De echte Brevo-uitnodiging staat gepland voor een release na V2.
