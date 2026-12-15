# AVG-dossier Kademe (LMS-158, #168)

> **Concept**, opgesteld door Claude op verzoek van Muhammet (december 2026). Dit is geen juridisch advies. Laat de teksten nakijken door een jurist of door het onderwijsnet van de school voordat Kademe aan meerdere scholen wordt verkocht.

Kademe is een leerplatform voor scholen in **België**. Toezichthouder: de **Gegevensbeschermingsautoriteit (GBA)**.

## Rolverdeling

| Partij | Rol volgens de AVG | Wat dat betekent |
| --- | --- | --- |
| De **school** (vzw of inrichtende macht) | **Verwerkingsverantwoordelijke** | Beslist waarom en welke gegevens van leerlingen en leraren worden verwerkt. Informeert ouders en leerlingen, en beantwoordt hun vragen (inzage, verwijderen). |
| **Kademe** (Muhammet als uitbater) | **Verwerker** | Verwerkt de gegevens alleen in opdracht van de school, om het platform te laten werken. Gebruikt ze nooit voor eigen doelen, reclame of verkoop. |
| Railway, e-maildienst, Anthropic | **Subverwerkers** | Diensten waar Kademe op draait. Zie [subverwerkers.md](subverwerkers.md). |

Voor de eigen gegevens van de school (naam en e-mail van de directeur voor facturatie en contact) is Kademe zelf verwerkingsverantwoordelijke.

## Documenten

| Document | Doel |
| --- | --- |
| [verwerkersovereenkomst.md](verwerkersovereenkomst.md) | Model dat elke school met Kademe tekent (art. 28 AVG). |
| [register-van-verwerkingen.md](register-van-verwerkingen.md) | Register van de verwerkingen als verwerker (art. 30.2 AVG). |
| [subverwerkers.md](subverwerkers.md) | Lijst van subverwerkers, land van opslag en waarborgen. |
| [datalekprocedure.md](datalekprocedure.md) | Wat te doen bij een datalek (art. 33-34 AVG). |
| [dpia-afweging.md](dpia-afweging.md) | Afweging of een gegevensbeschermingseffectbeoordeling nodig is. |
| [minderjarigen.md](minderjarigen.md) | Afspraken over gegevens van leerlingen die minderjarig zijn. |
| [algemene-voorwaarden.md](algemene-voorwaarden.md) | Gebruiksvoorwaarden voor scholen. |

De privacy- en cookieverklaring voor leerlingen, ouders en leraren staat in de app zelf op `/privacy` (#167, `src/components/privacy-view.ts`). Houd die gelijk met dit dossier.

## Open punten

- Ondernemingsnummer, adres en contactgegevens van Kademe invullen (overal `[...]`).
- Railway: project naar de regio **EU West** zetten en de DPA van Railway aanvaarden.
- E-mail: kiezen tussen Gmail en Brevo voor productie; Brevo is een Frans bedrijf met opslag in de EU.
- Anthropic: DPA aanvaarden (onderdeel van de commerciële voorwaarden).
