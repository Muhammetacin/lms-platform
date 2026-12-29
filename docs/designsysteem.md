# Designsysteem Kademe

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

Een keuzelijst is altijd `CourseBuilderSelect` (`src/components/course-builder-select.ts`), nooit `<select>`: die
opent een lijst in de stijl van het besturingssysteem (v2.0.47). `group` zet een kopje boven opties, `name` met
`defaultValue` stuurt de keuze mee in een formulier.

## Kaarten en statuslabels (sinds v1.4.5)

Een kaart heeft een rand van 2px (`border`), afronding `--k-radius-lg` (16px) en binnenruimte
`--k-card-padding` (20px telefoon, 24px desktop); kleine tegels (cijfers, lessen) `--k-space-4`. Hoogstens twee
kaarten in elkaar. Een statuslabel (`StatusBadge`) toont altijd een icoon in de tekstkleur (vinkje, klok,
driehoek, kruis, i) via een CSS-masker, zodat status nooit alleen van kleur afhangt.

## Navigatie (v1.4.6)

De beheerzijbalk staat in groepen, elk met een kopje (`.admin-nav-group-label`) en een eigen lijst die naar dat kopje verwijst:

- **Platform** (alleen platformbeheerder, sinds v1.4.35 bovenaan): Start, Scholen, Wachtrij meldingen.
- **Lesgeven**: Dashboard, Nakijken (met teller), Cursussen, Klasboek (als het aanstaat), Klasbadges, AI-assistent.
- **Mijn school**: Leden, Klassen, Rapportage, Meldingen, Auditlog.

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

## Cursuspagina en lesscherm (v1.4.11)

- Cursuspagina: kruimelpad, kop met cursusbeeld, voortgangsring (`KProgressRing`) en één hoofdknop "Verder: les N". Modules zijn `<details>`; de module met de volgende les staat open. Lessen zijn `KLessonRow` met nummer, soort, XP en status.
- Lesscherm: kruimelpad (op de telefoon alleen de stap terug), "Les N van M · module", tekst links uitgelijnd tot 760px, en een onderbalk (`k-action-bar`) met Vorige/Cursus en "Les afronden en verder". Op de telefoon kleeft de onderbalk onderaan.
- Opdrachtscherm: "Wat moet je doen?", daarna de status als kop met icoon, feedback van de leraar met initialen, en eerdere inzendingen ingeklapt.

## Mijn cursussen en catalogus (v1.4.12)

- Mijn cursussen: welkomstkop "Hoi Yusuf", brede kaart "Ga verder" (cursusbeeld, "Les 5 van 5", ring 56, één knop 48px), drie `KStatTile`s (level, XP deze week, weken op rij), kaart "Deze week in de klas" en een raster `k-course-grid` met `KCourseCard`s (meta-iconen lessen/quizzen/beloning, status, volgende les, balk over de hele breedte met "4 van 6 lessen afgerond", één knop). Onderaan een gestippelde verwijzing naar de catalogus.
- Catalogus: dezelfde `KCourseCard`, met status "Ingeschreven" of "Nieuw" en de knop "Inschrijven" / "Open cursus".

## Dashboard van de leraar en Nakijken (v1.4.13)

- Dashboard: "Welkom terug, Elif", dan **Vandaag** (lesregels met accentrand en één knop "Aanwezigheid opnemen"), **Te doen** (actietegels met icoontegel 56, één zin en één knop; bij 0 grijs met een vinkje: "Alles is nagekeken") en daarna de cijfers.
- Nakijken: tabs als pillen (Te beoordelen (n) / Goedgekeurd / Teruggestuurd), per inzending een kaart met initialen, leerling, soort + cursus + les, wachttijd als status, het antwoord in een vlak, feedbackchips en Goedkeuren (primair) / Terugsturen. In de zijbalk een teller in accentkleur.

## Quizscherm (v1.4.14)

- Startscherm: icoontegel, "Klaar om te beginnen?", feiten met iconen (vragen, slaaggrens, poging), waarschuwing bij de laatste poging, één knop "Start de quiz/toets".
- Eén vraag per scherm: kop "Vraag 3 van 8" (krijgt de focus), voortgangsbalk, antwoordrijen van 56px met lettertegel A/B/C en vinkje bij de keuze (rand + achtergrond), onderaan Vorige vraag / Volgende vraag of Quiz indienen.
- Resultaat: scorering 140, kop ("Goed gedaan!", "Bijna!", "Ingeleverd!"), één hoofdknop (Volgende les of Opnieuw proberen), "Antwoorden bekijken" als tweede knop; opnieuw proberen na slagen is een stille tekstknop. Niet geslaagd blijft neutraal, nooit rood.
- Antwoordoverzicht: per vraag antwoord, Goed/Fout als icoon + woord, juiste antwoord alleen zonder pogingen over (REGELS 5.4).

