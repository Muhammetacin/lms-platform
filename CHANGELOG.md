# Changelog

Elke PR verhoogt het versienummer (`src/lib/release-version.ts` en `package.json`) en voegt hier een korte regel toe. Vanaf v1.1.0: elke epic verhoogt MINOR (x.**1**.0), elk ticket binnen de epic PATCH (x.x.**1**), na 15 epics volgt een nieuwe MAJOR. Zie `docs/REGELS.md`.

## v2.0.53 — 2027-01-02

- Skills van superpowers (onder andere fouten stap voor stap uitzoeken, eerst een test schrijven, controleren voor het afronden) en `karpathy-guidelines` voor Claude toegevoegd. In de app verandert niets.

## v2.0.52 — 2027-01-02

- Skill `i-have-adhd` voor Claude toegevoegd: op verzoek antwoordt Claude in korte, genummerde stappen met de volgende actie eerst. In de app verandert niets.

## v2.0.51 — 2027-01-01

- De melding "Wijzigingen verwerpen?" bij een les of module ziet er weer netjes uit: de knoppen hebben ruimte rondom en plakken niet meer tegen de rand.

## v2.0.50 — 2027-01-01

- Vijf agents voor Claude toegevoegd: bugrapporten, teksten nakijken, schermen testen, handleidingen schrijven en juridische concepten voorbereiden. In de app verandert niets.
- Een lek in een hulpmiddel voor ontwikkelaars (js-yaml) gedicht, zodat de controles weer slagen.

## v2.0.49 — 2026-12-29

- Een leraar werkt nu alleen met zijn eigen klassen en de leerlingen daarin, ook in het klasboek, bij Nakijken, klasbadges, cursussen toewijzen en voortgang. Klassen en leden beheren doen de schoolbeheerder en de directeur. Een leraar die nog in geen klas zit, voegt de school toe met "Lid toevoegen" op de klas.
- Een leraar kiest voor zijn eigen klas de viering en het scorebord, en wijzigt zijn eigen profiel.
- De gegevens van een ander lid downloaden kan alleen nog de directeur. Een leerling wijzigt zijn naam, functie, groep en telefoon niet zelf.

## v2.0.48 — 2026-12-29

- De maandlimiet van de AI-assistent is nu een harde grens: een voorstel start alleen als het zeker nog binnen de limiet past, en ook mislukte pogingen die geld kosten tellen mee.

## v2.0.47 — 2026-12-29

- Alle keuzelijsten hebben nu de stijl van Kademe, bijvoorbeeld bij een les in het klasboek (modules onder de naam van hun cursus), de quizbewerker, de AI-assistent, de klasbadges en het auditlog. Typ de eerste letters om naar een keuze te springen.

## v2.0.46 — 2026-12-29

- De pagina Nakijken toont eerst de 50 inzendingen die het langst wachten, met een knop voor meer. Zo opent ze ook snel als er honderden klaarstaan.
- De Safari-, iPhone- en iPad-tests draaien weer op één Mac, want GitHub heeft er te weinig vrij voor drie per PR.

## v2.0.45 — 2026-12-29

- Gaat er op de server iets mis, dan staat in het logboek nu wat voor fout het is en waar, zonder namen of adressen. Een vastgelopen databasevraag stopt vanzelf, zodat ze andere scholen niet ophoudt.

## v2.0.44 — 2026-12-29

- Iedereen in een school is nu een lid met een rol (leerling, leraar, schoolbeheerder of directeur). De pagina Leerlingen heet Leden en elk lid krijgt vanzelf een lidnummer, dat ook in de lijst staat. Bestaande nummers zijn gebleven.

## v2.0.43 — 2026-12-29

- Het venster "Profiel bewerken" is netter: het label Actief is weer een klein label met het vinkje ernaast en het e-mailadres staat op één regel. Op de profielpagina staan de namen en waarden van de gegevens nu op gelijke hoogte en is er meer plaats voor het e-mailadres.
- Het leerlingnummer staat alleen nog bij leerlingen, en het venster noemt bij een leraar, schoolbeheerder of directeur de juiste rol.

## v2.0.42 — 2026-12-29

- Het vakje "Technische gegevens meesturen" in het venster Melden is weer een klein vierkant vakje, zoals overal in de app. Ook "Onthoud dit toestel" bij de tweestapslogin is nu vierkant.
- Keuzebolletjes hebben nu overal de kleur van het gekozen thema, zoals bij de graad van een klasbadge.

## v2.0.41 — 2026-12-29

- De automatische tests van een PR zijn sneller klaar: de Safari-, iPhone- en iPad-tests draaien naast elkaar en bouwen de app niet meer zelf.

## v2.0.40 — 2026-12-29

- Hoofdletters in een e-mailadres maken geen verschil meer bij aanmelden, activeren, wachtwoord vergeten en het importeren van leerlingen.

## v2.0.39 — 2026-12-29

- Opruimronde voor snelheid: rapporten laden sneller, pagina's stellen minder dubbele vragen aan de database en de browser bewaart lesafbeeldingen. Ook zijn pakketten bijgewerkt en lopen de automatische tests in delen naast elkaar.

## v2.0.38 — 2026-12-29

- Tweestapslogin voor de directeur en de schoolbeheerders: de platformbeheerder maakt hem per school verplicht (op productie vanzelf aan). Met "Onthoud dit toestel 7 dagen" is een week lang alleen het wachtwoord nodig. Telefoon kwijt? De platformbeheerder zet de tweestapslogin terug. De privacyverklaring noemt de nieuwe cookie, dus iedereen bevestigt ze één keer opnieuw.

## v2.0.36 — 2026-12-29

- Doet iemand een melding in Kademe, dan krijgt support@kademe.online nu een mail met het nummer, het soort melding, de school en een link naar de wachtrij.

## v2.0.34 — 2026-12-29

- Het scorebord opent veel sneller en houdt andere pagina's niet meer op als een hele klas het tegelijk bekijkt. De stand en de regels blijven gelijk.

## v2.0.32 — 2026-12-28

- Het klasboek staat nu vanzelf aan bij elke school, ook bij scholen die er al waren. De platformbeheerder kan het per school nog uitzetten.

## v2.0.31 — 2026-12-28

- Menu's (drie puntjes, filters, taal, gebruiker) openen nu altijd volledig in beeld, boven de rest van de pagina. Een tabel snijdt ze niet meer af en is er onder de knop geen plaats, dan klapt het menu naar boven open.

## v2.0.29 — 2026-12-28

- Bij Schoolgegevens op het dashboard staat er weer ruimte tussen het tekstvak en de knop Naam opslaan. Het zoekveld bij Scholen toont nog maar één gele rand als je erin typt.

## v2.0.27 — 2026-12-27

- De platformbeheerder kan een verwijderde (gearchiveerde) school nu ook definitief wissen, met alle gegevens en accounts. Dat kan niet ongedaan gemaakt worden en vraagt de exacte schoolnaam.
- Website: zolang het demoformulier uitstaat, staat daar een knop met het mailadres van Kademe in plaats van een formulier dat niets verstuurt.

## v2.0.26 — 2026-12-27

