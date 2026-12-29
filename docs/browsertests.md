# Browsertests

Sinds v2.0.7 test `tests/browsers/` Kademe in alle gangbare browsers. De CI-job "Alle browsers" draait op elke PR.

| Test | Browser | Waar |
|---|---|---|
| `chrome` | Chrome op de computer | Linux |
| `edge` | Microsoft Edge | Linux |
| `firefox` | Firefox | Linux |
| `android` | Chrome op een Android-telefoon | Linux |
| `safari` | Safari op de Mac (WebKit) | Mac |
| `iphone` | Safari op de iPhone (WebKit) | Mac |
| `ipad` | Safari op de iPad (WebKit) | Mac |

De telefoons en de iPad zijn nagebootst (schermmaat, tikken, browserkern), geen echte toestellen.

## Wat wordt getest

- **Elke pagina** (`pages.spec.ts`, dezelfde lijst als de [schermafbeeldingstests](schermafbeeldingstests.md)): opent zonder
  fouten in de browser, er steekt niets opzij uit of valt weg, en geen knop toont de laadcursor. Van elke pagina zit een beeld in het rapport.
- **Handelingen** (`actions.spec.ts`), met muis of vinger en nooit met het toetsenbord: taal kiezen en aanmelden, taal,
  weergave en kleur in het menu, en filters aanvinken.

## Safari

Safari geeft een aangeklikte knop **geen focus**. Een menu dat sluit op `blur` klapt daardoor dicht vóór de klik
aankomt. Gebruik voor uitklapmenu's altijd `useCloseOutside` (`src/components/use-close-outside.ts`). WebKit op Linux
doet dit niet na; daarom draaien de Safari-tests op een Mac: Safari, iPhone en iPad elk op een eigen Mac, naast elkaar.
De app wordt daar niet opnieuw gebouwd, de Macs nemen de build van de Linux-job over.

Safari bewaart op http ook geen beveiligde cookies. De tests lopen daarom via https (`support/https-proxy.mjs`), zoals live.

## Lokaal draaien

1. Zet in `.env.browsers.local`: `VISUAL_DATABASE_URL=postgresql://…@127.0.0.1:5432/lms_browsers?schema=public`
   (een lege, lokale database; de demoschool wordt er opnieuw in gebouwd).
2. `DATABASE_URL=<dezelfde url> pnpm db:migrate:deploy`
3. `NEXT_PUBLIC_APP_URL=https://127.0.0.1:3200 pnpm build`
4. `pnpm test:browsers --project=safari` (of een andere naam uit de tabel).
