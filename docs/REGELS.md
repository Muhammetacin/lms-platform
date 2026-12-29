# Regels van het platform (Kademe)

Dit document legt alle bedrijfsregels van het leerplatform vast in gewone taal, zodat je een vraag kunt beantwoorden zonder de code te lezen. Het beschrijft wat het platform **nu** doet (stand: v2.0.49, 29 december 2026).

> **Onderhoud:** elke PR die een regel toevoegt, wijzigt of weghaalt, werkt dit document in dezelfde PR bij. Zie `CLAUDE.md`. Klopt iets hier niet met de code, dan wint de code en moet dit document worden rechtgezet.

> **Versienummers** (vanaf 12 december 2026, besluit Muhammet): `MAJOR.MINOR.PATCH`. Elke **epic** verhoogt MINOR met 1 en zet PATCH op 0 (de eerste PR van de epic krijgt bv. 1.1.0). Elk volgend **ticket** binnen die epic verhoogt PATCH (1.1.1, 1.1.2 …). Een losse PR buiten een epic verhoogt PATCH van de huidige versie. Na **15 epics** volgt een echte major release: MAJOR +1, MINOR en PATCH op 0. Elke PR werkt `package.json`, `src/lib/release-version.ts` en `CHANGELOG.md` bij. **Eenmalige uitzondering:** v2.0.0 (23 december 2026, besluit Muhammet) is de versie voor de pilotschool, uitgebracht na het nieuwe design, de AI-werkplek en de pilotpunten. Daarna geldt het schema weer: de volgende epic wordt 2.1.0 en de teller van 15 epics begint opnieuw bij 2.0.0.

Schooltaal: in de code en de database heten de begrippen anders. De vertaling:

| Schooltaal (NL) | Türkçe | In de code |
| --- | --- | --- |
| School | Okul | `Organization` |
| Directeur | Müdür | rol `OWNER` |
| Schoolbeheerder | Okul yöneticisi | rol `ADMIN` |
| Leraar | Öğretmen | rol `COACH` |
| Leerling | Öğrenci | rol `MEMBER` (lidmaatschap = `OrganizationMembership`) |
| Klas | Sınıf | `Team` |
| Platformbeheerder | Platform yöneticisi | `User.platformAdmin` |

---

## 1. Rollen en rechten