## Profiel en trofeeën (v1.4.15)

- Podiumkop (`LearnerProfileHero`): foto of initialen 96px, eyebrow, naam als h1, klas · school, knop Profielfoto; rechts de levelkaart (`LearnerLevelCard`: KLevelRing, "Level 43 · Vakkundige", balk van 8px, "833 XP · nog 2 XP tot level 44").
- Telltegels (`LearnerProfileTiles`): trofeeën "10 van 22", klasbadges, certificaten en badges; een nul blijft neutraal.
- Trofeeënkast (`LearnerTrophyCase`): groepen per graad met kleurbolletje en "6 van 7", raster van 6 kolommen (4 op tablet, 3 op telefoon). Tegel = knop met zeshoek (KMedal hex), naam en Behaald/Niet behaald; niet behaald = stippelrand en slot. De knop opent de uitleg in een dialoog. Een klasgenoot ziet alleen behaalde trofeeën.
- Klasbadges als schild met graad · XP · datum · leraar en een regel met icoon: Altijd geldig / Geldig tot / Herhaal dit voor (binnen 30 dagen, oranje) / Verlopen (grijs, XP blijft).
- Certificaten en badges als kaart met cursusbeeld (zelfde kleur als in de catalogus) en lint (goud = certificaat, zilver = badge).
- "Mijn gegevens" staat ingeklapt onderaan (details met chevron van 44px); daarin de velden, downloaden en privacy.

## Scorebord (v1.4.16)

- Kop met klasnaam als beschrijving en rechts het segment (nav "Periode", drie links van 44px, gekozen = primaire kleur + vinkje); eronder de periode in woorden ("14 – 20 december · telt van maandag tot en met zondag").
- Podium: lijst "Podium" in volgorde 1, 2, 3; op het scherm 2, 1, 3 met sokkels goud (136px), zilver (104px) en brons (80px), donkere omtrek, "1e" en het woord van de graad.
- Tabel voor plaats 4 tot 10: zichtbare kolomkoppen (Plaats, Leerling, Level, XP deze week), avatar met initialen, levelbadge. De eigen rij krijgt een gouden rand, de chip "Jij" en "nog 16 XP tot plaats 4"; buiten de top 10 staat ze onder "Jouw plaats" en blijft ze op de telefoon vast onderaan. Op de telefoon vallen level en avatars weg.
- Kaart "Jouw week" (rechts, op tablet en telefoon onder de tabel): totaal, per bron een icoontegel, naam, uitleg en een balk; nul blijft neutraal; één knop "Verder leren".

## Klasboek (v1.4.18)

- Gedeelde stukken in `src/components/classbook-ui.tsx` en `src/app/classbook-shared.css`: `ClassbookWeekNav` (vorige en volgende als knoppen van 44x44, de week met kalendericoon als kop, ook op 320px op één rij, "Deze week" eronder als je een andere week bekijkt), `ClassbookDayTile` (56px, vandaag gevuld, gepland met stippelrand) en `ClassbookAttendanceCounts` (tellers als icoon + woord, nul grijs).
- Leerling en ouder (`/learn/klasboek`): huiswerkkaart bovenaan (accentrand, tekst 18px, "Voor zaterdag ..." als er later in de week nog een les is), dan "Volgende les", dan "Lessen deze week" als tijdlijn; rechts "Jouw aanwezigheid" als vier tellertegels. Een leerling in meer klassen krijgt tabs per klas.
- Leraar (`/admin/klasboek`): kop met klas en aantal leerlingen, "Les toevoegen" en de WeekNavigator; tabs per klas (bij meer dan vijf klassen een keuzelijst); kaart "Vandaag" met één hoofdknop; per les één knop die bij de dag past (opnemen of aanpassen; vóór de lesdag "Gepland · aanwezigheid kan vanaf zaterdag") en Bewerken/Verwijderen in het meer-menu.
- Aanwezigheid opnemen: paneel van rechts met "x van y ingevuld" en "Iedereen aanwezig" (vult alleen leerlingen zonder keuze), per leerling vier keuzeknoppen van 44px met icoon en woord, en een opmerking voor ouders zodra de leerling niet gewoon aanwezig is.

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

