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
| `NEXT_PUBLIC_WEBSITE_FORM_URL` (ontvangt het demoformulier) | In plaats van het formulier staat het mailadres contact@kademe.online |

Het formulier stuurt een POST met JSON: `name`, `school`, `email`, `phone`, `size` (`50`, `150`, `300`, `500` of `501` voor meer dan 500) en `language` (`tr` of `nl`). Een antwoord uit de 200-reeks telt als gelukt.

De ontvanger zit in de app: `/api/demo-request` (`src/lib/demo-request-core.ts`). Die mailt de aanvraag naar Kademe en bewaart niets. Zet het formulier zo aan:

1. In de app: `DEMO_REQUEST_EMAIL` (beslist: `contact@kademe.online`), `WEBSITE_ORIGIN` (`https://kademe.online`) en de bestaande Brevo-instellingen. Zonder de eerste twee bestaat het adres niet (404).
2. Bij het bouwen van de website: `NEXT_PUBLIC_WEBSITE_FORM_URL=https://app.kademe.online/api/demo-request`. Dan verschijnt ook de privacytekst onder het formulier.
3. Verstuur zelf één aanvraag en controleer of die aankomt en of beantwoorden naar de aanvrager gaat.

## Hoe de onderdelen gedeeld worden

- **Componenten**: rechtstreeks uit `src/components` (via `@/`). De lijst met trofeeën komt uit `src/lib/learner-trophy-core.ts`.
- **Stijl**: `scripts/generate-website-css.mjs` haalt de CSS van de app op en schrijft `website/app.generated.css`. Dat bestand staat niet in git; elke bouw maakt het opnieuw, dus een wijziging in de app komt vanzelf mee. In de telefoon op de pagina (`.app`) gelden de regels voor een scherm van 390 px breed.
- **Indeling**: alleen `website/website.css`, met klassen die met `l-` beginnen.
- **Schermbeelden bovenaan**: `website/images`, uit de demoschool. Maak ze opnieuw als die schermen in de app zichtbaar veranderen. In de Turkse beelden staan ook de namen van cursussen en lessen in het Turks.

## Hosting

Beslist op 24-12-2026: de website komt op `kademe.online`, zonder extra kosten, en de app op `app.kademe.online`. De website is een map met gewone bestanden en past op elk hostingpakket met Apache of LiteSpeed. Zet de volledige inhoud van `website/out` in de webmap, ook het verborgen bestand `.htaccess` (uit `website/public`). Dat regelt https, het doorsturen van `www`, de 404-pagina, de bewaartijd van bestanden en de beveiliging. Zet eerst een certificaat (https) aan bij de host.

## Vóór de website online gaat

- Vul de drie instellingen hierboven in.
- Het formulier pas aanzetten als contact@kademe.online mail ontvangt en een mens de privacytekst onder het formulier heeft nagekeken. Die noemt nog geen bedrijf en geen bewaartermijn.
- Bedrijfsgegevens toevoegen zodra het bedrijf bestaat; laat een mens nakijken wat wettelijk op de website moet staan.
- Het Turks laten nalezen door een moedertaalspreker.
