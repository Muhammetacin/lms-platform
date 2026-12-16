# Repo privé op GitHub

Stand 16 december 2026 (v1.2.14). De repo `Muhammetacin/lms-platform` staat op een persoonlijk account met GitHub Free.

## Wat verandert er

| Onderdeel | Publiek (nu) | Privé |
| --- | --- | --- |
| GitHub Actions (CI, ZAP-scan, Dependabot-runs) | gratis, onbeperkt | 2000 Linux-minuten per maand gratis (Free) of 3000 (Pro), daarna $0,006 per minuut. Zonder betaalmethode stopt Actions tot de volgende maand. |
| Artefacten (Playwright-rapport, ZAP-rapport) | gratis | 500 MB gratis (Free), 1 GB (Pro) |
| Branch protection / rulesets | beschikbaar, niet gebruikt | alleen met Pro; nu niet ingesteld, dus niets valt weg |
| Dependabot-meldingen en -updates | werkt | werkt (gratis) |
| Secret scanning van de repo | uit | alleen betaald (Secret Protection) |
| Railway-deploy vanaf main | werkt | werkt als de Railway GitHub App toegang heeft tot de repo |
| Claude GitHub App | werkt | werkt als de app op deze repo is geïnstalleerd |

## Verbruik

1 tot 16 december 2026: 167 CI-runs, samen ongeveer 2170 minuten (e2e ~10 min, validate ~3 min per run; elke PR draaide twee keer: op de PR en na de merge op main).

Sinds v1.2.14 draait de browsersuite alleen op PR's, en stopt een nieuwe push op dezelfde PR de vorige run. Een PR kost dan ongeveer 13 minuten plus 3 minuten na de merge. Bij het tempo van december (zo'n 100 PR's per maand) blijft dat boven de 2000 gratis minuten; bij een rustiger tempo (zo'n 120 runs) past het.

## Stappen voor de eigenaar

1. Kies hoe de extra minuten betaald worden: een betaalmethode met budget onder **Settings → Billing and plans → Budgets and alerts**, of GitHub Pro.
2. **Settings → General → Danger Zone → Change repository visibility → Make private**.
3. Controleer bij **Settings → Applications → Installed GitHub Apps** dat de Railway-app en de Claude-app toegang hebben tot deze repo ("All repositories" of de repo staat in de lijst).
4. Controleer bij **Settings → Code security** dat Dependabot alerts en security updates aan staan.
5. Test: start een CI-run en een kleine deploy op staging.