## Aanmelden en publieke pagina's (v1.4.19)

- `src/components/auth-layout.ts`: `AuthLayout` (merkvlak vanaf 1024px, kop met logo en taal, kaart van 440px, voet met Privacy en cookies), `AuthHeading`, `AuthAlert` (fout of bevestiging als blok met icoon), `AuthSecondaryLink` en `PublicStatePage` (kop met logo, taal en Aanmelden voor 404, voorbeeld niet beschikbaar en privacy). Stijl in `src/app/auth-shell.css`.
- Een aanmeldfout zegt nooit welk veld fout is en geeft geen hint (zoals hoofdletters). Beide velden krijgen `aria-invalid`.
- De knop om het wachtwoord te tonen heet "Toon wat je typt" (`aria-pressed`), zodat hij niet als tweede "Wachtwoord" gevonden wordt.
- Een link die niet meer werkt is een toestandkaart in het midden: illustratie, kop, één zin, één knop, hulpzin.

## Beheer: klassen, leerlingen en een persoon (v1.4.21)

- Nieuwe gedeelde onderdelen in `src/components/kademe-ui.ts`: `KAvatar` (initialen op een vaste kleur uit het cursusbeeldpalet, rond voor een persoon en als tegel voor een klas), `KCrumbs` (kruimelpad boven een detailpagina), `KFilterBar` (filterknoppen met `aria-pressed` en een teller) en `KStatusText` met een eigen icoon (bv. ster bij Feest, maan bij Rustig, beker bij het scorebord).
- Een beheerpagina gebruikt `k-admin-page`: kop, werkbalk (filter links, zoeken rechts) en de lijst onder elkaar met 24px tussenruimte. Een brede lijst schuift op een tablet binnen haar eigen kader, nooit de hele pagina.
- Een uitklapmenu (`<details>`) gebruikt altijd `useMenuOnTop` met `popover="manual"` op de lijst: zo opent het volledig in beeld, boven de tabel, zonder scrollen (sinds v2.0.31).
- In een rij staan hoogstens één knop (Bekijken) en het meer-menu. Bewerken, Archiveren, Herstellink en Gegevens downloaden staan in het meer-menu; Verwijderen en Deactiveren onderaan in rood.
- Het klasdetail toont de instellingen van de klas als schakelaars met uitleg eronder. Een leraar ziet ze, maar alleen de directeur of schoolbeheerder kan ze wijzigen.
- De pagina van een persoon begint met een kopkaart (avatar 72px, rol, naam, e-mail en klassen, level en lid sinds als feitjes met icoon); daaronder Gegevens en Cursussen naast elkaar (onder elkaar vanaf 960px).

## Beheer: cursusvoortgang en toewijzen (v1.4.22)

- `k-stat-row` zet tegels (`KStatTile`) naast elkaar en laat ze op smalle schermen onder elkaar vallen. Een tegel met nul is grijs.
- Voortgang toont per leerling een balk met "2 van 5 lessen afgerond", de cursusmedaille als kleine cirkel met de graad als woord (of een streepje met "Geen beloning" voor schermlezers) en de stand als icoon + woord. De tegels tellen alle leerlingen met toegang, niet alleen de pagina.
- Toewijzen begint met klassen om aan te vinken: elke klas is één groot aanklikvak (minstens 44px) met het aantal leerlingen; een klas die de cursus al heeft, staat aangevinkt en uitgeschakeld met "Al toegewezen". Een uitlegkader zegt wat er gebeurt en de knop noemt het aantal ("Toewijzen aan 2 klassen").
- `k-inline-success` is een bevestiging met vinkje na een actie; leeg blijft het voorleesbaar als statusregel maar neemt geen ruimte in.

## Beheer: quiz- en kruiswoordeditor (v1.4.23)

- Twee kolommen: links een overzicht van de vragen met omhoog/omlaag (44px, uitgeschakeld = gestippelde rand) en de instellingen, rechts de vraagkaarten. Op een smal scherm staan de instellingen onderaan, na de vragen.
- Een antwoord is een rij met de letter (A, B, C), het tekstveld, de keuze "Juist antwoord" (icoon + woord; gekozen = groene rand, niet alleen kleur) en een prullenbak met een naam voor schermlezers. Slepen is niet nodig: volgorde gaat met knoppen.
- Een kruiswoordraadsel toont per woord de richting in het rooster en een voorbeeld van het rooster dat vanzelf gemaakt wordt.