- Vanaf de tweede vraag van een quiz staan de knoppen op een telefoon weer netjes onder elkaar.
- Bij het activeren van een account en het kiezen van een nieuw wachtwoord staat nu ook de knop "Toon wat je typt". Een foutmelding verschijnt pas als je het veld verlaat, niet al na de eerste letter.
- Wie een link naar een les of een andere pagina opent en nog niet aangemeld is, komt na het aanmelden op die pagina en niet meer op de startpagina.

## v2.0.25 — 2026-12-27

- Een knop die je even niet kunt gebruiken, toont niet langer het laadsymbool van de muis. Dat symbool verscheen op alle pagina's, ook als er niets aan het laden was.

## v2.0.24 — 2026-12-26

- De knoppen met snelle feedback bij Nakijken staan alleen nog in de taal die de leraar koos, en vullen de feedback ook in die taal in. De knoppen Goedkeuren en Terugsturen plakken niet meer tegen het tekstvak en tegen elkaar.

## v2.0.23 — 2026-12-26

- Idee bewaard voor later: Engels als derde taal, met de vlag van het Verenigd Koninkrijk in de taalkeuze. In de app verandert niets.

## v2.0.22 — 2026-12-26

- In het klasboek kan huiswerk naar een module (lesweek) van een cursus verwijzen. De leerling krijgt een knop die de cursus meteen op die module opent.

## v2.0.21 — 2026-12-26

- Een fout verbeteren kan nu terwijl de cursus gepubliceerd blijft: de tekst van een tekstles en de titels van modules en lessen. De leerlingen zien de verbetering meteen en houden hun voortgang. Quizvragen, opdrachten, bestanden en de opbouw van de cursus blijven op slot.

## v2.0.20 — 2026-12-26

- Een PDF in een les opent nu in een venster in Kademe, ook op een telefoon: alle bladzijden onder elkaar, met knoppen voor groter en kleiner. Vroeger bleef de PDF leeg. De leraar kiest per PDF met een schakelaar of leerlingen hem mogen downloaden.

## v2.0.19 — 2026-12-26

- Voor het bouwen zelf: Claude heeft twee vaste werkwijzen, "PR klaarmaken" en "Schermafbeeldingen bijwerken". CI controleert of het versienummer overal gelijk is en draait nu ook de rekentests van de rapporten. In de app verandert niets.

## v2.0.18 — 2026-12-26

- Een tekstles maak je nu op zoals in Word: koppen, vet, cursief, kleur, lijsten, centreren, een kader, links en afbeeldingen tussen de tekst. De leerling ziet de les zoals de leraar ze opmaakt. Bestaande tekstlessen blijven werken.

## v2.0.17 — 2026-12-26

- Huiswerk op Mijn cursussen blijft staan tot en met de dag van de volgende les. Vroeger verdween het op maandag, of stond er al huiswerk van een les die nog moest komen. Zit een leerling in meer klassen, dan ziet hij het huiswerk van elke klas.

## v2.0.16 — 2026-12-26

- Een quizles waar leerlingen al pogingen voor deden, kan niet meer van soort veranderen. Vroeger verdwenen de quiz en alle pogingen dan zonder waarschuwing over het werk van leerlingen.

## v2.0.15 — 2026-12-26

- Ideeënlijst: geluid in een les (uitspraak, dua, surah) staat genoteerd voor later. In de app verandert niets.

## v2.0.14 — 2026-12-26

- Voor het bouwen zelf: Claude werkt in dit project met Ponytail (zo weinig mogelijk code) kan met unslop schermen nalopen op een standaard AI-uiterlijk en met EGM (Google) een ontwerp laten nalezen voor het bouwen. De projectregels en het ontwerp van Kademe gaan voor. In de app verandert niets.

## v2.0.13 — 2026-12-26

- Cursus uit een bestand laden: op Nieuwe cursus kies je een cursusbestand (.json) met modules, lessen, quizzen, toetsen en opdrachten. Kademe controleert het bestand, toont wat erin zit en maakt er in één keer een conceptcursus van. Zie `docs/course-import.md`.
- Een gebruiker deactiveren geeft geen fout meer als er op hetzelfde moment iets anders wordt opgeslagen; Kademe probeert het dan vanzelf opnieuw.

## v2.0.12 — 2026-12-25

- Klassen: het tabblad Gearchiveerd toont nu de gearchiveerde klassen in plaats van de actieve, zodat je een klas kunt terugzetten.

## v2.0.11 — 2026-12-24

- Twee nieuwe demoscholen met `pnpm demo:seed`: Çınar Okulu (alles in het Turks) en School De Zonnewijzer (alles in het Nederlands). `DEMO_SEED_CONFIRM` kiest welke school gebouwd wordt; Weekendschool Yıldız blijft zoals ze was.

## v2.0.10 — 2026-12-24

- Staging heeft een eigen adres: staging.kademe.online. De beveiligingsscan en het stappenplan voor productie gebruiken dat adres.

## v2.0.9 — 2026-12-24

- Overal "school" en "okul" in plaats van "weekendschool" en "hafta sonu okulu": op de Nederlandse website (ook de paginatitel en de omschrijving voor zoekmachines) en op de aanmeldpagina van de app.

## v2.0.8 — 2026-12-24

