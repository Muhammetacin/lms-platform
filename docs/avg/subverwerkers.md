# Subverwerkers

> **Concept**, stand december 2026. Controleer bij elke wijziging en meld nieuwe subverwerkers 30 dagen vooraf aan de scholen.

| Subverwerker | Wat | Welke gegevens | Waar | Waarborg | Status |
| --- | --- | --- | --- | --- | --- |
| **Railway** (Railway Corporation, VS) | Hosting van de app en de PostgreSQL-database, inclusief uploads (in de database) | Alle gegevens van het platform | Regio te kiezen; **EU West (Amsterdam)** aanbevolen | [Railway DPA](https://railway.com/legal/dpa); Amerikaans bedrijf, dus ook EU-US Data Privacy Framework / standaardcontractbepalingen | **Actie**: regio controleren en op EU West zetten, DPA aanvaarden |
| **Brevo** (Sendinblue SAS, Frankrijk) of **Gmail** (Google) | E-mail: uitnodigingen, wachtwoordherstel | Naam en e-mailadres van de ontvanger, inhoud van de mail | Brevo: EU. Gmail: wereldwijd | Brevo: DPA in de voorwaarden. Gmail: een persoonlijk Gmail-account is niet geschikt voor productie | **Actie**: voor productie Brevo (of Google Workspace met DPA) kiezen |
| **Anthropic** (Anthropic PBC, VS) | AI-cursusassistent: quiz, taak en cursusopzet genereren | **Alleen lesinhoud** en keuzes van de leraar; nooit gegevens van leerlingen (zie `src/lib/ai-generation-core.ts`) | VS | [Anthropic DPA](https://www.anthropic.com/legal/data-processing-addendum) met standaardcontractbepalingen; API-gegevens worden niet gebruikt om modellen te trainen (commerciële voorwaarden) | **Actie**: DPA aanvaarden; leraren vragen geen namen van leerlingen in lesinhoud te zetten |

## Geen subverwerkers

- Geen analytics, trackers of advertentienetwerken.
- Lettertypes worden door Kademe zelf geserveerd (geen Google Fonts vanuit de browser).