## Beheer: nieuwe cursus en cursuskop (v1.4.24)

- Nieuwe cursus vraagt alleen de basis (titel, beschrijving). Naast het formulier staat een voorbeeld van het cursusbeeld met de uitleg dat kleur en motief vanzelf komen; onder het formulier een kader dat de cursus als concept start.
- De kop van een cursus in beheer: kruimelpad, cursusbeeld links (160px, op de telefoon over de hele breedte), status als icoon + woord en de beschrijving.

## Beheer: klasbadge (v1.4.25)

- Kopkaart `.class-badge-hero`: `KMedal` schild (88px) in de graadkleur, eyebrow "Klasbadge", h1, feiten (graad, XP, herhaling) met icoon. Rechts "Toekennen" (anker naar het formulier) en een `KMoreMenu` met Bewerken; Verwijderen alleen zolang niemand de badge heeft.
- Twee kolommen (1:2, onder 960px onder elkaar): uitleg en houders. Elke houder: `KAvatar`, naam, `KStatusText` (geldig = groen vinkje, binnen 30 dagen = waarschuwing "Herhaal dit voor …", verlopen = grijs "Verlopen op …"), datum en wie toekende.
- "Opnieuw goedkeuren" staat zichtbaar alleen als de badge verlopen is of binnen de controletermijn valt; anders in het meer-menu. Niet verlengen en Intrekken (gevaarlijk) zitten altijd in het meer-menu. De toegankelijke namen ("Badge intrekken bij X") blijven gelijk.
- Telefoon: het meer-menu blijft rechts naast de naam, de knop "Opnieuw goedkeuren" krijgt een eigen regel.

## Beheer: rapportage (v1.4.26)

- Kop met eyebrow "Mijn school" en de secundaire actie "Downloaden (CSV)". De periode (Deze maand / Dit schooljaar) zijn links met `aria-current="page"` in de stijl van `k-filter-button`.
- Vier `KStatTile`s in `k-stat-row`; een nul of een ontbrekende quizscore is grijs, nooit rood.
- Weekgrafiek `.report-chart`: kolommen met de waarde erboven (zichtbaar als tekst) en de maandag als label; de hele grafiek is `role="img"` met alle waarden in de naam. Een lege week toont een grijze voet van 4px.
- Cursuslijst in `KDataList` met cursusbeeld (72x28), voortgang als `KProgressBar` met "%", en de quizscore met het aantal deelnemers eronder. Onder 900px is elke cursus een kaart met de cijfers in twee kolommen.

## Beheer: AI-assistent en auditlog (v1.4.27)

- AI-assistent: kaart "Zo werkt het" met drie stappen (icoon, kop, uitleg), en alleen voor de platformbeheerder (sinds v1.4.34) drie tegels (aan/uit, generaties met het model, verbruik als `KProgressBar` met "%" en een waarschuwing als het budget op is) en het instellingenformulier met de schakelaar `role="switch"` en uitleg, zoals bij een klas. De school ziet alleen de tegel aan/uit met een `.k-note` ernaast.
- Auditlog: `ol.audit-events` in een kaart. Elke gebeurtenis: `KIconTile` van de soort (`auditActionCategory` in `audit-log-core.ts`; privacy in accentkleur), "**wie** · actie", waarover, en tijd · soort in klein grijs. Leeg = `KStateCard`.

## Melden (v1.4.28)

- Uitlegkader `.k-note` (gedeeld): icoon + zin, `data-tone="info"` (primaire rand) of `"warning"` (oranje rand, oranje icoon); de tekst blijft altijd inktkleur.
- Meldvenster: kop met `KIconTile` vlag, titel "Bug, idee of vraag melden" en sluitknop van 44px. De soort is een `fieldset` met zes radiotegels (icoon, woord, uitleg; gekozen = groene rand + lichte vulling, niet alleen kleur). De waarschuwing over leerlinggegevens staat vast onderaan, boven Annuleren en Melding versturen.
- Bevestiging: groen vinkje in een tegel van 64px, het meldingsnummer (breekt niet af), "Wat gebeurt er nu?" als vier genummerde stappen (de eerste afgevinkt) en een info-kader.

## Een melding openen (v1.4.29)

