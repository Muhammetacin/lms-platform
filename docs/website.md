# De website van Kademe

De marketingwebsite staat in `website/` en is een eigen, kleine Next.js-site, los van de app. Bouwen geeft gewone bestanden (`website/out`) die op elke webhosting kunnen staan. Er is geen server en geen database, en de website bewaart niets.

**Stand 24 december 2026:** gebouwd en getest, nog niet online.

## Besluiten (Muhammet)

- De website opent in het **Turks** (`/`); Nederlands staat op `/nl/`. De taalkeuze is een keuzelijst.
- Ze gebruikt **dezelfde onderdelen als de app**, ook voor keuzelijsten. Nooit een standaardlijst van de browser.
- Het menu volgt van links naar rechts de volgorde van de pagina.
- Geen prijzen en geen blok "Wie maakt Kademe?".
- Geen bedrijfsnaam, adres of btw-nummer zolang er geen bedrijf is.
- Een bezoeker mag niet merken dat er ook andere scholen in Kademe zitten.
- Geen verzonnen klanten of reviews.

## Commando's

| Commando | Wat het doet |
| --- | --- |
| `pnpm website:dev` | Website lokaal openen op `http://localhost:3300` |
| `pnpm website:build` | Bestanden maken in `website/out` |
| `pnpm test:website` | De gebouwde website volledig controleren |

Bouw vóór de test met de testadressen, zoals in `.github/workflows/ci.yml`:

```sh
NEXT_PUBLIC_WEBSITE_FORM_URL=/demo-aanvraag NEXT_PUBLIC_WEBSITE_LOGIN_URL=/aanmelden pnpm website:build
pnpm test:website
```

## Instellingen bij het bouwen

| Variabele | Zolang die leeg is |
| --- | --- |
| `NEXT_PUBLIC_WEBSITE_URL` (bv. `https://voorbeeld.be`) | Zoekmachines wordt gevraagd de website over te slaan |
| `NEXT_PUBLIC_WEBSITE_LOGIN_URL` (aanmeldpagina van de app) | Er staat geen link Inloggen |
| `NEXT_PUBLIC_WEBSITE_FORM_URL` (ontvangt het demoformulier) | Het formulier zegt dat er nog niets verstuurd is |

Het formulier stuurt een POST met JSON: `name`, `school`, `email`, `phone`, `size` (`50`, `150`, `300`, `500` of `501` voor meer dan 500) en `language` (`tr` of `nl`). Een antwoord uit de 200-reeks telt als gelukt. De ontvanger bestaat nog niet.

## Hoe de onderdelen gedeeld worden

- **Componenten**: rechtstreeks uit `src/components` (via `@/`). De lijst met trofeeën komt uit `src/lib/learner-trophy-core.ts`.
- **Stijl**: `scripts/generate-website-css.mjs` haalt de CSS van de app op en schrijft `website/app.generated.css`. Dat bestand staat niet in git; elke bouw maakt het opnieuw, dus een wijziging in de app komt vanzelf mee. In de telefoon op de pagina (`.app`) gelden de regels voor een scherm van 390 px breed.
- **Indeling**: alleen `website/website.css`, met klassen die met `l-` beginnen.
- **Schermbeelden bovenaan**: `website/images`, uit de demoschool. Maak ze opnieuw als die schermen in de app zichtbaar veranderen. In de Turkse beelden staan ook de namen van cursussen en lessen in het Turks.

## Vóór de website online gaat

- Domeinnaam en hosting kiezen, en de drie instellingen hierboven invullen.
- Een ontvanger voor het formulier en een privacyverklaring voor de website.
- Bedrijfsgegevens toevoegen zodra het bedrijf bestaat; laat een mens nakijken wat wettelijk op de website moet staan.
- Het Turks laten nalezen door een moedertaalspreker.