### 1.1 Platformbeheerder
- Er is **precies één** platformbeheerder op het hele platform (Muhammet). Een unieke index in de database (`User_single_platform_admin`) maakt een tweede onmogelijk. Instellen gebeurt met `pnpm db:configure-platform-admin` voor een bestaand account. In een lege database (productie) maakt `pnpm db:create-platform-admin` het eerste account (sinds v2.0.3); het wachtwoord kiest de platformbeheerder zelf via "Wachtwoord vergeten?". Zie `docs/productie.md`.
- De platformbeheerder heeft in **elke school** die niet gearchiveerd is directeursrechten, ook als de school op inactief staat. Daarvoor is geen lidmaatschap nodig.
- Hij staat daardoor nooit in lijsten van leerlingen, leraren, klassen of rapporten. In de kop ziet hij "Platformbeheerder" in plaats van een schoolrol.
- Alleen de platformbeheerder kan scholen **aanmaken**, op inactief zetten, weer activeren, **archiveren** en terugzetten (pagina `/organizations`).
- **De scholenpagina (`/organizations`, menu Scholen) is alleen voor de platformbeheerder** (sinds v1.2.13). Een directeur, schoolbeheerder, leraar of leerling ziet het menu niet; wie de pagina toch opent, gaat naar het beheer (personeel) of naar `/learn` (leerling). Wie in meer scholen lid is, kan daardoor zelf niet meer wisselen en komt in zijn standaardschool.
- **Startpagina** (sinds v1.4.35): na het aanmelden komt de platformbeheerder op `/platform` (menu Platform › Start), niet op het dashboard van een school. Daar staat eerst wat aandacht vraagt (nieuwe meldingen met de oudste en het aantal met prioriteit hoog of dringend, inactieve scholen), dan cijfers over alle scholen samen (scholen, open meldingen, leerlingen, urgente bugs) en de drie laatste open meldingen. Alleen de platformbeheerder ziet deze pagina; de groep Platform staat voor hem bovenaan de zijbalk.
- **Tweestapslogin** (sinds v1.6.3, #268): de platformbeheerder zet op `/platform/security` (vak op Platform › Start) een tweede stap aan. Aanmelden vraagt dan na het wachtwoord een code van 6 cijfers uit een app op de telefoon. Elke code werkt één keer. Er zijn 8 **reservecodes** (eenmalig getoond, elk één keer bruikbaar). Aanzetten meldt alle andere toestellen af; uitzetten vraagt het wachtwoord én een code. Meer dan 5 foute codes binnen 5 minuten geeft een wachttijd. Moet **aanstaan vóór de eerste echte leerling** in Kademe staat; zolang hij uit staat, blijft het vak bij Te doen. Telefoon én reservecodes kwijt: `pnpm db:reset-two-factor` op de server (zie `docs/authentication.md`). Leraren en leerlingen hebben geen tweede stap.
- **Tweestapslogin voor directeur en schoolbeheerder** (sinds v2.0.38, besluit Muhammet 29 december 2026): is hij verplicht voor de school, dan stelt een directeur of schoolbeheerder hem na het aanmelden eerst in; tot dan komt die nergens in het beheer, ook niet via de API. Later wisselen van telefoon kan op `/security` (gebruikersmenu › Tweestapslogin).
  - De **platformbeheerder** maakt hem per school verplicht of niet verplicht (menu met drie puntjes op `/organizations`); dat komt in het auditlog. Zonder keuze is hij verplicht op productie en niet op staging. Niet verplicht: wie hem al heeft, houdt hem en kan hem zelf uitzetten. Wie in meer scholen directeur of schoolbeheerder is, moet hem instellen zodra één open school het vraagt.
  - **Onthoud dit toestel 7 dagen**: een vakje bij de code, standaard uit. Op dat toestel is 7 dagen lang alleen het wachtwoord nodig; daarna vraagt Kademe opnieuw een code. Het vervangt nooit het wachtwoord. Een nieuw wachtwoord, uitzetten of terugzetten vergeet alle toestellen. Het vakje werkt ook voor de platformbeheerder.
  - **Telefoon en reservecodes kwijt**: de platformbeheerder kiest op het profiel van die persoon "Tweestapslogin terugzetten…". Alle toestellen worden afgemeld, het komt in het auditlog en de persoon stelt hem opnieuw in.
- Alleen de platformbeheerder kan iemand tot **directeur** benoemen of een directeur een andere rol geven.
- Al zijn acties komen in het auditlog van de betreffende school.
- Alleen de platformbeheerder kan een school **definitief wissen** (sinds v2.0.27), en alleen als ze gearchiveerd is (zie hoofdstuk 2).

### 1.2 Rollen binnen een school
Iemand heeft per school één rol. Dezelfde persoon kan in een andere school een andere rol hebben. De rollen staan in een rangorde: directeur > schoolbeheerder > leraar > leerling. Een hogere rol mag alles wat een lagere rol mag (behalve leren als leerling, zie 1.3).

| Wat | Directeur | Schoolbeheerder | Leraar | Leerling |
| --- | :-: | :-: | :-: | :-: |
| Eigen profiel wijzigen (naam, functie, groep, telefoon) | ✅ | ✅ | ✅ | ❌ |
| Schoolnaam wijzigen (op het dashboard) | ✅ | ❌ | ❌ | ❌ |
| Alle gegevens van de school downloaden | ✅ | ❌ | ❌ | ❌ |
| Leden en hun profiel bekijken | ✅ | ✅ | eigen klassen | alleen zichzelf |
| Leerlingen uitnodigen (één leerling of de hele klas) | ✅ | ✅ | eigen klassen | ❌ |
| Leerlingen toevoegen, importeren, wijzigen, (de)activeren, verwijderen | ✅ | ✅ | ❌ | ❌ |
| Gegevens van een lid downloaden | ✅ | ❌ | ❌ | ❌ |
| Leraren en schoolbeheerders beheren | ✅ | alleen leraren | ❌ | ❌ |
| Klassen bekijken | ✅ | ✅ | eigen klassen | eigen klassen |
| Klassen maken, wijzigen, indelen, archiveren, verwijderen | ✅ | ✅ | ❌ | ❌ |
| Viering en scorebord per klas kiezen | ✅ | ✅ | eigen klassen | ❌ |
| Klasboek bijhouden | ✅ | ✅ | eigen klassen | ❌ |
| Cursussen maken, wijzigen en publiceren | ✅ | ✅ | ✅ | ❌ |
| Quizzen/opdrachten nakijken, voortgang bekijken | ✅ | ✅ | eigen klassen | ❌ |
| Les, module of cursus verwijderen waar leerlingen al aan werkten | ✅ | ✅ | ❌ | ❌ |
| Cursussen toewijzen aan leerling of klas | ✅ | ✅ | eigen klassen | ❌ |
| Klasbadges maken, wijzigen, verwijderen | ✅ | ✅ | ✅ | ❌ |
| Klasbadges uitreiken, intrekken, verlengen | ✅ | ✅ | eigen klassen | ❌ |
| AI-assistent gebruiken (als die aanstaat) | ✅ | ✅ | ✅ | ❌ |
| AI-inhoud goedkeuren | ✅ | ✅ | ❌ | ❌ |
| AI aan- of uitzetten, budget en AI-model zien of instellen | alleen platformbeheerder | | | |
| Rapporten bekijken en downloaden (CSV) | ✅ | ✅ | ❌ | ❌ |
| Auditlog bekijken | ✅ | ❌ | ❌ | ❌ |
| Herstellink voor wachtwoord sturen | ✅ (niet naar directeur) | ✅ (leerling, leraar) | ❌ | ❌ |
| Directeur aanstellen of wijzigen | alleen platformbeheerder | | | |
| Tweestapslogin per school verplichten, of die van een lid terugzetten | alleen platformbeheerder | | | |

Waar een rol iets niet mag, krijgt die rol de knop niet te zien én weigert de server het verzoek.

**Eigen klassen** (sinds v2.0.49, besluit Muhammet 29 december 2026): een leraar werkt alleen met de klassen waar hij zelf in zit en met de leerlingen daarvan. De directeur of schoolbeheerder koppelt hem door hem als lid aan de klas toe te voegen (**Lid toevoegen** op de klas); zit hij in geen klas, dan ziet hij geen klassen en geen leerlingen. Een invaller voegt de school tijdelijk toe. Een gearchiveerde klas telt niet mee. Alles van een andere klas krijgt hetzelfde antwoord als "bestaat niet". Cursussen en klasbadges zelf blijven van de hele school: elke leraar kan ze maken en wijzigen, ook die van een collega. Bron: `src/lib/team-scope.ts`; test: `tests/teacher-scope-postgres.test.ts`.

**Privacy tussen leerlingen** (sinds v1.2.2, #166): een leerling ziet in de ledenlijst van de school alleen zichzelf en kan het profiel van een ander lid niet openen. Een leerling ziet alleen de klassen waar hij zelf in zit. In de lijst van een klas ziet een leerling van klasgenoten alleen de naam, nooit het e-mailadres. Een vaste rolproef (`tests/e2e/role-matrix.spec.ts`) controleert de tabel hierboven per rol. Daarnaast probeert `tests/e2e/pentest-matrix.spec.ts` elke API-route met elke rol, zonder sessie, vanuit een andere school en vanaf een vreemde site (sinds v1.2.11).

**Schoolbeheerder en ander personeel** (sinds v1.2.11): een schoolbeheerder wijzigt, (de)activeert of verwijdert alleen leerlingen en leraren, en daarnaast alleen het eigen profiel. De directeur en andere schoolbeheerders blijven buiten bereik.

**Rapportage** (sinds v1.4.26, #215): bovenaan staan vier cijfers voor deze maand of dit schooljaar (vanaf 1 september): actieve leerlingen (iets afgevinkt, een quiz gemaakt of een taak ingediend), afgeronde lessen (gewone les afgevinkt, taak goedgekeurd of quiz voor het eerst gehaald), de gemiddelde quizscore van alle pogingen en het aantal beloningen (cursusbadges, certificaten en klasbadges). Daaronder de afgeronde lessen per week van de laatste vijf weken. Per cursus tonen we de gemiddelde voortgang en de gemiddelde beste quizscore per leerling en quiz. Alleen actieve leerlingen tellen mee. Downloaden als CSV geeft de cijfers per cursus met dezelfde filters, zonder namen van leerlingen.

### 1.3 Wie komt waar terecht
- Een **leerling** komt na het aanmelden in de leeromgeving (`/learn`).
- Een **leraar, schoolbeheerder of directeur** komt in het beheer (`/admin`). Een leraar ziet het menu Rapportage niet.
- Wie zonder aanmelding een link naar een pagina in de leeromgeving of het beheer opent, komt na het aanmelden op die pagina (sinds v2.0.26). De gewone rechten blijven gelden, en het werkt alleen voor pagina's binnen Kademe.
- Alleen een actief lid met de rol leerling kan cursussen volgen, XP verdienen en op het scorebord staan. Personeel leert dus niet mee.

### 1.4 Rollen wijzigen
- De **directeur** kan een leerling, leraar of schoolbeheerder elke rol geven behalve directeur.
- De **schoolbeheerder** kan alleen leerlingen en leraren wijzigen, en alleen naar leerling of leraar.
- De **leraar** kan geen rollen wijzigen en beheert geen leden.
- Niemand wijzigt zijn eigen rol.
- Een rol hoger dan leerling kan alleen iemand krijgen die zijn account al heeft geactiveerd (een wachtwoord heeft) en actief is.
- Een school houdt altijd minstens één actieve directeur: de laatste directeur kan niet gedeactiveerd of van rol veranderd worden.

## 2. Scholen

- Een school heeft een naam (2 tot 120 tekens). Alleen de directeur en de platformbeheerder kunnen de naam wijzigen (sinds v1.2.13; de schoolbeheerder niet meer). De directeur doet dat onder **Schoolgegevens** op het dashboard (`/admin`); de wijziging komt in het auditlog.
- Een school is **actief**, **inactief** of **gearchiveerd**:
  - Inactief: leden kunnen de school niet meer openen; alleen de platformbeheerder nog wel. Weer activeren kan.
  - Gearchiveerd: niemand kan de school openen, ook de platformbeheerder niet, tot hij haar terugzet. Archiveren vraagt de exacte schoolnaam als bevestiging. In de app heet dit "School verwijderen".
  - **Definitief gewist** (sinds v2.0.27): de platformbeheerder wist een gearchiveerde school na het overtypen van de exacte naam. Alles van de school verdwijnt, ook het auditlog. Accounts van leden die in geen andere school zitten, verdwijnen mee; wie nog in een andere school zit en de platformbeheerder houden hun account. Dit kan niet ongedaan gemaakt worden. In een back-up van de database, als die er is, blijven de gegevens staan tot die back-up vervalt.
- Alle gegevens zijn strikt per school gescheiden. Een verzoek naar gegevens van een andere school krijgt hetzelfde antwoord als "bestaat niet".
- Bron: `src/lib/organization-directory.ts`, `src/lib/platform-admin-access.ts`.

## 3. Accounts, uitnodigingen en aanmelden

- **Er is geen vrije registratie.** Een account ontstaat alleen doordat iemand van de school het aanmaakt (of via een CSV-import) en daarna een uitnodiging stuurt.
- **Lid en rol** (sinds v2.0.44): iedereen in een school is een **lid** en heeft een rol: leerling, leraar, schoolbeheerder of directeur. Het ledenbeheer heet **Leden**. Waar het over leren gaat (klas, cursus, voortgang), heet het lid met die rol gewoon leerling.
- **Lidnummer** (sinds v2.0.44): elk lid krijgt bij het aanmaken vanzelf een lidnummer, uniek binnen de school en oplopend vanaf 1001. Een nummer van een verwijderd lid wordt niet vanzelf opnieuw uitgedeeld. Een school mag een eigen nummer geven, in het CSV-bestand (kolom `employeeNumber`) of op het profiel; maakt ze het veld leeg, dan komt er een nieuw automatisch nummer. Nummers van vóór v2.0.41 zijn gebleven. In de ledenlijst ziet een leraar het nummer van de leerlingen van zijn klassen en van zichzelf, niet dat van collega's. Zijn eigen lidnummer wijzigt een leraar niet.
- Nieuwe leden beginnen altijd met de rol **leerling**. Personeel krijgt daarna een andere rol (zie 1.4).
- CSV-import: maximaal 500 leden per bestand van maximaal 1 MB; alles of niets. In de optionele kolom `class` staat de naam van een **bestaande, niet gearchiveerde** klas (hoofdletters maken niet uit); het lid zit dan meteen in die klas. Bestaat een klas niet, dan wordt er niets geïmporteerd (sinds v1.6.4, #269).
- Het e-mailadres is het inlogadres voor het hele platform en kan niet gewijzigd worden. Hoofdletters maken geen verschil (sinds v2.0.40): Kademe bewaart elk adres in kleine letters.
- Een **uitnodiging** kan alleen voor een actieve leerling zonder wachtwoord. De link is **72 uur** geldig en werkt één keer. Een nieuwe uitnodiging maakt de vorige ongeldig. Deactiveren maakt openstaande uitnodigingen ongeldig.
- **Zelf een nieuwe link vragen**: is de link verlopen of kwijt, dan vraagt de leerling via **Account activeren** op het aanmeldscherm zelf een nieuwe aan. Het scherm zegt altijd hetzelfde, ook als het adres niet bestaat; alleen een actieve leerling zonder wachtwoord in een actieve school krijgt een mail. Afremmen: 1 aanvraag per e-mailadres en 10 per netwerkadres per 5 minuten.
- **Hele klas uitnodigen** (sinds v1.6.4, #269): op de pagina van een klas stuurt de leraar van die klas, een schoolbeheerder of de directeur in één keer een uitnodiging naar elke actieve leerling zonder wachtwoord. Wie al een uitnodiging heeft die nog geldig is, krijgt geen nieuwe. Lukt een mail niet, dan toont het venster voor wie.
- De lijst Leden toont 50 mensen per keer; zoeken en filteren gebeurt altijd in de hele lijst (sinds v1.6.4). Bij een leraar staan alleen hijzelf en de leden van zijn klassen in de lijst.
- Bij het activeren kiest de leerling een wachtwoord van **minstens 12 tekens**. Daarna meldt hij zich gewoon aan.
- Een sessie blijft **7 dagen** geldig na het **laatste bezoek** (sinds v1.6.2, #267): wie Kademe gebruikt, wordt niet midden in een les afgemeld. Uiterlijk **30 dagen** na het aanmelden meld je opnieuw aan.
- Te veel mislukte aanmeldpogingen worden afgeremd: meer dan 10 per account of 150 per netwerkadres binnen 5 minuten geeft een wachttijd van 5 minuten. Alleen **mislukte** pogingen tellen (sinds v1.5.7, #266): een hele klas of school kan tegelijk vanaf hetzelfde netwerk aanmelden.
- **Wachtwoord vergeten** (sinds v1.2.6, #162): via "Wachtwoord vergeten?" op het aanmeldscherm vraagt iemand een herstellink aan. Het scherm zegt altijd hetzelfde, ook als het adres niet bestaat. Alleen wie al een wachtwoord heeft en actief lid is van een actieve school (of de platformbeheerder) krijgt een mail. Afremmen: hoogstens 3 aanvragen per e-mailadres en 10 per netwerkadres per 5 minuten.
- De **herstellink** werkt één keer en is **1 uur** geldig; een nieuwe link maakt de vorige ongeldig. Het nieuwe wachtwoord heeft minstens 12 tekens. Na het wijzigen is de persoon **overal afgemeld** (alle sessies gewist).
- **De school** (schoolbeheerder en directeur) kan bij een actief lid met wachtwoord op het profiel **Herstellink sturen**, handig voor jonge leerlingen. De schoolbeheerder voor leerlingen en leraren, de directeur ook voor schoolbeheerders. Naar een directeur stuurt niemand een herstellink; die gebruikt zelf "Wachtwoord vergeten?". De link gaat altijd naar het e-mailadres van het lid, nooit naar de school.
- Auditlog: "Herstellink voor wachtwoord verstuurd" (door de school) en "Wachtwoord hersteld" (in elke school waar de persoon actief lid is), zonder link of e-mailadres.
- **Deactiveren** van een lid: hij kan de school niet meer openen, maar alles blijft bewaard. Weer activeren herstelt de toegang met de hele leergeschiedenis.
- **Bewaartermijn na deactiveren** (sinds v1.2.7, #170, besluit 15 december 2026): een actief lid houdt al zijn gegevens zolang hij actief is (ook de hele schoolperiode). Is een lid **12 maanden gedeactiveerd**, dan wordt hij automatisch verwijderd zoals bij Verwijderen hieronder (ook het account als het zijn laatste school was). Heractiveren zet de klok stil. Het ledenbeheer toont **30 dagen vooraf** de lijst "Binnenkort automatisch verwijderd" en bij elk inactief lid de datum. Het auditlog krijgt "Automatisch verwijderd (12 maanden inactief)". Leden die vóór v1.2.7 al inactief waren, tellen vanaf hun laatste wijziging.
- **Verwijderen** kan alleen na deactiveren en wist alles van die persoon in deze school (profiel, klassen, voortgang, badges, certificaten). Lidmaatschappen in andere scholen blijven bestaan. Is de persoon daarna **in geen enkele school meer lid**, dan wordt ook het account zelf gewist (e-mailadres, wachtwoord, sessies, uitnodigingen): het recht op vergetelheid (sinds v1.2.5, #169). Het account van de platformbeheerder blijft altijd. In het auditlog en bij meldingen blijft alleen een anonieme verwijzing.
- Profielvelden per school: naam, functie, groep, telefoon, lidnummer (uniek binnen de school). Een leerling wijzigt daar zelf niets van; dat doet de schoolbeheerder of directeur (sinds v2.0.49). Een leraar wijzigt zijn eigen naam, functie, groep en telefoon. Het lidnummer wijzigen alleen schoolbeheerder en directeur. Profielfoto maximaal 2 MB.

## 4. Klassen

- Een klas hoort bij één school. De naam (2 tot 120 tekens) is uniek binnen de school; een beschrijving mag tot 500 tekens.
- Een leerling kan in nul, één of meer klassen zitten. Alleen actieve leerlingen kunnen worden toegevoegd.
- Schoolbeheerder en directeur maken klassen en delen leerlingen en leraren in (sinds v2.0.49; daarvoor ook een leraar). Een leraar ziet alleen zijn eigen klassen (zie 1.2). Een klas verwijderen wist alleen de indeling, niet de leerlingen.
- **Viering** (sinds v1.4.10): elke klas heeft een standaard **rustig** (geen viering) of **feest** (een korte viering als een leerling een beloning behaalt; nooit met "minder beweging" van het toestel). Nieuwe klassen staan op rustig. De directeur, de schoolbeheerder of de leraar van de klas (sinds v2.0.49) kiest dit op het klasdetail (pagina Klassen, dan de klas openen) en het komt in het auditlog als klas gewijzigd. Een leerling kan op zijn profiel zelf rustig of feest kiezen, of de klas volgen; zit hij in meer klassen met een verschillende standaard, dan geldt rustig.
- **Archiveren** (sinds v1.4.20, #215): schoolbeheerder en directeur (sinds v2.0.49 niet meer de leraar) kunnen een klas archiveren, bijvoorbeeld aan het eind van het schooljaar. Een gearchiveerde klas verdwijnt uit de lijst Klassen (ze staat onder "Gearchiveerd" en kan worden teruggezet), uit het klasboek, uit de keuzelijsten bij klasbadges en cursus toewijzen, uit de kop van het leerlingprofiel en uit het scorebord, en telt niet mee voor de viering. Er komen geen nieuwe leerlingen, lessen of cursussen meer bij. De indeling, de lessen en aanwezigheid in het klasboek, de cursustoewijzingen en alle XP blijven bewaard. Archiveren en terugzetten komen in het auditlog. Verwijderen blijft mogelijk zoals hieronder.
- Een klas verwijderen kan alleen een **schoolbeheerder of de directeur**. Staat er in het **klasboek** al aanwezigheid (zie 14b), dan verdwijnen de lessen en aanwezigheid mee.

## 5. Cursussen, lessen, quizzen en opdrachten

### 5.1 Cursus en publiceren
- Een cursus bestaat uit modules met lessen en is eerst een **concept**.
- Publiceren kan alleen als: er minstens één module is, elke module minstens één les heeft, elke les inhoud heeft (tekst, of een geldige https-link/bestand) en elke quizles minstens één vraag heeft.
- **Tekstles met opmaak** (sinds v2.0.18): de leraar maakt de tekst op met koppen, vet, cursief, drie kleuren, lijsten, centreren, een kader, https-links en afbeeldingen. Een afbeelding krijgt een beschrijving, of de leraar kiest "Alleen versiering". Kademe verkleint ze tot hoogstens 1600 pixels en haalt locatie en toestelgegevens weg; hoogstens 30 per les. Wie de les mag openen, mag ook de afbeeldingen zien. Een afbeelding die niet meer in de tekst staat, wordt bij het opslaan gewist. Oude tekstlessen blijven zoals ze zijn. De AI leest alleen de tekst en de beschrijvingen, niet de afbeeldingen zelf. Een opdracht heeft gewone tekst zonder opmaak.
- Een cursus met **AI-inhoud** kan pas gepubliceerd worden als een schoolbeheerder of de directeur die inhoud heeft goedgekeurd. Nieuwe AI-inhoud zet de goedkeuring terug.
- Bij een gepubliceerde cursus ligt de opbouw vast. Een leraar kan wel **fouten verbeteren** (sinds v2.0.21): titel en beschrijving van de cursus en de modules, de titel van elke les, en de tekst en afbeeldingen van een tekstles. Leerlingen zien dat meteen; voortgang en punten veranderen niet. Een tekstles leegmaken kan niet. Lessen of modules toevoegen, verplaatsen of verwijderen, het soort les, bestanden, links, quizvragen en opdrachten wijzigen kan alleen als de cursus terug op concept staat.
- Een gepubliceerde cursus kan niet verwijderd worden; eerst terug naar concept.
- Een cursus verwijder je onderaan het tabblad **Instellingen** (blok "Cursus verwijderen"); er is geen apart tabblad meer.

- **Cursus uit een bestand laden** (sinds v2.0.13): op **Nieuwe cursus** kiest het personeel een cursusbestand (.json, tot 2 MB) met modules, lessen, quizzen, toetsen, examens en opdrachten. Er komt altijd een nieuwe **conceptcursus**; een bestaande cursus verandert nooit. Dezelfde grenzen gelden als in de gewone bouwers. Klopt één onderdeel niet, dan wordt er niets aangemaakt en noemt de melding dat onderdeel. Zegt het bestand dat de inhoud met AI is gemaakt, dan geldt de goedkeuring hierboven. Afbeeldingen en andere bestanden zitten niet in het cursusbestand; die voeg je daarna toe in de bouwer. Uitleg: `docs/course-import.md`.

### 5.1a Verwijderen en leerhistoriek (#66)
- **Leerhistoriek** = afgeronde lessen, ingeleverde opdrachten (met beoordeling), quizpogingen, inschrijvingen en uitgereikte badges of certificaten. XP wordt daaruit berekend.
- Een les, module of cursus **zonder** leerhistoriek verwijdert een leraar gewoon.
- **Met** leerhistoriek mogen alleen de directeur, de schoolbeheerder en de platformbeheerder verwijderen. Eerst verschijnt een waarschuwing met wat er verloren gaat (aantal leerlingen, afgeronde lessen, opdrachten, quizpogingen, inschrijvingen, bewijzen). Een leraar ziet alleen die uitleg.
- Een **quizles waar leerlingen al pogingen voor deden**, kan niet meer van soort veranderen (sinds v2.0.16), want dan zouden de quiz en alle pogingen verdwijnen. Maak een nieuwe les, of verwijder de quizles met de waarschuwing hierboven.
- Bij een **cursus** volgt een tweede bevestiging: de cursusnaam precies overtypen.
- Na bevestigen verdwijnt alles echt, ook de XP die ermee verdiend is. Dit komt in het auditlog.
- Een **nieuwe les** in een cursus die een leerling al had afgerond, maakt de cursus weer onvolledig; een behaald certificaat of badge blijft.

### 5.2 Wie ziet een cursus
Een leerling ziet alleen gepubliceerde cursussen van zijn eigen school die:
- aan hem persoonlijk zijn toegewezen, of
- aan een klas waarin hij zit zijn toegewezen, of
- waarvoor hij zich zelf heeft ingeschreven via het **cursusaanbod** (alleen cursussen die het personeel in het aanbod heeft gezet).

### 5.3 Lessen
- Soorten: tekst, video, PDF/document, afbeelding, link, quiz en opdracht.
- Bestandsgrootte: afbeelding tot 5 MB (jpg, png, webp), video tot 20 MB (mp4, webm), document tot 10 MB (pdf, doc, docx). Bestanden staan in de database.
- **PDF lezen in Kademe** (sinds v2.0.20): "Document bekijken" opent de PDF in een venster boven de les, met alle bladzijden onder elkaar en knoppen voor groter en kleiner. Een Word-bestand kan een leerling alleen downloaden.
- **PDF downloaden** (sinds v2.0.20): de leraar kiest per PDF met de schakelaar "Leerlingen mogen downloaden", ook als de cursus gepubliceerd is. Standaard staat hij aan. Staat hij uit, dan ziet de leerling geen downloadknop en weigert Kademe de download. De leraar kan altijd downloaden. Een leerling kan wel nog schermafbeeldingen maken; helemaal tegen kopiëren beschermen kan niet.
- **Video uploaden staat uit tijdens de pilot** (sinds v1.5.3, #262, besluit Muhammet 22 december 2026), voor alle scholen: een leraar plakt een link naar de video, bijvoorbeeld een verborgen video op YouTube. Video's die al geüpload waren, blijven werken en kunnen verwijderd worden. Weer aanzetten: `VIDEO_UPLOAD_ENABLED` in `src/lib/lesson-upload-core.ts`.
- Een gewone les is afgerond als de leerling haar als afgerond markeert. Een **quizles** is afgerond als de leerling ervoor slaagt. Een **opdrachtles** is afgerond als de leraar de opdracht goedkeurt.
- Elke les heeft een eigen scherm (`/learn/courses/<cursus>/lessons/<les>`, quiz en opdracht hun eigen adres). "Les afronden en verder" markeert de les als afgerond en opent de volgende les; de cursuspagina toont één knop naar de eerste les die nog niet klaar is. Een les die wacht op de leraar (ingeleverde opdracht, open vraag) telt nog niet als klaar.

### 5.4 Quiz, toets, examen en kruiswoordraadsel
- **Quiz**: oefent één les, tot 20 vragen, slaaggrens optioneel.
- **Toets**: meerdere lessen of de hele cursus, tot 20 vragen, slaaggrens verplicht.
- **Examen**: zoals een toets maar tot 40 vragen, slaaggrens verplicht.
- **Kruiswoordraadsel**: 3 tot 30 woorden (2 tot 20 letters) met omschrijving; het platform bouwt het rooster. Elk goed woord is een punt.
- Vraagsoorten: één antwoord, meerdere antwoorden, juist/onwaar (2 tot 6 opties) en open vraag.
- Het aantal pogingen kan beperkt worden (1 tot 10); zonder grens is het onbeperkt.
- Geslaagd = score ≥ slaaggrens (zonder slaaggrens telt elke poging). Er wordt exact gerekend, zodat afronden nooit laat slagen.
- Wijzigt de leraar de slaaggrens, dan geldt de **nieuwe grens voor alle pogingen**, ook eerdere (#66). Al uitgereikte badges en certificaten blijven.
- Een poging met **open vragen** telt pas mee nadat een leraar die heeft nagekeken.
- Elke poging bewaart een **kopie van de vragen** zoals de leerling ze zag (#66). Wijzigt de leraar de quiz later, dan kijkt de leraar nog na op de oorspronkelijke vraag. Pogingen van vóór v1.0.26 kregen de vragen zoals ze toen in de quiz stonden.
- De leerling ziet nooit de juiste antwoorden vooraf.
- **Na een poging** (sinds v1.4.14) ziet de leerling per vraag zijn eigen antwoord en of het goed of fout was. Het **juiste antwoord** ziet hij pas als er **geen poging meer over** is (beperkt aantal pogingen, alle gebruikt). Met pogingen over, of zonder grens, blijft het juiste antwoord verborgen, zodat de leerling het zelf opnieuw kan proberen. Een kruiswoordraadsel toont geen overzicht per woord.
- De leerling maakt een quiz **één vraag per scherm** ("Vraag 3 van 8"), na een startscherm met het aantal vragen, de slaaggrens en de poging (met een waarschuwing bij de laatste poging).
- **Antwoorden bewaren** (sinds v1.6.2, #267): de antwoorden van een lopende poging blijven in het tabblad van de leerling staan bij verversen, wegvallen van internet of opnieuw aanmelden, tot hij indient of het tabblad sluit. Een andere leerling op dezelfde computer ziet ze niet. Wijzigt de leraar de vragen, dan vervallen ze. Opnieuw indienen na een verbroken verbinding telt niet dubbel.
- **Foutscherm** (sinds v1.6.2): gaat een pagina stuk, dan leest de gebruiker in NL of TR dat het niet aan hem ligt, met een knop om opnieuw te proberen en een foutcode voor een melding.

### 5.5 Opdrachten
- De leerling levert een tekst in (tot 10.000 tekens).
- De leraar keurt goed of stuurt terug. **Terugsturen vereist feedback**; feedback mag tot 2.000 tekens.
- **Nakijken** (sinds v1.4.13, `/admin/nakijken`): leraar, schoolbeheerder en directeur zien alle opdrachten en quizzen met open vragen van actieve leerlingen die op een leraar wachten (een leraar alleen van zijn eigen klassen, zie 1.2), oudste eerst, met een teller bij Nakijken in de zijbalk. Opdrachten worden daar meteen goedgekeurd of teruggestuurd (met snelle feedbackzinnen in de taal die de leraar koos; de leerling krijgt de zin in die taal); een quiz met open vragen opent de pagina van die quiz. Te beoordelen toont de 50 die het langst wachten; met **Meer tonen** komen er telkens 50 bij, tot 500 (sinds v2.0.46). De tabbladen Goedgekeurd en Teruggestuurd tonen de laatste 30.
- Het **dashboard** van het personeel begint met **Vandaag** (lessen van vandaag in het klasboek, met "Aanwezigheid opnemen") en **Te doen**: inzendingen nakijken, klasbadges verlengen (zelfde venster als "Te controleren") en cursussen in concept.

## 6. XP en levels

- XP wordt altijd opnieuw berekend uit de voortgang en nooit als saldo opgeslagen. Wijzigt een regel, dan geldt die meteen ook voor oude voortgang.
- XP per activiteit:

| Activiteit | XP |
| --- | --: |
| Les afgerond (tekst/media) | 10 |
| Goed antwoord in een quiz (alleen de beste poging per quiz telt) | 2 per goed antwoord |
| Opdracht goedgekeurd (één keer per les) | 20 |
| Cursusbadge behaald | 50 |
| Certificaat behaald | 100 |
| Klasbadge brons / zilver / goud | 15 / 40 / 100 |
| Klasboek: aanwezig / te laat in een les (op de lesdag; afwezig geeft niets) | 5 / 3 |
| Trofee brons / zilver / goud / platina | 15 / 40 / 100 / 300 |

- Er zijn **99 levels**. Level 2 kost 7 XP; elke volgende stap kost ongeveer 4,5% meer. Level 99 vraagt ongeveer 10.900 XP (circa drie schooljaren).
- Elke 10 levels hoort een rangnaam: Starter (1–9), Verkenner, Doorzetter, Kenner, Vakkundige, Expert, Meester, Grootmeester, Kampioen, Legende (90–99).
- **Mijn cursussen** (sinds v1.4.12) toont bovenaan het level, de XP van deze week (maandag tot zondag, tijd van Brussel) en het aantal **weken op rij** waarin de leerling iets deed (les, quiz of opdracht). Is deze week nog leeg, dan telt de reeks tot vorige week; een hele week zonder activiteit zet de reeks op 0. Een nul staat grijs, nooit rood.
- "Ga verder" op Mijn cursussen is de eerste cursus die bezig is en niet op de leraar wacht, anders de eerste nieuwe cursus. Staat het klasboek aan, dan toont de kaart "Deze week in de klas" de volgende les en per klas het **huiswerk van de laatste les**. Dat huiswerk blijft staan tot en met de dag van de volgende les van die klas (hoogstens 28 dagen); huiswerk bij een les die nog moet komen, staat er nog niet (sinds v2.0.17).
- **Scorebord** (sinds v1.4.10): alleen binnen de **eigen klas**, alleen actieve leerlingen met XP. Zit een leerling in meer klassen, dan is er een scorebord per klas; zonder klas is er geen scorebord. Keuze tussen "deze week", "deze maand" (kalendermaand, Brusselse tijd) en "altijd"; top 10 plus je eigen plaats als je buiten de top valt. Gelijke XP deelt een plaats. Sinds v1.4.16 (#213) staat **"deze week" standaard** aan, zodat iedereen elke week opnieuw kans maakt; de top 3 staat op een podium, de eigen rij toont hoeveel XP er nodig is voor de plaats erboven, en de kaart **"Jouw week"** toont alleen de eigen XP van deze week per bron (lessen, quizzen, opdrachten, klasboek, badges, trofeeën). Het scorebord toont nooit de onderste plaatsen apart.
- **Aanwezigheid telt niet op het scorebord** (sinds v1.5.1, #260, besluit Muhammet 22 december 2026): de XP voor aanwezig en te laat en de XP van de vier klasboektrofeeën (Present, Trouwe leerling, Altijd paraat, Een jaar lang present) tellen wel voor XP en level, maar niet voor de plaats. Zo zakt een zieke leerling niet. Het scorebord zegt dat erbij als de school het klasboek heeft, en "Jouw week" toont hoeveel van de eigen XP meetelt.
- Het scorebord staat **standaard aan** (bevestigd door Muhammet op 22 december 2026).
- De **directeur, de schoolbeheerder** (en de platformbeheerder) **of de leraar van de klas** (sinds v2.0.49) kan het scorebord ook **per klas** uitzetten (klasdetail, sinds v1.4.20); staat het voor alle klassen van een leerling uit, dan ziet hij dezelfde melding als wanneer het voor de school uit staat.
- De **directeur of schoolbeheerder** (en de platformbeheerder) kan het scorebord voor de **hele school uitzetten** (pagina Klassen). Leerlingen zien dan een melding dat het uit staat; XP, levels en trofeeën blijven gewoon op hun profiel. Aan- en uitzetten komt in het auditlog.
- Een week loopt van maandag tot en met zondag (Brusselse tijd). **Weekends tellen mee**, omdat de school ook in het weekend lesgeeft.
- Bron: `src/lib/learner-xp-core.ts`.

## 7. Trofeeën

- Trofeeën werken zoals bij een spelconsole: brons, zilver, goud en platina. Ze worden afgeleid uit de voortgang (geen aparte tabel).
- **Trofeeënkast** (sinds v1.4.15, #212): het eigen profiel toont alle trofeeën per graad, ook de niet behaalde (met slot), zodat een leerling ziet wat er nog te halen valt; een tik geeft de uitleg. Het profiel van een klasgenoot toont alleen de behaalde trofeeën (en alleen als die leerling ze deelt, zie 8), met de klas en de school in de kop, nooit e-mailadres of andere gegevens.
- **Klasboektrofeeën** (sinds v1.3.4) tellen en verschijnen alleen als de school het klasboek heeft, of als de leerling al aanwezigheid heeft (ook nadat het klasboek uitging).
- Lijst (aanpassen in `trophyCatalog` in `src/lib/learner-trophy-core.ts`):

| Trofee | Graad | Voorwaarde |
| --- | --- | --- |
| Eerste stap | Brons | Eerste les afgerond |
| Quizstarter | Brons | Eerste quiz ingediend |
| Aan de slag | Brons | Eerste opdracht goedgekeurd |
| Eerste badge | Brons | Eerste badge of certificaat |
| Dat ben ik | Brons | Profielfoto ingesteld |
| Op dreef | Brons | 3 weken op rij geleerd |
| Leesrat | Zilver | 50 lessen afgerond |
| Foutloos | Zilver | 100% op een quiz bij de eerste poging |
| Herkansing | Zilver | Geslaagd na een eerdere mislukte poging |
| Gediplomeerd | Zilver | Eerste certificaat |
| Doorzetter | Zilver | 8 weken op rij geleerd |
| Verzamelaar | Zilver | 5 badges of certificaten |
| Boekenwurm | Goud | 200 lessen afgerond |
| Perfectionist | Goud | 10 keer 100% bij de eerste poging |
| Onstuitbaar | Goud | 20 weken op rij geleerd |
| Gouden standaard | Goud | 5 cursusbadges of certificaten op niveau goud |
| Halverwege de top | Goud | Level 50 bereikt (gerekend zonder trofee-XP) |
| Present | Brons | 10 lessen aanwezig in het klasboek (te laat telt mee) |
| Trouwe leerling | Zilver | 10 lessen op rij aanwezig |
| Altijd paraat | Goud | 30 lessen op rij aanwezig |
| Meester van het platform | Platina | Alle trofeeën van brons, zilver en goud die voor de leerling gelden (met klasboek dus ook de drie klasboektrofeeën) |
| Een jaar lang present | Platina | Een jaar lang elke les aanwezig, met hoogstens 6 gewettigde afwezigheden: van de eerste les van de reeks tot een les minstens 365 dagen later (klasboek) |

- "Geleerd in een week" = een les afgerond, een quiz ingediend of een opdracht ingeleverd in die week.
- **Reeksen in het klasboek** (in lesvolgorde, over alle klassen van de leerling): aanwezig en te laat tellen als "in de les geweest". Bij **Trouwe leerling** en **Altijd paraat** breekt een **ongewettigde** afwezigheid de reeks; een **gewettigde** afwezigheid telt niet mee maar breekt ook niet. Bij **Een jaar lang present** breekt een ongewettigde afwezigheid de reeks meteen; binnen het jaar zijn **hoogstens 6 gewettigde** afwezigheden toegestaan (sinds v1.5.2, #261, besluit Muhammet 22 december 2026; daarvoor brak elke afwezigheid de reeks). Bij de 7de schuift het begin van het jaar op naar de eerste les na de oudste gewettigde afwezigheid, zodat de leerling niet helemaal opnieuw begint. Een jaar is 365 dagen vanaf de eerste les van de reeks, geen schooljaar. "Meester van het platform" vraagt "Een jaar lang present" niet. Zet een school het klasboek aan, dan gelden de drie klasboektrofeeën ook voor "Meester van het platform": wie die platina al had, verliest hem (en zijn XP) tot de klasboektrofeeën behaald zijn. Een jaar telt in kalenderdagen tussen de lesdagen. Geplande lessen (na vandaag) tellen nooit mee.

## 8. Cursusbadges en certificaten

- Per cursus kiest het personeel: geen beloning, een **badge** of een **certificaat**.
- De leerling krijgt de beloning automatisch zodra **alle lessen** van de gepubliceerde cursus zijn afgerond (quizzen geslaagd, opdrachten goedgekeurd). Eén keer per cursus.
- Op het moment van uitreiken worden cursustitel, schoolnaam en naam van de leerling vastgelegd; latere naamswijzigingen veranderen een behaald certificaat niet.
- Een uitgereikte badge of certificaat blijft **altijd geldig**, wat er later ook aan de cursus verandert. Alleen wie de hele cursus definitief verwijdert (zie 5.1a), wist ook de bewijzen.
- **Niveau** (alleen als de cursus quizzen heeft): gemiddelde van de beste score per quiz in de cursus. Goud vanaf 90%, zilver vanaf 75%, anders brons. Er is geen platina voor een cursusbadge.
- **Wat klasgenoten zien** (sinds v1.5.6, #265): het profiel van een leerling opent alleen voor wie samen met hem in een actieve klas zit; andere leerlingen van de school krijgen "niet gevonden". Klasgenoten zien naam, gedeelde klas, school en level. **Trofeeën, klasbadges, cursusbadges en certificaten** zien ze alleen als de leerling dat zelf aanzet op zijn profiel ("Mijn beloningen tonen aan mijn klas", **standaard uit**). De **notitie van de leraar** bij een klasbadge zien klasgenoten nooit. Het personeel ziet altijd alles.

## 9. Klasbadges

- Leraar, schoolbeheerder en directeur maken eigen badges voor prestaties in de klas (bijvoorbeeld een dua of surah uit het hoofd): naam in NL (verplicht, tot 60 tekens) en TR, beschrijving tot 300 tekens, een icoon en een graad brons/zilver/goud. Menu Klasbadges (`/admin/badges`).
- De badges zijn van de hele school; een leraar reikt ze alleen uit aan leerlingen van zijn eigen klassen, en ziet, verlengt of trekt alleen daar uitreikingen in (zie 1.2). Het aantal leerlingen in de badgelijst telt wel de hele school.
- Uitreiken gebeurt per klas aan één of meer leerlingen (tot 200 tegelijk), met een optionele notitie (tot 200 tekens). Dubbel uitreiken van een geldige badge gebeurt niet.
- De leerling ziet de badge op zijn profiel en krijgt XP (15/40/100). **Intrekken** haalt de XP weer weg. Een badge die ooit is uitgereikt, kan niet meer verwijderd worden, ook niet als ze is ingetrokken.
- **Geldigheid**: een badge kan altijd gelden of een geldigheid hebben van 1 tot 60 maanden (standaard 12) na de laatste goedkeuring.
  - Vanaf **30 dagen** voor het einde staat de leerling bij **Te controleren**. De leraar keurt opnieuw goed (de termijn begint opnieuw) of kiest **niet verlengen**.
  - Zonder nieuwe goedkeuring **verloopt** de badge: de leerling ziet hem grijs als verlopen en **houdt de XP**.
  - Opnieuw uitreiken of goedkeuren maakt een verlopen badge weer geldig.
- Bron: `src/lib/class-badge-core.ts`.

## 10. AI-cursusassistent

- Vaste regel: alles wat de AI maakt, moet ook **handmatig** kunnen. De AI is een extra knop, nooit de enige weg.
- De AI staat per school standaard **uit**. Alleen de **platformbeheerder** zet hem per school aan of uit (open de school en ga naar AI-assistent, `/admin/ai`) en stelt een maandbudget in dollar (tot $ 10.000, standaard 0) en een daglimiet per persoon (tot 500, standaard 20) in (sinds v1.4.34, besluit Muhammet 22 december 2026). Sinds v1.6.0 kiest hij per school ook het **AI-model** (Snel en zuinig, Standaard of Sterkst); zonder keuze geldt het standaardmodel van de server.
- **De school ziet het budget, het bedrag en het AI-model nooit**, ook de directeur niet: niet op de pagina, niet via de API en niet in het auditlog. Leraren, schoolbeheerders en de directeur zien op de AI-pagina de uitleg, of de AI aan of uit staat en, als hij aan staat, het **gebruik van deze maand als percentage** van de gebruikslimiet van de school (sinds v1.6.0, goedgekeurde mockup AI-werkplek 22 december 2026). Het percentage is afgerond naar beneden en staat op 100 % als er niets meer gemaakt kan worden; vlak daarvoor kan een groot voorstel al geweigerd worden terwijl een kleiner nog lukt.
- Het **maandbudget is een harde grens** (sinds v2.0.48, besluit Muhammet 29 december 2026). Voor elke aanvraag berekent het platform de hoogst mogelijke kost en houdt die meteen apart. Past die kost niet meer in het budget, dan start de aanvraag niet. Is het voorstel klaar, dan komt de echte kost in de plaats. Blijft de echte kost onbekend, bijvoorbeeld omdat de verbinding wegviel, dan blijft de hoogst mogelijke kost staan. De leraar leest alleen dat het voorstel te groot is voor wat er deze maand nog over is. De maand loopt van de eerste tot de laatste dag in UTC-tijd.
- Een **mislukte poging** (storing, weigering of onbruikbaar antwoord van de AI) telt mee voor de gebruikslimiet van de school als ze geld kostte (sinds v2.0.48), maar nooit voor de daglimiet per persoon.
- **Eerder gemaakt** (sinds v1.6.0): elk AI-voorstel blijft bewaard met wie het maakte, wanneer en wat ermee gebeurde (nog nakijken, toegevoegd, cursus in concept, weggegooid). Een leraar ziet alleen de eigen voorstellen; de schoolbeheerder en de directeur zien alle voorstellen van de school. Kosten, tokens of het model staan er nooit bij. Een voorstel dat nog wacht, kan de maker (of de schoolbeheerder of directeur) weggooien; de inhoud verdwijnt dan meteen. Een voorstel dat niet is toegevoegd, verdwijnt na **30 dagen** uit de lijst en `pnpm db:retention-cleanup` wist dan de inhoud; de logregel blijft tot het AI-logboek na 1 jaar wordt gewist. Toegevoegde voorstellen blijven in de lijst staan.
- **AI-werkplek** (sinds v1.6.1): de pagina AI-assistent heeft de onderdelen **Maken** en **Eerder gemaakt**; alleen de platformbeheerder ziet daarnaast **Instellingen**. Bij Maken kies je wat je wilt maken (quiz, opdracht, toets of examen, kruiswoord of cursusopzet), de conceptcursus, de quiz- of opdrachtles waar het voorstel in komt en de lessen waaruit de AI leest. Alleen cursussen in concept met een les om te lezen en een les om te vullen staan in de lijst. Staat de AI uit of is de limiet bereikt, dan zegt de pagina dat en wijst ze naar de gewone bouwers.
- In de quiz- en opdrachtbouwer van een conceptcursus staat, als de AI aan staat, de knop **Met de AI-assistent**: die opent de werkplek met deze cursus, les en soort al gekozen (sinds v1.6.5).
- Een voorstel wordt **nagekeken in de gewone bouwer** van die les (quizbouwer, opdrachtbouwer of nieuwe cursus), met bovenaan "Voorstel van de AI nakijken". Pas als de leraar opslaat, komt het als concept in de les en staat het voorstel op toegevoegd; met Weggooien verdwijnt het. Een voorstel van een collega opent alleen voor de schoolbeheerder en de directeur.
- Leraren, schoolbeheerders en de directeur kunnen met de AI een quiz, toets, examen, kruiswoordraadsel, opdracht of cursusopzet laten voorstellen. Bronnen zijn lessen van de cursus (quiz/opdracht tot 5 lessen, toets/examen tot 30 lessen of de hele cursus) of een PDF.
- De AI maakt altijd een **concept**. De leraar controleert en past het zelf toe; niets gaat automatisch naar leerlingen.
- Er gaan **nooit leerlinggegevens** (namen, antwoorden, scores) naar de AI.
- Is het maandbudget op of de daglimiet bereikt, dan weigert het platform nieuwe aanvragen. Bij een leeg budget leest de leraar alleen dat de AI-assistent deze maand niet meer beschikbaar is, zonder het woord budget.
- Een cursus met AI-inhoud moet worden goedgekeurd door een schoolbeheerder of de directeur voordat hij gepubliceerd kan worden (zie 5.1).

## 11. Auditlog

- Belangrijke acties worden per school vastgelegd: wie, wat, wanneer en op welk item. Gelogd worden onder andere: leerlingen aanmaken, wijzigen, (de)activeren, verwijderen en importeren; rolwijzigingen; klassen en klasindeling; uitnodigingen versturen en activeren; cursustoewijzingen; school aanmaken, hernoemen, (de)activeren, archiveren en terugzetten; klasbadges maken, wijzigen, verwijderen, uitreiken, intrekken, verlengen en niet verlengen; een les, module of cursus met leerhistoriek definitief verwijderen; het scorebord van de school aan- of uitzetten; alle gegevens van de school downloaden; een klas archiveren of terugzetten (het scorebord of de viering van één klas wijzigen komt in het log als klas gewijzigd).
- Wachtwoorden, uitnodigingslinks en e-mailadressen komen nooit in het auditlog.
- Ook acties van de platformbeheerder worden gelogd.
- **Bekijken**: alleen de **directeur** en de platformbeheerder zien het log, onder Auditlog (`/admin/audit`), met een filter per actie. Schoolbeheerders en leraren zien het niet.
- **Bewaartermijn: 1 jaar (365 dagen, één schooljaar)**, gekozen op 12 december 2026. De opdracht `pnpm db:audit-cleanup` **wist oudere regels definitief** voor alle scholen; er blijft geen archief of kopie over. Met `--dry-run` telt hij alleen. De termijn kan met `AUDIT_RETENTION_DAYS` tussen 30 en 3650 dagen worden ingesteld; een ongeldige waarde stopt het opruimen.
- Het opruimen moet dagelijks automatisch draaien via een geplande taak op Railway. Die is nog niet ingesteld en gebeurt alleen met toestemming van Muhammet. Tot dan wordt er niets gewist.
- Wordt een school verwijderd, dan verdwijnt haar log mee.
- Het AI-logboek (wie genereerde wat, tokens en kosten) wordt na **1 jaar** gewist door `pnpm db:retention-cleanup` (#170). De inhoud van een AI-voorstel dat niet werd toegevoegd, wist dezelfde opdracht al na 30 dagen (sinds v1.6.0).

## 12. E-mail

- Het platform verstuurt **uitnodigingsmails** en **herstelmails** (wachtwoord vergeten), via Brevo met afzendernaam "Kademe". Zonder e-mailinstellingen weigert het uitnodigen of herstellen, zonder dat er een link wordt gemaakt.
- De **uitnodigingsmail** noemt de school, de naam van de leerling en de stappen: link openen, wachtwoord kiezen, aanmelden met dit e-mailadres. Hij is ook geschreven voor een ouder die hem voor een kind ontvangt. In het onderwerp staat alleen de school, nooit de naam van de leerling.
- **Taal van de mail** (sinds v2.0.5): de mail volgt de taal van de app. Wie zelf een link aanvraagt (wachtwoord vergeten of eerste keer aanmelden), krijgt de mail alleen in de taal waarin die op dat moment Kademe gebruikt. Verstuurt de school de uitnodiging of herstellink, dan is de taal van de ontvanger niet bekend: de mail bevat dan beide talen, met de taal van de verzender eerst.
- **Demo-aanvragen** van de website (sinds v2.0.6) gaan als mail naar `DEMO_REQUEST_EMAIL` en worden niet in het platform bewaard. Beantwoorden gaat rechtstreeks naar de aanvrager; die krijgt zelf geen automatische mail. Per 5 minuten: hoogstens 5 per netwerk, 2 per e-mailadres en 30 in totaal. Zonder instellingen staat dit uit.
- De uitnodigings- en herstellink staan alleen in de mail en zijn nooit zichtbaar in het beheer.
- Er gaat geen live e-mail of deploy de deur uit zonder uitdrukkelijke toestemming van Muhammet.

## 12a. Monitoring en support

- **Gezondheidscontrole**: `/api/health` zegt zonder inloggen of de app en de database werken (200 = in orde, 503 = database onbereikbaar of trager dan 3 seconden). Het antwoord bevat alleen status, versie en tijdstip, nooit foutdetails of instellingen. Zie `docs/monitoring.md`.
- **Supportcontact**: staat `SUPPORT_EMAIL` ingesteld, dan zien leraren, schoolbeheerders en de directeur onderaan de beheerzijbalk "Hulp nodig? Mail support". Zonder geldige waarde is er geen link. Op productie is dat support@kademe.online. Nieuwe meldingen gaan naar hetzelfde adres (zie 14a).
- Verantwoordelijke voor technische meldingen: Muhammet (kanaal e-mail). Een losse cursusvraag is een supportmelding; bij herhaling voor meerdere gebruikers of een bevestigde fout wordt het een technisch incident.
- De Railway-healthcheck op `/api/health` en een uptime-monitor met e-mail zijn nog niet gedaan; dat gebeurt alleen met toestemming van Muhammet.

## 12b. Privacy en cookies (#167)

- De **privacy- en cookieverklaring** staat openbaar op `/privacy` (NL en TR), zonder aanmelden. Er staat een link op het aanmeldscherm en in het gebruikersmenu van elke rol.
- De **school** is verwerkingsverantwoordelijke, **Kademe** is verwerker. Vragen over inzage, verbeteren of verwijderen gaan naar de school (of naar `SUPPORT_EMAIL` als dat is ingesteld). Klachten: de Belgische Gegevensbeschermingsautoriteit.
- **Privacyverklaring bevestigen** (sinds v1.4.8, #228): na het aanmelden ziet iedereen (leerling, leraar, schoolbeheerder, directeur en platformbeheerder) eerst de privacyverklaring op `/privacy/accept`, met onderaan het vinkje "Ik heb de privacyverklaring gelezen" en de knop **Akkoord en verder**. Zonder vinkje gaat het niet verder; wie niet akkoord gaat, kan alleen uitloggen. Tot de bevestiging stuurt elke pagina van de leeromgeving en het beheer terug naar dat scherm.
  - Kademe bewaart per gebruiker welke versie (de datum van de verklaring) bevestigd is en wanneer. Dat staat ook in de download van je eigen gegevens.
  - Elke wijziging aan de verklaring krijgt een nieuwe datum (`PRIVACY_VERSION` in `src/lib/privacy-consent-core.ts`); daarna vraagt Kademe iedereen opnieuw. Alleen de huidige versie kan bevestigd worden.
  - **Geen "akkoord door gebruik"**: stilzwijgend instemmen door het platform te gebruiken is onder de AVG geen geldige toestemming (Hof van Justitie, Planet49). Daarom een uitdrukkelijk vinkje.
  - De rechtsgrond om leerlinggegevens te verwerken blijft **onderwijs** (inschrijving bij de school of taak van algemeen belang), niet de bevestiging. De bevestiging legt vast dat de gebruiker geïnformeerd is. Voor iets extra's waarvoor wel toestemming nodig is (bijvoorbeeld een profielfoto) beslist een leerling vanaf 13 jaar zelf, jonger via de ouders en de school.
- Kademe gebruikt **alleen noodzakelijke cookies** (sessie, onthouden toestel bij de tweestapslogin, gekozen school, taal, kleur, licht/donker) en vraagt daarom geen toestemming. Komt er ooit een cookie voor statistieken of reclame bij, dan eerst een toestemmingsbanner en een update van de verklaring. De lijst in `src/components/privacy-view.ts` moet gelijk blijven met de code.

- **Bewaartermijnen** (#170, besluit 15 december 2026), uitgevoerd door `pnpm db:retention-cleanup` (met `--dry-run` telt hij alleen; de uitvoer bevat alleen aantallen):
  - gedeactiveerd lid: 12 maanden na deactiveren verwijderd (zie 3);
  - afgesloten melding (tekst en reacties): 2 jaar na afsluiten verwijderd; screenshots al na 6 maanden (`db:feedback-cleanup`);
  - AI-logboek: 1 jaar; auditlog: 1 jaar (`db:audit-cleanup`);
  - verlopen sessies meteen, verlopen uitnodigingen na 30 dagen, verlopen herstellinks na 24 uur, oude aanmeldtellers meteen.
  - Het dagelijks inplannen op Railway gebeurt pas met toestemming van Muhammet; tot dan wordt er niets automatisch gewist.

- Het **AVG-dossier** voor scholen staat in `docs/avg/` (concepten, december 2026): verwerkersovereenkomst, register van verwerkingen, subverwerkers, datalekprocedure (school informeren binnen 48 uur, de school meldt binnen 72 uur aan de GBA), DPIA-afweging, minderjarigen en algemene voorwaarden. Een nieuwe subverwerker meldt Kademe 30 dagen vooraf aan de scholen.

- **Recht op inzage** (#169): elk lid downloadt op zijn eigen profiel (leerling: Mijn profiel; personeel: het eigen profiel bij Leden) al zijn gegevens van de huidige school als JSON-bestand (`/api/learn/export`). Voor een ander lid, bijvoorbeeld op vraag van een ouder, doet alleen de **directeur** (of de platformbeheerder) dat met de knop **Gegevens downloaden** op het profiel in het beheer (recht `EXPORT_MEMBER_DATA`, sinds v2.0.49). Elke download door de school komt in het auditlog ("Gegevens gedownload"). Wachtwoord-hashes en tokens staan nooit in de download.

- **Alle gegevens van een school downloaden** (sinds v1.5.0, #259): de directeur en de platformbeheerder downloaden op het dashboard (`/admin`, **Schoolgegevens downloaden**) alles van de school als één zipbestand. Zo kan een school haar gegevens meenemen als het contract stopt.
  - **Inhoud**: lijsten voor Excel (leden, klassen, cursussen, cursustoegang, afgeronde lessen, quizresultaten, opdrachten, certificaten en cursusbadges, klasbadges, klasboek, meldingen, auditlog) in de taal van wie downloadt, dezelfde gegevens als JSON met alle quizvragen en antwoorden, de lesbestanden (ook de afbeeldingen in tekstlessen) en de profielfoto's. Ook gedeactiveerde leden en gearchiveerde klassen zitten erin.
  - **Niet erin**: wachtwoorden, sessies, uitnodigings- en herstellinks, screenshots bij meldingen, en wat alleen voor de platformbeheerder is (interne notities, prioriteit en planning van meldingen, verbruik, model en budget van de AI).
  - Elke download komt in het auditlog ("Alle gegevens van de school gedownload"). Valt de verbinding weg, dan breekt de download af; een half bestand telt nooit als geslaagd.
  - Een inactieve school kan alleen de platformbeheerder nog downloaden, een gearchiveerde school niemand tot ze is teruggezet.
  - Bron: `src/lib/school-export.ts`, `src/lib/zip-stream.ts`.

## 13. Taal en weergave

- Alle schermen zijn er in het **Nederlands en Turks**; iedereen kiest zelf de taal. **Turks is de standaardtaal** (sinds v2.0.4): wie nog niets koos, ziet Turks. De keuze wordt per browser een jaar onthouden, dus op een nieuw toestel begint Kademe weer in het Turks.
- Kleurthema en licht/donker gelden voor iedereen, ook in het beheer.
- **Gebruikersmenu**: taal, kleur, licht/donker en **Uitloggen** zitten voor alle rollen in één menu rechts in de bovenbalk (naam met een klein driehoekje). Op een smal scherm (tot 640 px) staat dit menu niet in de bovenbalk (sinds v1.3.6): naam, rol en dezelfde keuzes staan dan alleen onderaan het menu achter de menuknop. Uitloggen staat onderaan, onder een scheidingslijn. Het versienummer en de knop **Melden** blijven onderaan in de zijbalk van het beheer (supportlink en versienummer gecentreerd); leerlingen zien het versienummer naast het menu (op een smal scherm onderaan in het menu).
- Kademe werkt in de recente versies van **Chrome, Edge, Firefox en Safari**, op computer, tablet en telefoon. Elke wijziging wordt daarin automatisch getest (sinds v2.0.7, zie `docs/browsertests.md`).
- Op telefoon en tablet (tot 1100 px) staan de lijsten in het beheer als kaarten in plaats van een tabel (tablet sinds v2.0.7).
- Zichtbare teksten gebruiken schooltaal (leerling, klas, leraar, directeur), nooit "student", "medewerker" of "team". Ook "afdeling" heet "groep" en "werkruimte" heet "school".
- Knoppen, kaarten en vlakken zijn effen, zonder kleurverlopen, in lichte en donkere modus (sinds v1.4, zie `docs/designsysteem.md`). Het lettertype is Inter.
- In de leeromgeving is het menu-item actief dat bij het adres hoort: een cursus, quiz of taak valt onder **Mijn cursussen**, het profiel van een andere leerling onder **Scorebord**.
- Op een smal scherm (tot 640 px) zitten het menu van het beheer en van de leeromgeving achter een **menuknop**. Het menu vult het hele scherm onder de bovenbalk en scrolt als het niet past (sinds v1.3.5). Onderaan staan de naam en rol van wie aangemeld is, met daaronder taal, kleur, licht/donker, de privacylink en **Uitloggen**; bovenaan het menu van het beheer staat de school. De menuknop wordt een kruisje; dat kruisje, Escape of een andere pagina sluit het menu. De bovenbalk van het beheer blijft op een smal scherm bovenaan staan bij het scrollen.

## 14. Demoschool

- `pnpm demo:seed` bouwt één fictieve school met testdata: Weekendschool Yıldız (Nederlands en Turks naast elkaar) of, sinds v2.0.11, Çınar Okulu (alles in het Turks) of School De Zonnewijzer (alles in het Nederlands). De drie scholen staan los van elkaar. Alleen na bevestiging met de naam van de school, herhaalbaar, **nooit in productie** en zonder e-mails. Zie `docs/demo-school.md`.

## 14a. Meldingen en tickets (epic #145)

Leraren, schoolbeheerders, de directeur en de platformbeheerder kunnen binnen Kademe een melding doen: een bug, een nieuwe feature, een wijziging aan een bestaande feature, een UX-verbetering, een vraag of een fout in lesinhoud. De regels hieronder zijn besloten op 12 december 2026. Alles hieronder is gebouwd: melden, eigen meldingen volgen en beantwoorden (al het personeel), de meldingen van de school lezen (directeur) en de wachtrij voor de platformbeheerder.

- **Waar**: de knop **Melden** staat onderaan in de zijbalk van het beheer (op een smal scherm in de menulade) en rechtsonder in de cursusvoorvertoning. Het menu **Meldingen** (`/admin/feedback`) ziet elke leraar, schoolbeheerder en directeur en de platformbeheerder: daar staan de eigen meldingen. **Hele school** (alle meldingen van de school) zien alleen de **directeur** en de **platformbeheerder**. Een melding openen toont beschrijving, screenshots, tijdlijn en gegevens.
- **Screenshots** sleep je in het meldvenster, kies je als bestand of plak je met Ctrl+V. Te grote of verkeerde bestanden en meer dan 5 worden meteen geweigerd met een melding.
- De technische gegevens zijn in het meldvenster zichtbaar en kunnen uitgevinkt worden; dan gaat alleen de taal mee.

- **Wie meldt**: leraar, schoolbeheerder, directeur en platformbeheerder (recht `SUBMIT_FEEDBACK`, minimaal leraar). Leerlingen niet; ouders bestaan niet als rol.
- **Wie ziet wat** (sinds v1.5.4, besluit Muhammet 22 december 2026; vervangt de regel van v1.1.8): **leraren en schoolbeheerders** openen alleen hun **eigen** meldingen, met status, tijdlijn en de antwoorden van de platformbeheerder. Een melding van een collega bestaat voor hen niet ("niet gevonden"). De **directeur** leest alle meldingen van de eigen school (recht `VIEW_SCHOOL_FEEDBACK`, alleen lezen), de **platformbeheerder** alles. Niemand van de school ziet **prioriteit**, epic of interne notities.
- **Beoordelen (triage)**: alleen de **platformbeheerder**, in één wachtrij voor alle scholen: status, prioriteit en categorie wijzigen, meldingen (ook in bulk) aan een epic koppelen, als duplicaat markeren en interne notities schrijven. Dat gebeurt op de pagina **Wachtrij meldingen** (`/feedback`, link in de zijbalk van het beheer, alleen voor de platformbeheerder): tellers, filters, sorteren, epics met voortgang, bulkacties voor maximaal 100 meldingen en een dialoog per melding. Een melding kan daar ook definitief verwijderd worden.
- **Categorieën**: Bug, Nieuwe feature, Wijziging bestaande feature, UX/verbetering, Vraag, Fout in lesinhoud (gekoppeld aan een les van de eigen school). Bij een bug: stappen om te reproduceren, wat je verwachtte en wat er gebeurde.
- **Mail bij een nieuwe melding** (sinds v2.0.36, besluit Muhammet 29 december 2026): elke nieuwe melding stuurt een mail naar het supportadres (`SUPPORT_EMAIL`). Daarin staan het nummer, het soort melding, de school en een link naar de wachtrij. Titel, beschrijving, naam van de indiener en screenshots staan er niet in, want die kunnen persoonsgegevens bevatten. Reacties sturen geen mail. Lukt de mail niet, dan staat de melding gewoon in de wachtrij.
- **Statussen**: Nieuw → In beoordeling → Gepland → In uitvoering → Opgeleverd, plus Afgewezen en Duplicaat. Opgeleverd, Afgewezen en Duplicaat gelden als **afgesloten**. Een duplicaat verwijst naar het origineel; wordt het origineel later verwijderd, dan blijft de melding duplicaat.
- **Prioriteit**: Laag, Normaal, Hoog, Dringend; alleen de platformbeheerder zet en ziet ze.
- **Nummer**: elke melding krijgt een volgnummer, getoond als KD-0001.
- **Screenshots**: alleen PNG, JPEG of WEBP (gecontroleerd aan de inhoud), **max 5 MB per bestand en max 5 per melding**. Ze staan privé in de database en zijn alleen te zien voor de indiener, de directeur van die school en de platformbeheerder.
- **Bewaren**: **screenshots worden 6 maanden na het afsluiten gewist**, de melding zelf (tekst en reacties) **2 jaar na het afsluiten** (#170). Wordt een cursus of les verwijderd, dan blijft de melding met de naam van de cursus en les. Wordt een account verwijderd, dan blijft de melding zonder naam. Wordt een school verwijderd, dan verdwijnen haar meldingen mee.
- Automatische context bij een melding (pagina, cursus, les, rol, browser, schermformaat, versie, taal, thema) wordt meegestuurd en is vooraf zichtbaar. Van de pagina wordt alleen het pad bewaard, nooit de rest van de link (die kan namen of codes bevatten). Een ongeldige contextwaarde wordt weggelaten, nooit een reden om de melding te weigeren.
- **Reageren**: de indiener (leraar, schoolbeheerder of directeur) reageert op een eigen melding, ook als die afgesloten is. De directeur leest de andere meldingen van de school, maar reageert er niet op. De platformbeheerder reageert via de wachtrij; die reactie ziet de indiener (en de directeur), een **interne notitie** niet.
- **Screenshots toevoegen of weghalen** kan alleen de indiener, zolang de melding niet afgesloten is. De platformbeheerder kan een screenshot of een hele melding verwijderen.
- **Tijdlijn**: elke wijziging van status, prioriteit, categorie, epic of duplicaat komt automatisch in de tijdlijn met wie en wanneer. De indiener ziet statuswijzigingen, categoriewijzigingen, duplicaatmeldingen en gewone reacties; prioriteit, epic en interne notities niet.
- **Duplicaat**: een melding kan niet duplicaat van zichzelf zijn en verwijst altijd naar het oorspronkelijke ticket: wie naar een duplicaat verwijst, komt bij het origineel uit, en duplicaten van een melding die zelf duplicaat wordt, verhuizen mee. Rondjes zijn onmogelijk. Wordt de status iets anders dan Duplicaat, dan vervalt de verwijzing. Duplicaten markeren gaat per melding, niet in bulk.
- **Bulk**: de platformbeheerder koppelt tot 100 meldingen tegelijk aan een epic (of los) en zet in één keer status of prioriteit.
- **Afgesloten en heropenen**: bij Opgeleverd, Afgewezen of Duplicaat wordt het tijdstip van afsluiten bewaard; heropenen wist dat tijdstip, dus de bewaartermijn van de screenshots begint opnieuw bij het volgende afsluiten.
- **Fout in lesinhoud** als categorie kiezen kan alleen bij een melding die aan een les gekoppeld is.
- **Opruimen**: `pnpm db:feedback-cleanup` wist screenshots van meldingen die meer dan 6 maanden afgesloten zijn (met `--dry-run` telt hij alleen). Dagelijks inplannen op de hosting gebeurt alleen met toestemming van Muhammet; op 12 december 2026 besloten: voorlopig uit (nog niet in productie), dus er wordt niets automatisch gewist. Hoe je het aanzet: `docs/monitoring.md`.
- Bij "Fout in lesinhoud" moet de les bij de eigen school horen; de cursus wordt van de les afgeleid. Een cursus of les van een andere school wordt geweigerd.

## 14b. Klasboek (epic #194)

Het klasboek zit sinds 22 december 2026 in **elk abonnement** (niet meer apart te verkopen, besluit Muhammet in de verkoopstrategie); technisch blijft het een module met een schakelaar per school. De leraar houdt per les de aanwezigheid bij en schrijft wat er gedaan is. Besloten op 16 december 2026 (Muhammet): **per les**, ouders kijken mee via het **leerlingaccount** van hun kind (weekoverzicht per klas, ook oudere weken en geplande lessen), en aanwezigheid telt mee voor **XP en trofeeën**. **Volledig gebouwd sinds v1.3.4** (klasboek van de leraar, schakelaar, weekoverzicht, XP en trofeeën).

- **Module per school**: standaard **aan** voor elke school, ook voor scholen die al bestonden (sinds v2.0.32, besluit Muhammet 28 december 2026). Alleen de **platformbeheerder** zet het klasboek aan of uit, op de pagina **Scholen** (`/organizations`) met de boekknop per school; de school krijgt dan het label Klasboek. Staat het uit, dan is er geen menu en weigert de server.
- **Scherm van de leraar**: menu **Klasboek** (`/admin/klasboek`, in de groep Lesgeven, alleen als de module aanstaat). Kies een klas en blader per week (vorige, deze, volgende). Per les: dag, beginuur, onderwerp, wat er gedaan is, huiswerk en een telling van de aanwezigheid. **Les toevoegen** kan ook vooruit (label Gepland). **Aanwezigheid** opent een lade met alle leerlingen van de klas, vier keuzes per leerling, een opmerking (zichtbaar voor ouders) en de knop "Iedereen zonder stand aanwezig". Wie niet meer in de klas zit maar al een stand had, blijft in de lijst staan.
- **Lesmoment**: een klas, een lesdag (kalenderdatum, Brusselse tijd), optioneel een beginuur (UU:MM), een **onderwerp** (verplicht, tot 120 tekens), een **lesnotitie** (wat er gedaan is, tot 2000 tekens) en **huiswerk** (tot 1000 tekens). Bij het huiswerk kan de leraar een **module** (lesweek) kiezen uit de cursussen die aan de klas zijn toegewezen (sinds v2.0.22); de leerling krijgt dan een knop die de cursus op die module opent, in het klasboek en op Mijn cursussen. Een module zonder huiswerktekst mag ook. De knop verschijnt alleen als de leerling de cursus kan openen: is de cursus een concept of niet meer toegewezen, dan staat er geen knop. Wordt de module verwijderd, dan blijft de les staan zonder verwijzing. Een les mag vooruit gepland worden.
- **Aanwezigheid** per leerling: **aanwezig**, **te laat**, **gewettigd afwezig** of **ongewettigd afwezig**, met een opmerking tot 200 tekens. Invullen kan pas vanaf de lesdag zelf. Aanwezig en te laat tellen als "in de les geweest".
- **Wie**: schoolbeheerder en directeur houden het klasboek bij voor elke klas van de school, een leraar voor zijn eigen klassen (zie 1.2; recht `MANAGE_CLASSBOOK`). Een lesmoment waarvan de aanwezigheid al is ingevuld, verwijderen alleen schoolbeheerder en directeur (recht `DELETE_RECORDED_CLASS_SESSION`), zoals bij leerhistoriek (5.1a).
- **Verwijderen**: wordt een klas verwijderd, dan verdwijnen haar lesmomenten en de aanwezigheid mee. Wordt een leerling verwijderd, dan verdwijnt alleen zijn aanwezigheid.
- **Auditlog**: klasboek aan/uit, les gezet/gewijzigd/verwijderd, aanwezigheid opgeslagen (met de klas erbij).
- **Aanwezigheid opslaan** gaat per les voor maximaal 200 leerlingen tegelijk. Alleen actieve leerlingen die nu in de klas zitten, of leerlingen die bij deze les al een aanwezigheid hebben (bijvoorbeeld omdat ze sindsdien van klas veranderd zijn), kunnen worden ingevuld. Het tijdstip van de eerste keer opslaan blijft bewaard. Een les met aanwezigheid kan niet naar een dag in de toekomst verplaatst worden.
- **Weekoverzicht** (sinds v1.3.3): in de leeromgeving staat het menu **Klasboek** (`/learn/klasboek`) als de module aanstaat; anders bestaat de pagina niet (doorsturen naar Mijn cursussen). Per klas de lessen van de gekozen week (vorige, deze, volgende), met label Gepland, de eigen stand en de opmerking van de leraar, het huiswerk in een kader, en bovenaan de teller van dit schooljaar.
- **Leerling en ouder** (via het leerlingaccount) zien per week (maandag t/m zondag) de lessen van de eigen klassen, ook geplande lessen, met lesnotitie, huiswerk en **alleen de eigen aanwezigheid**. Een les waar de leerling al aanwezigheid had in een klas die hij intussen verliet, blijft zichtbaar. Daarbij een teller per status sinds **1 september** (begin van het schooljaar). Personeel heeft geen leerlingoverzicht.
- Tekst in het klasboek mag geen stuurtekens bevatten (behalve regeleindes in lesnotitie, huiswerk en opmerking).
- **Inzage en export** (#169): de eigen aanwezigheid zit in de download van eigen gegevens.
- **XP en trofeeën** (sinds v1.3.4): aanwezig 5 XP, te laat 3 XP per les, op de lesdag; dit telt voor het level, niet voor het scorebord (zie 6). Trofeeën Present, Trouwe leerling, Altijd paraat en het tweede platina Een jaar lang present (zie 7). Wordt een les of een leerling verwijderd, of verandert een stand, dan verandert de XP mee. Zet de platformbeheerder het klasboek uit, dan blijven XP en trofeeën van bestaande aanwezigheid staan.
- **Demoschool**: het klasboek staat aan, met elke week een les per klas (op de lesdag van de klas), aanwezigheid voor voorbije lessen en een geplande les voor volgende week.
- **Module uit**: alle klasboekroutes antwoorden "niet gevonden" voor wie het recht heeft (wie het recht niet heeft, krijgt zoals altijd "geen toegang"); de gegevens blijven bewaard en zijn weer zichtbaar als het klasboek opnieuw aangaat.
- Bron: `src/lib/classbook-core.ts`, `src/lib/classbook-handlers.ts`, `src/lib/classbook-prisma-store.ts`.

## 15. Nog niet gebouwd

Ideeën voor later staan in `docs/IDEEEN.md`. Dit ontbreekt nog of staat nog niet aan:

- Dagelijkse geplande opruimtaak voor screenshots van meldingen (`pnpm db:feedback-cleanup`) op de hosting.
- Een hele school definitief wissen.
- Dagelijkse geplande opruimtaak voor het auditlog op Railway.
- Dagelijkse geplande opruimtaak voor de bewaartermijnen (`pnpm db:retention-cleanup`) op Railway.
- Railway-healthcheck op `/api/health`, uptime-monitor op de hosting.
- Video uploaden: gebouwd, maar uitgezet tijdens de pilot (zie 5.3).