- Kop: `KCrumbs` (Meldingen › KD-nummer), eyebrow "KD-nummer · soort", h1 (28-36px), status als `KStatusText` (Nieuw = info, In beoordeling = waarschuwing, Gepland = klok, In uitvoering = afspelen, Opgeleverd = vinkje, Afgewezen = kruis) en de cursus als grijs label met icoon.
- Twee kolommen (onder 960px onder elkaar): beschrijving, screenshots (met slotje en de bewaarregel) en tijdlijn; rechts de gegevens als lijst. De tijdlijn toont nieuwste eerst, elke regel met `KAvatar`, "**naam** wat er gebeurde" en de tijd; een reactie staat in een ballon.

## Cursusvoorbeeld (v1.4.30)

- Een vaste balk (`role="note"`, oogicoon, warme achtergrond) zegt "Voorbeeld. Zo ziet een leerling deze cursus." en houdt de knop "← Terug naar cursusbeheer" altijd in beeld; op de telefoon staat de knop over de volle breedte.
- Kop als `k-card`: `CourseCover` links (onder 720px boven), eyebrow, h1 (28-40px), beschrijving, modules en lessen met icoon, status als `KStatusText` (Concept = potlood, Gepubliceerd = vinkje).
- Elke module is een kaart met `KIconTile` lagen, "Module N", titel en het aantal lessen; elke les heeft een `KIconTile` per soort (tekst, video, bestand, beeld, link, quiz, taak) en het soortlabel rechts.

## Scholen (v1.4.31)

- `KPageHeader` met "Nieuwe school"; zoekveld (school of directeur) met tellers actief/inactief/verwijderd.
- Per groep (actief, inactief, verwijderd) een `KDataList`: `KAvatar` als tegel, naam, "Directeur: …", labels Huidige school en Klasboek, status als `KStatusText`, klassen en leerlingen. Acties: "Beheren →" zichtbaar, de rest in `KMoreMenu` met Verwijderen onder de scheidingslijn; bij verwijderde scholen alleen "Herstellen".
- Verwijderen: de bevestigknop staat uit tot de getypte naam exact klopt ("Naam klopt" met vinkje); een `k-note` wijst op inactief zetten.

## Mobiel (v1.4.32)

- `tests/visual/mobile.spec.ts` draait in de job Schermafbeeldingen: elke pagina op 320 en 390 px (telefoon) en 768 en 1024 px (tablet/iPad staand en liggend), geen horizontaal scrollen, elk aanraakdoel minstens 24 x 24 px (WCAG 2.2 AA, 2.5.8). Uitzonderingen: een link midden in een zin, een selectievakje binnen zijn label en `.k-stretched-link` (de kaart is het doel). Een beheerpagina (`.k-admin-page`) heeft één kolom `minmax(0, 1fr)`: een brede lijst schuift dan binnen haar eigen kader (`overflow-x: auto`, `position: relative`), nooit de hele pagina.
- Een losse tekstlink (kruimelpad, naam in een lijst, voettekst) krijgt `display: inline-flex; min-height: 24px`.
- Nieuwe pagina in de schermafbeeldingstests = vanzelf ook in deze controle.

## Start van de platformbeheerder en wachtrij (v1.4.35, v1.4.36)

- `/platform`: `KPageHeader` met een begroeting, dan **Te doen** (actietegels met `KIconTile` 56; niets te doen = grijs met een vinkje), **In cijfers** (vier `KStatTile`s: scholen, open meldingen, leerlingen, urgente bugs) en **Laatste meldingen**.
- `/feedback` (Wachtrij meldingen) staat in dezelfde beheeromgeving als de andere pagina's (`AdminWorkspace`), met `KPageHeader`, tellers, filters en bulkacties.
- `/platform/security` (v1.6.3): kruimelpad en `KPageHeader`, met de stappen voor de tweestapslogin. `/security` (v2.0.38) is hetzelfde voor directeur en schoolbeheerder; moet die hem nog instellen, dan staat het in de aanmeldkaart (`AuthLayout`, `wide`).

## AI-werkplek (v1.6.0 tot v1.6.5)

- De pagina AI-assistent heeft de onderdelen Maken en Eerder gemaakt, en voor de platformbeheerder ook Instellingen. Dit vervangt het formulier uit v1.4.27.
- Maken is één formulier in drie stappen: "Wat wil je maken?", "Waaruit maak je het?" en "Hoe moet het worden?". Fouten zijn `role="alert"`, de voortgang `role="status"`.
- De school ziet haar gebruik als `KProgressBar` met een percentage, nooit een bedrag of model. AI uit of limiet bereikt = een kaart met `KIconTile` pauze en een verwijzing naar de gewone bouwers.
- Een voorstel opent in de gewone bouwer met bovenaan de balk "Voorstel van de AI nakijken".
