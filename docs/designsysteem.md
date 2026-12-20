# Designsysteem Kademe 2.0

Richting A "Tegel + Podium" (gekozen 20 december 2026, epic #205). Licht is effen (geen kleurverlopen),
donker is dekkend (geen glaskaarten; glas alleen voor kopbalk en dialogen). Beloningen krijgen het meeste
gewicht (Podium). Eén lettertype: Inter.

## Tokens

`src/lib/design-tokens.ts` is de enige bron. `pnpm tokens:generate` schrijft `src/app/tokens.generated.css`
(CI: `pnpm tokens:check`). Alle variabelen beginnen met `--k-`:

- Ruimte `--k-space-0` … `--k-space-8` = 0, 4, 8, 12, 16, 24, 32, 48, 64 px. Gebruik geen andere waarden.
- Afronding `--k-radius-sm|md|lg|xl|pill`, tekst `--k-text-*` met `--k-leading-*`.
- Afspraken: `--k-tap-target` (44 px, beheer desktop 40), `--k-button-gap` (12), `--k-button-to-content` (16),
  `--k-card-padding` (20 telefoon, 24 desktop), `--k-section-gap` (32/48), `--k-screen-edge` (16). Hoogstens
  twee kaarten in elkaar; Verwijderen staat nooit naast Bewerken.
- Kleur per thema en modus: `--k-color-canvas`, `-surface`, `-surface-2`, `-ink`, `-muted`, `-border`,
  `-control`, `-primary`, `-on-primary`, `-accent`, `-on-accent`, `-accent-text`, `-success`, `-warn`,
  `-danger`, `-focus`, `-track`, `-fill`.
- Beloning: `--k-medal-bronze|silver|gold|platinum`. Trofee = zeshoek, level = cirkel, klasbadge = schild.

`tests/design-tokens.test.ts` controleert dat elk kleurpaar in elk thema WCAG 2.2 AA haalt (tekst 4,5:1;
randen, focus en voortgang 3:1). Een nieuwe kleur komt pas in de app als die test slaagt.

## Keuzes van de designtafel (20 december 2026)

1. Richting A "Tegel + Podium".
2. Donkere modus dekkend.
3. Speelsheid "rustig" of "feest": de school kiest de standaard per klas, de leerling mag wisselen.
4. Scorebord binnen de eigen klas; een school kan het uitzetten.
5. Geen tweede lettertype (geen Space Grotesk).
6. Beheer: zijbalk in groepen. Leerling: bovenbalk. Telefoon: menulade blijft.
7. Elke cursus krijgt een eigen beeld uit kleur en motief.

Zie ook `docs/schermafbeeldingstests.md`: elke designwijziging vernieuwt de basisbeelden in dezelfde PR.
