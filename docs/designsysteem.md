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

## Knoppen (sinds v1.4.3)

`.primary-action`, `.secondary-action` en `.destructive-action`: rand 2px, afronding `--k-radius-md`, hoogte
`--k-tap-target` (48px in de leeromgeving), tekst 15px vet. Primair = vlak in `primary` met een vlakke
onderschaduw die bij indrukken inzakt; secundair = rand `control`, tekst `ink`; verwijderen = rand en tekst
`danger`. Uitgeschakeld = gestippelde rand op `surface-2`. Focus = 3px `focus`, 3px afstand. Tussen knoppen
staat `--k-button-gap` (12px). Eén primaire knop per scherm.

## Invoervelden (sinds v1.4.4)

Elk tekstveld, elke keuzelijst en elk tekstvak krijgt één stijl (globals.css, blok "invoervelden in
Tegel-stijl"): rand 2px `control`, afronding 12px, 48px hoog (44px in beheer), tekst 16px. Hover maakt de
rand donkerder, focus = rand `focus` met een zachte ring van 3px, `aria-invalid="true"` = rand `danger`,
uitgeschakeld = gestippelde rand op `surface-2`, alleen-lezen = `surface-2`. Geef een veld geen eigen rand of
hoogte meer.

## Kaarten en statuslabels (sinds v1.4.5)

Een kaart heeft een rand van 2px (`border`), afronding `--k-radius-lg` (16px) en binnenruimte
`--k-card-padding` (20px telefoon, 24px desktop); kleine tegels (cijfers, lessen) `--k-space-4`. Hoogstens twee
kaarten in elkaar. Een statuslabel (`StatusBadge`) toont altijd een icoon in de tekstkleur (vinkje, klok,
driehoek, kruis, i) via een CSS-masker, zodat status nooit alleen van kleur afhangt.

## Navigatie (v1.4.6)

De beheerzijbalk staat in groepen, elk met een kopje (`.admin-nav-group-label`) en een eigen lijst die naar dat kopje verwijst:

- **Lesgeven**: Dashboard, Cursussen, Klasboek, Klasbadges, AI-assistent.
- **Mijn school**: Leerlingen, Klassen, Rapportage, Meldingen, Auditlog.
- **Platform** (alleen platformbeheerder): Scholen, Wachtrij meldingen.

Een groep zonder zichtbare links valt weg. Menuregels zijn 44px hoog (`--k-tap-target`). Leerlingen houden de bovenbalk; op de telefoon blijft de menulade.

## Iconen en cursusbeeld (v1.4.7)

- **Iconen**: `src/components/ui-icon.ts` (`UiIcon`), lijnstijl 24×24, lijndikte 1,7, altijd `aria-hidden` en altijd met een zichtbaar label ernaast. Nieuw o.a.: home, flame, award, check, quiz, puzzle, clock, layers, signal, calendar, target, bell, lock, settings, globe, sun, arrow, trend, text, link, video, file.
- **Cursusbeeld**: `CourseCover` (`src/components/course-cover.ts`) kiest uit de cursus-id vast één kleur (`courseCoverPalettes`, 8) en één motief (`courseCoverMotifs`: treden, tegels, golven, cirkels, ruiten, stippen). Het beeld is decoratief, zonder tekst, en staat randloos bovenaan de cursuskaart (verhouding 8:3). Sinds v1.4.10 komt de kleur uit de volgorde van aanmaken binnen de school (`readCourseCoverOrder`), zonder het palet dat op het thema lijkt (Gece = groen, Lacivert = blauw, Mor = paars), zodat cursussen na elkaar nooit dezelfde kleur hebben; het motief blijft uit de id komen.

## Gedeelde onderdelen (v1.4.9)

`src/components/kademe-ui.ts` (stijlen in `src/app/kademe-ui.css`) en `kademe-more-menu.tsx`. Elke paginagroep bouwt hiermee:

- **KPageHeader**: eyebrow, h1, één zin, rechts hoogstens één primaire en één secundaire actie (telefoon: hoofdactie over de hele breedte).
- **KStateCard**: lege staat, fout, 404, ongeldige link, slot, uit. Lijnillustratie 120px, kop die de situatie zegt, één zin, één knop, hulpzin.
- **KStatTile** met **KLevelRing**, **KIconTile** of **KWeekTile**: groot getal en label; een nul is grijs (`neutral`), nooit rood.
- **KCourseCard**: cursusbeeld, titel als link (niet onderstreept, max. 2 regels, tikvlak over de hele kaart), meta met iconen, status, voortgang, één knop.
- **KLessonRow**: 64px, icoontegel 40, titel, type + XP, status (Klaar / Nu / Wacht op nakijken / Nog te doen / Nog niet open).
- **KProgressBar**: 8px met rand, altijd met de tekst "4 van 6" (ook voor schermlezers via `aria-valuetext`).
- **KMedal** / **KMedalItem**: trofee = zeshoek, klasbadge = schild, medaille = cirkel. Donkere omtrek (`--k-medal-ink`), icoon in die kleur, graad als woord; niet behaald = stippelrand + slot.
- **KResultCard** met **KScoreRing** en **KChip**: geslaagd met XP-chip, niet geslaagd neutraal met de pogingen die over zijn.
- **KActionBar**: onderbalk van de les (Vorige, "Les 4 van 6", één hoofdactie); op de telefoon vast onderaan.
- **KDataList**: echte tabel met kolomkoppen op desktop, kaarten met labels op de telefoon.
- **KMoreMenu**: minder gebruikte acties; verwijderen onder een lijn in rood, sluit met Escape of een klik erbuiten.

Elk interactief element krijgt een focusring van 3px (`--k-color-focus`, 3px afstand). De staalkaart staat op `/onderdelen` (alleen met `KADEME_SHOWCASE=1`).

## Gedeelde onderdelen (v1.4.9)

`src/components/kademe-ui.ts` (stijlen in `src/app/kademe-ui.css`) en `kademe-more-menu.tsx`. Elke paginagroep bouwt hiermee:

- **KPageHeader**: eyebrow, h1, één zin, rechts hoogstens één primaire en één secundaire actie (telefoon: hoofdactie over de hele breedte).
- **KStateCard**: lege staat, fout, 404, ongeldige link, slot, uit. Lijnillustratie 120px, kop die de situatie zegt, één zin, één knop, hulpzin.
- **KStatTile** met **KLevelRing**, **KIconTile** of **KWeekTile**: groot getal en label; een nul is grijs (`neutral`), nooit rood.
- **KCourseCard**: cursusbeeld, titel als link (niet onderstreept, max. 2 regels, tikvlak over de hele kaart), meta met iconen, status, voortgang, één knop.
- **KLessonRow**: 64px, icoontegel 40, titel, type + XP, status (Klaar / Nu / Wacht op nakijken / Nog te doen / Nog niet open).
- **KProgressBar**: 8px met rand, altijd met de tekst "4 van 6" (ook voor schermlezers via `aria-valuetext`).
- **KMedal** / **KMedalItem**: trofee = zeshoek, klasbadge = schild, medaille = cirkel. Donkere omtrek (`--k-medal-ink`), icoon in die kleur, graad als woord; niet behaald = stippelrand + slot.
- **KResultCard** met **KScoreRing** en **KChip**: geslaagd met XP-chip, niet geslaagd neutraal met de pogingen die over zijn.
- **KActionBar**: onderbalk van de les (Vorige, "Les 4 van 6", één hoofdactie); op de telefoon vast onderaan.
- **KDataList**: echte tabel met kolomkoppen op desktop, kaarten met labels op de telefoon.
- **KMoreMenu**: minder gebruikte acties; verwijderen onder een lijn in rood, sluit met Escape of een klik erbuiten.

Elk interactief element krijgt een focusring van 3px (`--k-color-focus`, 3px afstand). De staalkaart staat op `/onderdelen` (alleen met `KADEME_SHOWCASE=1`).

## Keuzes van de designtafel (20 december 2026)

1. Richting A "Tegel + Podium".
2. Donkere modus dekkend.
3. Speelsheid "rustig" of "feest": de school kiest de standaard per klas, de leerling mag wisselen.
4. Scorebord binnen de eigen klas; een school kan het uitzetten.
5. Geen tweede lettertype (geen Space Grotesk).
6. Beheer: zijbalk in groepen. Leerling: bovenbalk. Telefoon: menulade blijft.
7. Elke cursus krijgt een eigen beeld uit kleur en motief.

## Kleuren in de stylesheets (sinds v1.4.2)

Elke kleur in een stylesheet is een `var(--k-color-…)` of een `color-mix()` daarvan; vaste hexwaarden
horen er niet meer in (uitzondering: schaduwen en de levelrangkleuren). De oude themagenerator
(`themes.generated.css`) is weg: omdat de tokens per thema en modus verschillen, werkt elk thema vanzelf.
Een tint maak je met `color-mix(in srgb, var(--k-color-danger) 10%, var(--k-color-surface))`.
Beloningen (trofeeën, prestatielabels, certificaat, plaats 1) gebruiken de medaillekleuren, niet het accent
van het thema; tekst is `color-mix(in srgb, <medaille> 45%, var(--k-color-ink))`, zodat die in licht en
donker leesbaar blijft. Een donker paneel (zoals de zijbalk van de meldingen) gebruikt `--k-color-inverse`,
`--k-color-on-inverse` en `--k-color-inverse-muted`.

Zie ook `docs/schermafbeeldingstests.md`: elke designwijziging vernieuwt de basisbeelden in dezelfde PR.
