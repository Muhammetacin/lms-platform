# Schermafbeeldingstests

Sinds v1.4.0 legt `tests/visual/` de sleutelpagina's vast als basisbeeld: aanmelden, leerlingstart,
catalogus, cursus, scorebord, profiel, klasboek (leerling en leraar), leraarstart, klasbadges en
leerlingenlijst. Elke pagina in Gece licht en donker (desktop) en Gece licht op telefoon; de
sleutelpagina's ook in Lacivert, Mor en het Turks. Zo zie je bij elke designwijziging welke
schermen veranderen.

Sinds v1.4.9 ook: de staalkaart `/onderdelen` (alle gedeelde onderdelen, in elk thema), een leerling
halverwege (Yusuf Demir: start en cursus), de pagina die niet bestaat (404), een ongeldige
activatielink en de scholenlijst van de platformbeheerder (de demodirecteur wordt in de test
platformbeheerder). `/onderdelen` bestaat alleen met `KADEME_SHOWCASE=1`; elders geeft het 404.

## Hoe het werkt

- De demoschool (`pnpm demo:seed`) wordt opnieuw gebouwd in een **lokale** testdatabase.
- Een bevroren klok (`tests/visual/support/frozen-clock.mjs`, alleen met `VISUAL_FROZEN_CLOCK=1`)
  laat seed en server op 19 december 2026 starten, zodat datums en weken gelijk blijven.
- De server draait als productiebuild; het versienummer wordt verborgen.
- In CI draait de job "Schermafbeeldingen (Kademe 2.0)" op elke PR. Ontbreekt een basisbeeld,
  dan maakt de job het aan, faalt hij en staat het beeld in het artefact `visual-baselines-…`.

## Lokaal draaien

1. Maak een lege database en zet in `.env.visual.local`:
   `VISUAL_DATABASE_URL=postgresql://…@127.0.0.1:5432/lms_visual?schema=public` en
   `VISUAL_BASE_URL=http://127.0.0.1:3200`.
2. `DATABASE_URL=<dezelfde url> pnpm db:migrate:deploy`
3. `NEXT_PUBLIC_APP_URL=<VISUAL_BASE_URL> pnpm build` (die waarde zit vast in de build).
4. `pnpm test:visual` om te vergelijken, `pnpm test:visual:update` om de basisbeelden te vernieuwen.

Basisbeelden horen bij Linux en Chromium zoals in CI. De browser in een cloudthread van Claude tekent
letters anders: neem basisbeelden daar altijd over uit het artefact van CI, met de skill
`.claude/skills/schermafbeeldingen`. Een bewuste designwijziging vernieuwt de
basisbeelden in dezelfde PR, zodat de reviewer het verschil ziet.

Een schermafbeelding mag hoogstens 100 pixels afwijken (`maxDiffPixels`). Een grens als verhouding liet op lange pagina's een gewijzigde zijbalk ongemerkt door.
