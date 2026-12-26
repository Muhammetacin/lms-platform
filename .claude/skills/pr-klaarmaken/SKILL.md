---
name: pr-klaarmaken
description: Maakt een pull request van Kademe klaar om te openen of te mergen. Kiest het versienummer, werkt CHANGELOG en docs/REGELS.md bij, draait de controles en haalt main op. Gebruik dit vóór elke PR, vlak vóór elke merge, en als een PR botst op het versienummer.
---

# PR klaarmaken

`CLAUDE.md` bepaalt het versieschema en welke documenten meegaan. Dit is de volgorde.

## Voor het openen

1. **Main ophalen.** `git fetch origin main && git merge --no-edit origin/main`.
2. **Versie kiezen.** Ga uit van het nummer op main, niet van je branch: `git show origin/main:src/lib/release-version.ts`. Epic of los ticket? Zie `CLAUDE.md`. Een andere open PR kan hetzelfde nummer hebben; wie als tweede merget, schuift op.
3. **Drie bestanden, één nummer.** `package.json` (zonder `v`), `src/lib/release-version.ts` en bovenaan `CHANGELOG.md`: `## vX.Y.Z — JJJJ-MM-DD` met een korte zin in schooltaal over wat de gebruiker merkt. Merkt die niets, schrijf dan "In de app verandert niets."
4. **Regels.** Verandert er een regel of recht? Werk `docs/REGELS.md` bij. Een idee dat nu gebouwd is, gaat uit `docs/IDEEEN.md`.
5. **Schermen.** Ziet een pagina er anders uit? Volg de skill `schermafbeeldingen`.
6. **Nieuwe test?** Een nieuw testbestand heeft een script in `package.json` én een stap in `.github/workflows/ci.yml` nodig, anders draait het nooit.
7. **Controleren.** `pnpm lint`, `pnpm typecheck`, `pnpm test:release-version` en de tests van wat je aanpaste.

Zet het versienummer in de titel van de PR, zoals `Cursus uit een bestand laden (v2.0.13)`.

## Vlak voor de merge

1. Haal main opnieuw op. Botst het op het versienummer, neem dan het eerstvolgende vrije nummer in alle drie de bestanden. Houd in `CHANGELOG.md` beide teksten, met die van jou bovenaan.
2. Is main sinds de laatste groene CI veranderd, push dan en wacht opnieuw op groen.
3. Merge alleen als alle controles van de laatste commit geslaagd zijn. Mergen zet de wijziging op staging, nooit op productie.