- Stappenplan voor productie bijgewerkt (#290): mailboxen en website bij Vimexx, versturen via Brevo, en waar de DNS-records staan. Geen wijziging aan de app zelf.

## v2.0.7 — 2026-12-24

- Taal kiezen op de aanmeldpagina en filters aanvinken werken nu ook in Safari (Mac, iPhone, iPad). Elke wijziging wordt voortaan getest in Chrome, Edge, Firefox, Safari en op telefoon en tablet.
- Op een tablet staan de lijsten (leerlingen, klassen, rapportage, scholen, meldingen) als kaarten, zodat namen en knoppen niet meer wegvallen.

## v2.0.6 — 2026-12-24

- Website van Kademe in de map `website/`, los van de app: één pagina in het Turks (standaard) en Nederlands, met dezelfde onderdelen als de app en zeven schermen om zelf te proberen. Zie `docs/website.md`.
- Demo-aanvragen van de website gaan via `/api/demo-request` als mail naar Kademe; staat uit zolang `DEMO_REQUEST_EMAIL` en `WEBSITE_ORIGIN` leeg zijn.

## v2.0.5 — 2026-12-24

- Mails volgen de taal van de app: wie zelf een link aanvraagt, krijgt de mail alleen in de taal waarin die Kademe gebruikt. Verstuurt de school de uitnodiging of herstellink, dan staan beide talen erin, met de taal van de verzender eerst.

## v2.0.4 — 2026-12-24

- Turks is de standaardtaal: wie nog geen taal koos, ziet Kademe in het Turks. Wie zelf Nederlands of Turks koos, houdt die keuze. In de uitnodigings- en herstelmail staat het Turks nu eerst, daarna het Nederlands.

## v2.0.3 — 2026-12-24

- Klaar voor productie op app.kademe.online (#290): `pnpm db:create-platform-admin` maakt de platformbeheerder in een lege database aan, en `docs/productie.md` beschrijft de instellingen, het domein en de e-mail.

## v2.0.1 — 2026-12-23

- Alle documentatie bijgewerkt naar versie 2: README, regeldocument, ideeënlijst, AVG-dossier, aanmelden, e-mail, designsysteem en de technische uitleg (leraarrol, terug naar concept, video via link). Geen wijziging aan de app zelf.

## v2.0.0 — 2026-12-23

- Versie voor de pilotschool. Kademe heeft nu het nieuwe design (licht en donker, alle pagina's voor telefoon, tablet en computer), de AI-werkplek (maken, eerder gemaakt, nakijken in de gewone bouwer, gebruik als percentage) en de pilotpunten (schoolexport, tweestapslogin voor de platformbeheerder, klaar voor grote scholen). Vanaf hier telt de volgende epic als 2.1.0.

## v1.6.5 — 2026-12-22

- AI-werkplek deel 3: de quiz- en opdrachtbouwer hebben de knop "Met de AI-assistent", die de werkplek opent met de cursus, les en soort al ingevuld.

## v1.6.4 — 2026-12-22

- Klaar voor grote scholen (#269): zoeken en bladeren door alle leerlingen (niet meer tot 100), de klas meegeven in de CSV-import en een hele klas in één keer uitnodigen.

## v1.6.3 — 2026-12-22

- Tweestapslogin voor de platformbeheerder (#268): op Platform › Start zet je hem aan met een app op je telefoon; daarna vraagt aanmelden ook een code. Acht reservecodes voor als de telefoon kwijt is.

## v1.6.2 — 2026-12-22

- Niets kwijt tijdens de les (#267): quizantwoorden blijven bewaard bij verversen of wegvallen van internet, wie Kademe gebruikt blijft aangemeld (7 dagen na het laatste bezoek, hoogstens 30 dagen), en een begrijpelijk foutscherm in NL en TR.

## v1.6.1 — 2026-12-22

- AI-werkplek deel 2: de pagina AI-assistent is één werkplek met Maken (soort kiezen, cursus, les, bronnen en opties), Eerder gemaakt (filter nog nakijken/toegevoegd, openen, weggooien) en voor de platformbeheerder Instellingen; een voorstel opent in de gewone quiz-, opdracht- of cursusbouwer met de balk "Voorstel van de AI nakijken".

## v1.6.0 — 2026-12-22

- AI-werkplek deel 1 (epic AI-werkplek): de platformbeheerder kiest per school het AI-model; leraren, schoolbeheerder en directeur zien het gebruik van deze maand als percentage (nooit een bedrag of model); een mislukte poging telt niet meer mee voor de limiet; nieuwe API voor "Eerder gemaakt" (lijst, openen, weggooien; leraar ziet eigen voorstellen, schoolbeheerder en directeur alle) en voorstellen die niet zijn toegevoegd verdwijnen na 30 dagen.

## v1.5.7 — 2026-12-22

- Aanmelden met een hele klas (#266): de limiet per netwerkadres telt alleen nog mislukte pogingen. De bescherming per account blijft.

## v1.5.6 — 2026-12-22

- Profiel afgeschermd (#265): alleen klasgenoten openen elkaars profiel, en de leerling kiest zelf of ze zijn trofeeën, badges en certificaten zien (standaard uit). Notities van de leraar blijven verborgen. De privacyverklaring noemt nu ook het klasboek; iedereen bevestigt haar opnieuw.

## v1.5.5 — 2026-12-22

- Uitnodigingsmail in het Nederlands en Turks (#264): met de naam van de school en de leerling en de stappen om te beginnen, ook duidelijk voor een ouder. Voorheen was de mail in het Engels.

## v1.5.4 — 2026-12-22

- Antwoorden op eigen meldingen (#263): leraren en schoolbeheerders zien onder Meldingen hun eigen meldingen met status en antwoorden van de platformbeheerder, en kunnen terugschrijven. Meldingen van collega's en interne notities blijven verborgen.

## v1.5.3 — 2026-12-22

- Video uploaden staat uit tijdens de pilot (#262): bij een videoles plakt de leraar een link. Video's die al geüpload waren, blijven werken.

## v1.5.2 — 2026-12-22

- Trofee "Een jaar lang present" (#261): gewettigde afwezigheid breekt het jaar niet meer, met hoogstens 6 keer per jaar. Een ongewettigde afwezigheid breekt het jaar nog altijd.

## v1.5.1 — 2026-12-22

- Scorebord zonder aanwezigheid (#260): XP voor aanwezigheid en klasboektrofeeën telt voor het level, maar niet meer voor de plaats op het scorebord. Wie ziek is, zakt dus niet.

## v1.5.0 — 2026-12-22

- Epic "Klaar voor de pilot" (#270). Alle gegevens van een school downloaden (#259): de directeur en de platformbeheerder halen op het dashboard één zipbestand op met lijsten voor Excel, JSON, de lesbestanden en de profielfoto's. Elke download komt in het auditlog.

## v1.4.36 — 2026-12-22

- Wachtrij meldingen in de Kademe-stijl (#216): de pagina staat nu in de gewone beheeromgeving (zijbalk, kop) in plaats van een eigen donkere zijbalk; statusfilters zijn links met een teller, een rode balk wijst op urgente bugs, "In één keer" staat licht boven de lijst, de lijst wordt op de telefoon kaarten (vinkjes 24 px) en epics staan eronder. Alles wat de wachtrij kon (epics, bulk, dialoog, duplicaten) werkt zoals voorheen.

## v1.4.35 — 2026-12-22

- Startpagina van de platformbeheerder (#216): na het aanmelden kom je op `/platform` met "Te doen" (nieuwe meldingen, inactieve scholen), cijfers over alle scholen en de laatste meldingen. De groep Platform (Start, Scholen, Wachtrij meldingen) staat nu bovenaan de zijbalk, zodat je hem niet meer onder de schoolmenu's hoeft te zoeken.

## v1.4.34 — 2026-12-22

- AI-assistent: alleen de platformbeheerder zet de AI per school aan of uit en ziet het budget, het verbruik en het AI-model. Iedereen van de school, ook de directeur, ziet alleen of de AI aan of uit staat; de API geeft de andere gegevens niet meer aan de school.

## v1.4.33 — 2026-12-22

- Afhankelijkheden bijgewerkt (overgenomen uit Dependabot #244): @anthropic-ai/sdk 1.21.0, @playwright/test 1.66.0, @types/node 26.6.12, @types/react 19.3.4. Schermafbeeldingen opnieuw vastgelegd met de nieuwe Playwright-browser. REGELS 14b: het klasboek zit in elk abonnement (niet meer apart te verkopen); de schakelaar per school blijft.

## v1.4.32 — 2026-12-22

- Mobiel (#217): nieuwe test controleert elke pagina uit de schermafbeeldingstests op 320 en 390 px: niets steekt opzij uit en elke knop, link en elk veld is minstens 24 x 24 px. Kruimelpaden, namen in lijsten, de privacylink, "Wachtwoord vergeten?", "kies een bestand" en de cursuslink bij Nakijken zijn daarvoor hoger gemaakt.
- Tablet (wens Muhammet): dezelfde controle draait nu ook op 768 en 1024 px (iPad staand en liggend). Opgelost: de klassenlijst kneep de klasnaam tot één letter breed, de voorbeeldbalk van het cursusvoorbeeld stak 8 px uit, de cursuslinks bij Rapportage waren te laag, de lijst bij Cursusvoortgang liet de hele pagina opzij schuiven, en op een tablet naast de zijbalk staan klasbadge-detail, de lessen in het klasboek en de scholenlijst nu niet meer samengeperst (elke lijst schuift binnen haar eigen kader).

## v1.4.31 — 2026-12-22

- Platformbeheer, de scholenlijst (#216): elke school als rij met schooltegel, directeur, status als icoon + woord, aantal klassen en leerlingen; zichtbaar alleen "Beheren", de rest (naam, inactief, klasboek, verwijderen) in het meer-menu. Zoeken op school of directeur. Bij verwijderen wordt de rode knop pas actief als de naam precies klopt, en de dialoog wijst op "inactief zetten" als veiliger keuze.

## v1.4.30 — 2026-12-22

- Overige pagina's, het cursusvoorbeeld (#216): een vaste balk bovenaan zegt dat dit een voorbeeld is (met de knop terug naar cursusbeheer), de kop toont het cursusbeeld, het aantal modules en lessen en de status, en elke module is een kaart met een icoon per lessoort.
- De twee klastests op de database draaien na elkaar: ze telden elkaars klassen mee en faalden soms in CI.

## v1.4.29 — 2026-12-22

- Overige pagina's, een melding openen (#216): kruimelpad, kop met nummer en soort, status als icoon + woord en de cursus erbij; links de beschrijving, de screenshots met de privacyregel en de tijdlijn met avatars (nieuwste eerst, reacties in een ballon), rechts de gegevens. De demoschool krijgt een melding van een leraar met tijdlijn.

## v1.4.28 — 2026-12-22

- Overige pagina's, Melden (#216): het meldvenster toont de soort als zes tegels met icoon en uitleg, laat alleen de nodige velden zien, en zet de waarschuwing over leerlinggegevens vlak boven de knoppen. Na het versturen: een bevestiging met het meldingsnummer en wat er nu gebeurt in vier stappen. Nieuw gedeeld uitlegkader `.k-note` (info en waarschuwing).

## v1.4.27 — 2026-12-21

- Beheer deel 2, AI-assistent en auditlog (#215): de AI-pagina legt in drie stappen uit hoe een voorstel werkt, toont status, generaties en het verbruik van het maandbudget als balk, en heeft de schakelaar met uitleg zoals bij een klas. De auditlog is een lijst van gebeurtenissen met een icoon per soort (leden, privacy, klassen, cursussen, klasbadges, klasboek, school), wie, wat, waarover en wanneer. De demoschool krijgt een korte auditgeschiedenis.

## v1.4.26 — 2026-12-21

- Beheer deel 2, rapportage (#215): vier cijfertegels voor deze maand of dit schooljaar (actieve leerlingen, afgeronde lessen, gemiddelde quizscore, beloningen), een staafgrafiek met afgeronde lessen per week met de waarden erboven en een voorleestekst, en per cursus het cursusbeeld, de gemiddelde voortgang als balk en de quizscore. Nieuw: downloaden als CSV met dezelfde filters; onder 900px wordt elke cursus een kaart.

## v1.4.25 — 2026-12-21

- Beheer deel 2, klasbadge (#215): kruimelpad en een kopkaart met het schild in de graadkleur, de graad als woord, de XP en hoe vaak de badge herhaald wordt; Bewerken en Verwijderen staan in het meer-menu. Daaronder de uitleg "Wanneer verdient een leerling deze badge?" en "Behaald door N leerlingen" met avatar, geldigheid als icoon + woord en "Opnieuw goedkeuren" alleen waar het nodig is; Niet verlengen en Intrekken staan in het meer-menu per leerling. Leerlingen met dezelfde datum staan vast op naam (e-mail).

## v1.4.24 — 2026-12-21

- Beheer deel 2, nieuwe cursus en cursuskop (#215): Nieuwe cursus met kruimelpad, uitleg, het formulier naast een voorbeeld van het cursusbeeld en een kader "De cursus start als concept"; de cursus in beheer krijgt een kop met cursusbeeld, status als icoon + woord en Voorbeeld bekijken.

## v1.4.23 — 2026-12-21

- Beheer deel 2, quiz- en kruiswoordeditor (#215): kruimelpad en kop met soort en aantal vragen; links de vragen (of woorden) met knoppen omhoog/omlaag van 44px en de instellingen met een uitleg bij regel 5.4; rechts elke vraag als kaart met antwoorden A, B, C, het juiste antwoord als icoon + woord en verwijderen als prullenbak; een kruiswoordraadsel toont per woord horizontaal of verticaal en een voorbeeld van het rooster.

## v1.4.22 — 2026-12-21

- Beheer deel 2, cursusvoortgang en toewijzen (#215): Voortgang met kruimelpad, drie tegels (Afgerond, Bezig, Nog niet gestart, over alle leerlingen) en per leerling een balk, de cursusmedaille (brons, zilver, goud) en de stand; Toewijzingen met klassen om aan te vinken (aantal leerlingen erbij, uitleg wat er gebeurt, knop "Toewijzen aan N klassen"), één leerling apart toewijzen en de huidige toewijzingen met avatar of klastegel. Nieuw idee in IDEEEN.md: online betalen.

## v1.4.21 — 2026-12-21

- Beheer deel 2, pagina's (#215): Klassen als lijst met klastegel, aantal leerlingen, leraren, viering en scorebord (icoon + woord), filter Actief/Gearchiveerd en Bewerken, Archiveren en Verwijderen in het meer-menu; het klasdetail met kruimelpad, tabs Leerlingen en Leraren en een kaart met de instellingen van de klas (viering, scorebord, archiveren); Leerlingen als lijst met avatar, rol, klassen en status; de pagina van een persoon met een kopkaart (klassen, level, lid sinds), Gegevens en Cursusvoortgang naast elkaar en minder gebruikte acties in het meer-menu.

## v1.4.20 — 2026-12-21

- Beheer deel 2, database en server (#215): een klas kan gearchiveerd en teruggezet worden (lessen, aanwezigheid, indeling en XP blijven bewaard), de school zet het scorebord ook per klas aan of uit, de lijst Klassen krijgt per klas het aantal leerlingen, de leraren, de viering en het scorebord, en de pagina van een persoon krijgt klassen, lid sinds, level en cursusvoortgang.

## v1.4.19 — 2026-12-21

- Aanmelden en publieke pagina's (#208): merkvlak "Leren in stappen" vanaf 1024px, een rustige aanmeldkaart met "Wachtwoord vergeten?" naast het label, een knop om het wachtwoord te tonen en "Account activeren" als tweede knop; een fout staat als blok boven de velden en blijft algemeen; wachtwoord vergeten, account activeren en een nieuw wachtwoord kiezen in dezelfde stijl; een link die niet meer werkt, "Pagina niet gevonden" en "Voorbeeld niet beschikbaar" als toestandkaart; privacy met inhoudsopgave, iconen en cookies als kaarten op de telefoon.

## v1.4.18 — 2026-12-21

- Klasboek (#214): een WeekNavigator op één rij (ook op de telefoon), tabs per klas; de leerling en ouder zien eerst het huiswerk en de volgende les, dan de lessen als tijdlijn met dagtegels en de eigen aanwezigheid als tellertegels (nul blijft grijs); de leraar begint bij "Vandaag" met één knop "Aanwezigheid opnemen", per les één knop die bij de dag past en Bewerken/Verwijderen in het meer-menu; aanwezigheid opnemen met grote keuzeknoppen met icoon en woord, "Iedereen aanwezig" en een opmerking voor ouders.

## v1.4.17 — 2026-12-21

- Icoon Instellingen is nu een tandwiel in plaats van een zonvormig icoon (wens Muhammet), zodat het niet meer lijkt op de knop voor licht thema.

## v1.4.16 — 2026-12-21

- Scorebord in Kademe 2.0-stijl (#213): segment Deze week / Deze maand / Altijd met "Deze week" als standaard en de datums erbij, podium voor de top 3 (goud in het midden), tabel voor plaats 4 tot 10 met zichtbare kolomkoppen, eigen rij met chip "Jij" en "nog X XP tot plaats N" (op de telefoon vast onderaan), en de kaart "Jouw week" met de XP van deze week per bron.

## v1.4.15 — 2026-12-21

- Profiel in Kademe 2.0-stijl (#212): podiumkop met foto of initialen, naam, klas en school en een levelkaart met ring en XP-balk; telltegels voor trofeeën, klasbadges en beloningen; trofeeënkast als zeshoeken per graad (niet behaald = stippelrand en slot, een tik geeft uitleg); klasbadges als schilden met "Herhaal dit voor"; certificaten en badges als kaart met cursusbeeld en lint; "Mijn gegevens" ingeklapt onderaan. Het profiel van een klasgenoot toont alleen wat behaald is.

## v1.4.14 — 2026-12-21

- Quizscherm (#211): startscherm met aantal vragen, slaaggrens en poging (waarschuwing bij de laatste), één vraag per scherm met lettertegels, een resultaatkaart met scorering en "Volgende les", en een antwoordoverzicht met goed/fout per vraag; het juiste antwoord verschijnt pas als er geen poging meer over is (nieuwe regel REGELS 5.4).

## v1.4.13 — 2026-12-21

- Dashboard van de leraar en Nakijken (#215a): het dashboard begint met "Vandaag" (lessen van vandaag met "Aanwezigheid opnemen") en "Te doen" (inzendingen nakijken, klasbadges verlengen, cursussen in concept); de nieuwe pagina Nakijken toont alle opdrachten en open vragen die wachten, met een teller in de zijbalk, snelle feedback in NL/TR en Goedkeuren/Terugsturen op dezelfde pagina.

## v1.4.12 — 2026-12-21

- Mijn cursussen en catalogus (#209): welkomstkop met voornaam, kaart "Ga verder" met de volgende les, tegels voor level, XP deze week en weken op rij, "Deze week in de klas" (volgende les en huiswerk) als het klasboek aanstaat, en nieuwe cursuskaarten met aantal lessen, quizzen en beloning; de catalogus gebruikt dezelfde kaarten met de knop "Inschrijven".

## v1.4.11 — 2026-12-21

- Cursuspagina en lesscherm (#210): cursus met beeld, voortgangsring en één knop "Verder: les N", modules om open te klappen met genummerde lesregels (klaar / nu / wacht op leraar), beloning opzij; elke les heeft een eigen scherm met kruimelpad, "Les N van M" en een onderbalk "Les afronden en verder"; het opdrachtscherm toont eerst wat je moet doen, dan de status met feedback van de leraar (naam en initialen) en eerdere inzendingen ingeklapt.

## v1.4.10 — 2026-12-21

- Speelsheid en scorebord per klas: elke klas staat op "rustig" of "feest" (de school kiest, de leerling mag zelf wisselen op zijn profiel), het scorebord toont alleen de eigen klas met ook "deze maand", een school kan het scorebord uitzetten, en cursusbeelden krijgen hun kleur op volgorde van aanmaken zonder de kleur van het thema.

## v1.4.9 — 2026-12-21

- Gedeelde onderdelen voor Kademe 2.0: paginakop met acties, toestandkaart, cijfertegel, cursuskaart, lesregel, voortgangsbalk met "4 van 6", levelring, trofee, klasbadge, resultaatkaart, onderbalk, lijst (tabel op desktop, kaarten op de telefoon) en meer-menu, plus een focusring van 3px overal; schermafbeeldingstests uitgebreid met een staalkaart, een leerling halverwege, de 404-pagina, een ongeldige link en platformbeheer.

## v1.4.8 — 2026-12-21

- Privacyverklaring bevestigen: na het aanmelden bevestigt iedereen eerst met een vinkje dat de privacyverklaring gelezen is; zonder bevestiging opent de leeromgeving en het beheer niet. Versie en tijdstip worden bewaard, en na een wijziging van de verklaring vraagt Kademe het opnieuw (#228).

## v1.4.7 — 2026-12-20

- Cursusbeeld: elke cursus krijgt vast een eigen beeld uit kleur en geometrisch motief (8 kleuren × 6 motieven) op Mijn cursussen en in de catalogus (demo-cursussen houden een vaste id); iconenset uitgebreid tot 59 iconen.

## v1.4.6 — 2026-12-20

- Beheerzijbalk in groepen: Lesgeven, Mijn school en Platform, met een kopje per groep, ruimere menuregels (44px hoog) en een lijn tussen de groepen. Schermafbeeldingstests mogen nog maar 100 pixels afwijken, zodat ook kleine wijzigingen op lange pagina's opvallen.

## v1.4.5 — 2026-12-20

- Kaarten en statuslabels in Tegel-stijl: kaarten met rand 2px, afronding 16px en vaste binnenruimte (20px op telefoon, 24px op desktop); elk statuslabel heeft nu een icoon naast de kleur.

## v1.4.4 — 2026-12-20

- Invoervelden in Tegel-stijl: één stijl voor alle tekstvelden, keuzelijsten en tekstvakken (rand 2px met 3:1 contrast, afronding 12px, 48px hoog, 44px in beheer), duidelijke focus, fout- en uitgeschakelde status, en een leesbare keuzepijl in donker.

## v1.4.3 — 2026-12-20

- Knoppen in Tegel-stijl: eigen rand van 2px, afronding 12px, 44px hoog (48px voor leerlingen), primaire knop met onderschaduw die inzakt bij klikken, zichtbaar uitgeschakeld en 12px ruimte tussen knoppen.

## v1.4.2 — 2026-12-20

- Nieuwe kleuren van Kademe 2.0 in de hele app: alle losse kleuren gebruiken nu de designtokens, donker is dekkend (geen glas of gloed), invoervelden hebben een duidelijker rand en beloningen houden in elk thema hun brons-, zilver- en goudkleur; de oude themagenerator is weg.

## v1.4.1 — 2026-12-20

- Designtokens voor Kademe 2.0 (kleur per thema en modus, ruimteschaal, afronding, medailles) met een test die elk kleurpaar op WCAG 2.2 AA controleert; nog niets zichtbaar veranderd.

## v1.4.0 — 2026-12-20

- Kademe 2.0 start: schermafbeeldingstests leggen 53 schermen (sleutelpagina's in alle thema's, NL/TR, desktop en telefoon) vast als nulmeting; lijsten met gelijke datum krijgen een vaste volgorde.

## v1.3.6 — 2026-12-19
- Op een telefoon is het gebruikersmenu uit de bovenbalk weg: naam, rol en de keuzes (taal, kleur, licht/donker, Uitloggen) staan alleen nog onderaan het menu.

## v1.3.5 — 2026-12-18
- Mobiel menu schermvullend en scrollbaar, met taal, kleur, licht/donker en Uitloggen erin; het gebruikersmenu klapt op iPhone niet meer dicht voordat een keuze aankomt.

## v1.3.4 — 2026-12-17
- Klasboek telt mee voor XP en trofeeën (#199, LMS-166): aanwezig 5 XP, te laat 3 XP; trofeeën Present, Trouwe leerling, Altijd paraat en tweede platina Een jaar lang present; demoschool met klasboek; kopbalk van de leeromgeving op tablet op één regel.

## v1.3.3 — 2026-12-17
- Weekoverzicht van het klasboek voor leerling en ouder (#198, LMS-165): menu Klasboek in de leeromgeving met per klas de lessen van de week, huiswerk, eigen aanwezigheid en de teller van dit schooljaar.

## v1.3.2 — 2026-12-17
- Klasboek voor de leraar (#197, LMS-164): menu Klasboek met lessen per klas en per week, lesnotitie, huiswerk en aanwezigheid; de platformbeheerder zet het klasboek per school aan op de pagina Scholen.

## v1.3.1 — 2026-12-17
- Klasboek backend (#196, LMS-163): API voor lessen, aanwezigheid en het weekoverzicht van de leerling; de platformbeheerder schakelt de module per school; een klas met aanwezigheid verwijdert alleen schoolbeheerder of directeur; aanwezigheid in de gegevensexport.

## v1.3.0 — 2026-12-17
- Start epic Klasboek (#194, LMS-162): database voor lesmomenten per klas (lesnotitie, huiswerk) en aanwezigheid per leerling, schakelaar per school (standaard uit), rechten en auditacties. Nog niets zichtbaar.

## v1.2.15 — 2026-12-16
- Afhankelijkheden bijgewerkt (Dependabot #180-#186: Next.js 16.5, Prisma 7.10, TypeScript 6, @types/node 26, GitHub Actions v6/v7); `docs/IDEEEN.md` opgeschoond. De ontwikkelindicator van Next.js staat uit (`devIndicators: false`), omdat Next.js 16.5 daarin een extra statusmelding toont.

## v1.2.14 — 2026-12-16
- Voorbereiding op een privé repo: de browsersuite draait alleen nog op PR's, een nieuwe push stopt de vorige run, rapporten alleen bij een fout; uitleg in `docs/github-prive.md`.

## v1.2.13 — 2026-12-16
- De scholenpagina is alleen nog voor de platformbeheerder; de schoolnaam wijzigt alleen de directeur (op het dashboard), niet meer de schoolbeheerder.

## v1.2.12 — 2026-12-16
- Volledige ZAP-scan verwerkt in het auditrapport; header `Cross-Origin-Resource-Policy: same-origin` toegevoegd.

## v1.2.11 — 2026-12-16
- Pentest: een schoolbeheerder kan de directeur en andere schoolbeheerders niet meer wijzigen, (de)activeren, verwijderen of exporteren (SA-11); nieuwe e2e-pentestmatrix.

## v1.2.10 — 2026-12-15
- ZAP-scan op staging verwerkt in het auditrapport; de header `X-Powered-By` is weg (SA-10).

## v1.2.9 — 2026-12-15
- Beveiligingsscan: handmatige GitHub-workflow die OWASP ZAP (baseline of full) tegen staging draait, met rapport als artefact.

## v1.2.8 — 2026-12-15
- Dependabot aangezet (SA-08): wekelijks updates voor npm-pakketten (minstens 7 dagen oud, kleine updates gegroepeerd) en maandelijks voor GitHub Actions.

## v1.2.7 — 2026-12-15
- Bewaartermijnen (#170, LMS-160): leden die 12 maanden gedeactiveerd zijn worden automatisch verwijderd (lijst 30 dagen vooraf in het ledenbeheer); afgesloten meldingen na 2 jaar, AI-logboek na 1 jaar en verlopen sessies, uitnodigingen en herstellinks via `pnpm db:retention-cleanup`.

## v1.2.6 — 2026-12-15
- Wachtwoord vergeten (#162, LMS-152): herstellink via het aanmeldscherm of door de schoolbeheerder/directeur, eenmalig en 1 uur geldig, mail in NL en TR; na herstel is de persoon overal afgemeld.

## v1.2.5 — 2026-12-15
- Recht op inzage en vergetelheid (#169, LMS-159): leden downloaden hun eigen gegevens, de school kan dat voor een lid (in het auditlog), en wie in geen enkele school meer lid is, wordt na verwijderen helemaal gewist.

## v1.2.4 — 2026-12-15
- AVG-dossier als concept in docs/avg/ (#168, LMS-158): verwerkersovereenkomst, register van verwerkingen, subverwerkers, datalekprocedure, DPIA-afweging, minderjarigen en algemene voorwaarden (Belgisch recht, GBA).

## v1.2.3 — 2026-12-15
- Privacy- en cookieverklaring in NL en TR op /privacy, met een link op het aanmeldscherm en in het gebruikersmenu (#167, LMS-157); alleen noodzakelijke cookies, dus geen banner.

## v1.2.2 — 2026-12-15
- Rolproef per rol als e2e-test (#166, LMS-156). Gevonden en gedicht: een leerling kon de namen en e-mailadressen van alle leden van de school opvragen; nu ziet een leerling alleen zichzelf en van klasgenoten alleen de naam.

## v1.2.1 — 2026-12-15
- Beveiligingsheaders op elke pagina en API-route (#165, LMS-155): Content-Security-Policy, HSTS in productie, X-Frame-Options, Referrer-Policy, Permissions-Policy; geüploade afbeeldingen en video's worden in een sandbox geserveerd.

## v1.2.0 — 2026-12-15
- Start epic beveiliging en AVG (#163): eigen beveiligingsaudit met rapport in docs/security-audit-2026-12.md (#164, LMS-154); Next.js bijgewerkt naar 16.4.6 tegen bekende kritieke lekken, en veilige versies van zod en source-map-js.

## v1.1.9 — 2026-12-13
- Dialoog van een melding in de Wachtrij meldingen hersteld (#160, LMS-151): status, prioriteit, soort en epic zijn weer zichtbaar en de dialoog scrolt weer, zodat reageren, interne notities en verwijderen bereikbaar zijn.

## v1.1.8 — 2026-12-13
- Meldingen bekijken kan alleen nog de directeur (eigen school) en de platformbeheerder; leraren en schoolbeheerders melden alleen (geen menu Meldingen meer, geen link naar de melding na versturen). In de leeromgeving volgt het actieve menu-item het adres (ook cursus-, quiz- en taakpagina's), en supportlink en versienummer staan gecentreerd onderaan de zijbalk.

## v1.1.7 — 2026-12-13
- Taal, kleur, licht/donker en Uitloggen staan voor alle rollen in één gebruikersmenu met een driehoekje rechts in de bovenbalk; versienummer en Melden blijven onderaan in de zijbalk. Het meldvenster heeft een thema-dropdown voor de soort melding, een vaste knoppenbalk met Versturen en is in de donkere modus weer dekkend (twee niet-afgesloten regels in themes.css braken sinds v1.1.6 alle donkere stijlen daarna).

## v1.1.6 — 2026-12-12
- UI-audit opgelost: thema-kleuren kloppen in licht en donker (dialogen, keuzelijsten, achtergronden, rode knoppen), Inter wordt echt geladen, keuzelijsten, knoppen, bestandkiezers, tabellen, quizweergave en het scorebord zijn gelijkgetrokken, cursus verwijderen staat onder Instellingen, op een smal scherm opent een menuknop een lade, het logo heeft een ster en aanmeldkaarten hebben een vaste kop met taalkeuze.

## v1.1.5 — 2026-12-12
- Uitleg in docs/monitoring.md hoe je de dagelijkse opruimtaak voor screenshots van meldingen op Railway aanzet; de taak staat voorlopig bewust uit.

## v1.1.4 — 2026-12-12
- Wachtrij meldingen (#150, LMS-146): de platformbeheerder beoordeelt op /feedback alle meldingen in de Regie-stijl: tellers, filters en sorteren, epics aanmaken en volgen, tot 100 meldingen tegelijk aan een epic koppelen of status en prioriteit geven, en per melding status, prioriteit, soort, epic en duplicaat zetten, reageren of een interne notitie schrijven. Rustige donkere modus voor de meldingsdialogen.

## v1.1.3 — 2026-12-12
- Meldknop en Meldingen (#149, LMS-145): leraren, schoolbeheerders en de directeur doen via de knop Melden bovenaan (en in de cursusvoorvertoning) een melding met beschrijving, bugvelden en screenshots (slepen, kiezen of plakken met Ctrl+V); pagina, browser, schermformaat, versie, taal en thema gaan automatisch mee. Onder Meldingen volgen ze status en tijdlijn en reageren ze; de directeur leest ook alle meldingen van de school.

## v1.1.2 — 2026-12-12
- Meldingen beoordelen, server (#148, LMS-144): de platformbeheerder heeft een wachtrij over alle scholen met filters (status, categorie, prioriteit, school, epic, zoeken op KD-nummer of titel), sorteren en tellers; wijzigt status, prioriteit en categorie, koppelt tot 100 meldingen tegelijk aan een epic, markeert duplicaten (altijd naar het origineel) en schrijft reacties of interne notities, alles met automatische tijdlijn. `pnpm db:feedback-cleanup` wist screenshots 6 maanden na afsluiten.

## v1.1.1 — 2026-12-12
- Meldingen indienen, server (#147, LMS-143): leraren, schoolbeheerders, de directeur en de platformbeheerder kunnen via de API een melding doen met automatische context, hun eigen meldingen en status volgen, reageren en tot 5 screenshots (PNG/JPEG/WEBP, max 5 MB) privé toevoegen. De directeur leest alle meldingen van de school; leerlingen worden geweigerd. De schermen volgen.

## v1.1.0 — 2026-12-12
- Start epic meldingen en tickets (#145, LMS-142): database voor meldingen (bug, feature, wijziging, UX, vraag, fout in lesinhoud) met status, prioriteit, epics, duplicaten, reacties en privé-screenshots, plus de rechten om te melden (leraar en hoger) en om alle meldingen van de school te lezen (directeur). Nieuw versieschema: MINOR per epic, PATCH per ticket.

## v1.0.26 — 2026-12-12
- Leerhistoriek bij quizwijzigingen (#66, deel 2): elke quizpoging bewaart een kopie van de vragen zoals de leerling ze zag. Past de leraar de quiz later aan, dan kijkt de leraar open antwoorden nog na op de oorspronkelijke vraag en het oorspronkelijke voorbeeldantwoord. Bestaande pogingen kregen de huidige vragen als kopie.

## v1.0.25 — 2026-12-12
- Leerhistoriek bij verwijderen (#66, deel 1): een les, module of cursus waar leerlingen al aan werkten, kan alleen nog door de directeur, schoolbeheerder of platformbeheerder verwijderd worden, na een waarschuwing met wat er verloren gaat (bij een cursus ook de cursusnaam intypen). Leraren verwijderen lege conceptinhoud zoals voorheen; elke verwijdering met leerlingwerk staat in het auditlog.

## v1.0.24 — 2026-12-12
- Monitoring en support (#46): `/api/health` meldt of de app en de database werken (200 of 503, zonder gevoelige details) voor de hostinghealthcheck en een uptime-monitor. Met `SUPPORT_EMAIL` staat onderaan de beheerzijbalk een link "Hulp nodig? Mail support".

## v1.0.23 — 2026-12-12
- Regels vastgelegd: `docs/REGELS.md` beschrijft alle regels van het platform (rollen en rechten, scholen, uitnodigingen, cursussen, XP, trofeeën, klasbadges, certificaten, auditlog, e-mail en AI) in schooltaal en wordt bij elke wijziging bijgewerkt. `docs/IDEEEN.md` houdt ideeën voor later bij.

## v1.0.22 — 2026-12-12
- Auditlog (LMS-058, #44): de directeur en de platformbeheerder zien onder Auditlog wie wat wijzigde in de school (leerlingen, klassen, cursustoegang, klasbadges), met filter per actie. Regels worden 1 jaar bewaard; `pnpm db:audit-cleanup` verwijdert oudere regels.

## v1.0.21 — 2026-12-08
- Platformbeheerder met volledige toegang (LMS-141, #138): de enige platformbeheerder opent elke school, ook een inactieve, met directeursrechten zonder lidmaatschap. Hij verschijnt niet in leerlingen- of lerarenlijsten, staat in de kop als "Platformbeheerder", kan ook directeuren aanstellen of wijzigen en zijn acties staan in het auditlog.

## v1.0.20 — 2026-12-08
- Demoschool met klasbadges (LMS-140): de seed van Weekendschool Yıldız zet nu zes klasbadges klaar (zoals Surah Al-Fatiha, Ayat al-Kursi en Gebedsdua's), uitgereikt door de leraren, met badges die altijd gelden, jaarlijks gelden, binnenkort gecontroleerd moeten worden of al verlopen zijn.

## v1.0.19 — 2026-12-08
- Klasbadges met jaarlijkse controle (LMS-140, #134, deel 2): een klasbadge kan een geldigheid krijgen (standaard 12 maanden na de laatste goedkeuring). Een maand voor het einde staat de leerling bij Te controleren, waar de leraar de badge opnieuw goedkeurt of niet verlengt. Zonder nieuwe goedkeuring vervalt de badge: de leerling ziet hem grijs als verlopen en houdt de XP. Opnieuw toekennen of goedkeuren maakt hem weer geldig.

## v1.0.18 — 2026-12-08
- Klasbadges (LMS-140, #134, deel 1): leraren, schoolbeheerders en de directeur maken onder Klasbadges eigen badges (naam in NL en TR, icoon, brons/zilver/goud) voor prestaties in de klas, zoals een dua of surah uit het hoofd leren, en kennen ze per klas toe aan leerlingen met een optionele notitie. De leerling ziet de badge op het profiel en krijgt XP (15/40/100); intrekken kan ook. Geldigheid en jaarlijkse controle volgen in deel 2.

## v1.0.17 — 2026-12-08
- Demoschool (LMS-139, #132): `pnpm demo:seed` bouwt de fictieve Weekendschool Yıldız met directeur, schoolbeheerder, 3 leraren, 4 klassen, 24 leerlingen, 5 cursussen (quiz, toets, examen, kruiswoordraadsel, opdrachten) en tien weken voortgang met XP, trofeeën, badges en certificaten. Herhaalbaar, alleen met bevestiging, nooit in productie en zonder e-mails.

## v1.0.16 — 2026-12-08
- Thema voor iedereen (LMS-138, #130): kleur en licht/donker gelden nu op alle pagina's, ook voor leraren, schoolbeheerders en de directeur, met de keuze ook in de beheerzijbalk. Light mode gebruikt geen kleurverlopen meer maar een effen groen, blauw of paars.

## v1.0.15 — 2026-12-08
- Kruiswoordraadsel maken met AI (LMS-135, #113, deel 2): in het AI-paneel kies je Kruiswoordraadsel. De AI levert alleen woorden en omschrijvingen uit de gekozen lessen; onbruikbare of dubbele woorden vallen weg en het rooster bouwt het platform zelf. Keuzelijsten in de quizbouwer hebben nu dezelfde stijl als de andere velden.

## v1.0.14 — 2026-12-08
- Kruiswoordraadsel, handmatig (LMS-135, #113, deel 1): in de quizbouwer kies je de soort Kruiswoordraadsel en vul je 3 tot 30 woorden met een omschrijving in. Het platform bouwt zelf het rooster; de leerling vult het in de browser in (ook met de pijltjestoetsen). Elk goed woord is een punt en het telt mee zoals een quiz (slaaggrens, pogingen, badge en XP). Woorden maken met AI volgt in een volgende versie.

## v1.0.13 — 2026-12-08
- Toets en examen maken met AI (LMS-134, #112, deel 2): in het AI-paneel van de quizbouwer kies je Quiz, Toets of Examen. Een toets of examen kan tot 30 lessen of de hele cursus als bron gebruiken; een examen telt tot 40 vragen. De AI verdeelt de vragen over alle gekozen lessen; de leraar controleert en slaat zelf op.

## v1.0.12 — 2026-12-08
- Lichte en donkere modus (LMS-137, #124): leerlingen kiezen apart een kleur (Gece & Altın, Lacivert & Turkuaz, Mor & Nar) en met de zon/maan-knop licht of donker. Lacivert & Turkuaz en Mor & Nar hebben nu ook een lichte versie; eerdere keuzes blijven behouden.

## v1.0.11 — 2026-12-08
- Toets en examen, handmatig (LMS-134, #112, deel 1): in de quizbouwer kiest de leraar de soort Quiz, Toets (tot 20 vragen) of Examen (tot 40 vragen) en optioneel een maximum aantal pogingen (1 tot 10). Een toets of examen heeft altijd een slaaggrens. De leerling ziet de soort en welke poging het is; na de laatste poging verdwijnt Opnieuw proberen. Toets of examen maken met AI volgt in een volgende versie.

## v1.0.10 — 2026-12-08
- Meer vraagtypen in quizzen (LMS-133, #111): naast één juist antwoord ook meerdere juiste antwoorden, waar/onwaar en open vragen. Open vragen kijkt de leraar na op de quizpagina; tot dan staat de poging op "Wordt nagekeken" en telt ze niet mee voor slagen, badge of XP. Werkt in de handmatige quizbouwer en bij Quiz maken met AI (de leraar kiest welke vraagtypen de AI mag gebruiken).

## v1.0.9 — 2026-12-08
- Goedkeuring voor AI-cursussen: een cursus met AI-inhoud (AI-cursusopzet, toegepaste AI-quiz of AI-taak) kan pas gepubliceerd worden als een schoolbeheerder of de directeur de AI-inhoud heeft goedgekeurd. Nieuwe AI-inhoud trekt de goedkeuring weer in.

## v1.0.8 — 2026-12-08
- Kleurthema's (LMS-136, #120): leerlingen kiezen in de kop van de leeromgeving tussen Licht en drie donkere thema's (Gece & Altın, Lacivert & Turkuaz, Mor & Nar). De kiezer toont alleen kleurbolletjes en de keuze wordt per toestel onthouden, net als de taal. Het platform heet nu Kademe, met een eigen logo (drie stijgende treden en een gouden ster).

## v1.0.7 — 2026-12-08
- Cursus maken met AI (LMS-132, #110): bij Cursus aanmaken geeft de leraar een onderwerp, leerjaar, leerdoelen en eventueel een pdf op. De AI maakt een voorbeeld met modules en tekstlessen; pas bij Cursus aanmaken wordt het een conceptcursus die de leraar verder aanpast. Het document wordt niet bewaard.

## v1.0.6 — 2026-12-08
- Taak maken met AI (LMS-131, #109): bij een taakles in een conceptcursus maakt de AI uit tekst- of pdf-lessen een opdracht voor de leerling en beoordelingscriteria voor de leraar. De leraar past alles aan en slaat pas daarna op. Criteria zijn alleen zichtbaar voor leraren en staan bij het beoordelen van inzendingen.

## v1.0.5 — 2026-12-07
- Quiz maken met AI (LMS-130, #108): in de quizbouwer kiest de leraar tekst- of pdf-lessen, het aantal vragen, de moeilijkheid en de taal (NL/TR). De AI maakt een concept dat de leraar nakijkt en pas bij opslaan overneemt. Opgeslagen concepten worden in het logboek als toegepast gemarkeerd.

## v1.0.4 — 2026-12-07
- Trofeeën en badgeniveaus (LMS-127, #116): leerlingen verdienen benoemde trofeeën in brons, zilver en goud, en een platina-trofee voor alle trofeeën samen. Cursusbadges en certificaten krijgen brons, zilver of goud op basis van de quizscores. Trofeeën geven extra XP en staan in een trofeeënkast op het profiel.

## v1.0.3 — 2026-12-07
- AI-fundament (LMS-129, #107): schoolbeheer zet de AI-assistent aan, kiest een maandbudget en een daglimiet per leraar en ziet het verbruik. Elke AI-generatie komt als concept in een logboek met tokens en kosten. Standaardmodel Claude Sonnet 5.5; zonder API-sleutel blijft alles uit.

## v1.0.2 — 2026-12-07
- XP en levels (LMS-126, #105): leerlingen verdienen XP met lessen, quizzen, opdrachten, badges en certificaten en stijgen van level 1 tot 99. Profiel toont level en voortgang; het scorebord rangschikt op XP (deze week of altijd) met top 10 en eigen plaats.

## v1.0.1 — 2026-12-07
- Schooltaal in alle zichtbare teksten, in het Nederlands en het Turks: school, leerling, klas, directeur, schoolbeheerder en leraar (LMS-128, #104, #106).

## v1.0 — 2026-12-07
- Eerste versie van het LMS-platform.
