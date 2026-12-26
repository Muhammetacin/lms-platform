---
name: schermafbeeldingen
description: Vergelijkt schermafbeeldingen van Kademe en vernieuwt de basisbeelden in tests/visual/__screenshots__. Gebruik dit bij elke wijziging aan hoe een pagina eruitziet (ook teksten, kleuren en demodata), vóór de push, en als de CI-job "Schermafbeeldingen" faalt.
---

# Schermafbeeldingen bijwerken

Achtergrond: `docs/schermafbeeldingstests.md`.

**Basisbeelden in git komen alleen uit CI.** De browser in een cloudthread tekent letters anders: daar wijkt elke pagina af, ook zonder wijziging. Lokaal vergelijk je daarom voor en na met elkaar, en commit je die beelden niet.

## 1. Vóór de push: voor en na vergelijken

Zet eenmalig de database en `.env.visual.local` klaar volgens `docs/schermafbeeldingstests.md` (PostgreSQL staat in de cloudthread: `service postgresql start`).

Vraagt Playwright om een browser die er niet is? Installeer niets, maar verwijs naar de aanwezige:

```bash
map=$(pnpm exec playwright install --dry-run chromium-headless-shell | grep -o 'chromium_headless_shell-[0-9]*' | head -1)
mkdir -p "/tmp/pw/$map"
ln -sfn /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64 "/tmp/pw/$map/"
export PLAYWRIGHT_BROWSERS_PATH=/tmp/pw
```

Kies met `-g` alleen de pagina's die kunnen veranderen (namen in `tests/visual/support/pages.ts`). Zet je werk eerst in een commit.

```bash
git switch --detach origin/main
NEXT_PUBLIC_APP_URL=http://127.0.0.1:3200 pnpm build
pnpm test:visual:update screens -g "aanmelden|nieuwe-cursus"   # "voor", tijdelijk
git stash push -- tests/visual/__screenshots__
git switch -
git stash pop
NEXT_PUBLIC_APP_URL=http://127.0.0.1:3200 pnpm build
pnpm test:visual screens -g "aanmelden|nieuwe-cursus"          # "na"
git checkout -- tests/visual/__screenshots__                     # tijdelijke beelden weg
```

Bekijk elk verschil in `visual-test-results/` (`-actual.png` en `-diff.png`). Een verschil dat je niet bedoelde, is een fout in de code: herstel die eerst. Raakt de wijziging gedeelde onderdelen, `kademe-ui.css` of de demodata, laat `-g` dan weg.

## 2. Na de push: basisbeelden uit CI

Bij een bedoelde wijziging faalt de job "Schermafbeeldingen (Kademe 2.0)" één keer. Neem daarna de beelden van die run over:

```bash
.claude/skills/schermafbeeldingen/scripts/basisbeelden-uit-ci.sh <run-id>
```

Het script zet gewijzigde en nieuwe beelden in `tests/visual/__screenshots__` en toont de lijst. Bekijk ze. Staat er een pagina bij die je niet bedoelde, zet dat beeld dan terug met `git checkout -- <bestand>` en herstel de code. Commit alleen de bedoelde beelden en noem in de PR welke schermen veranderd zijn.

Verhoog nooit `maxDiffPixels` en sla geen pagina over om CI groen te krijgen.
