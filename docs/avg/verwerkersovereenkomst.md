# Verwerkersovereenkomst (model)

> **Concept**, geen juridisch advies. Velden tussen `[...]` invullen per school.

**Tussen**

1. **[Naam school / inrichtende macht]**, met zetel te [adres], ondernemingsnummer [...], vertegenwoordigd door [naam directeur], hierna "de school" (verwerkingsverantwoordelijke);
2. **Kademe**, [rechtsvorm], met zetel te [adres], ondernemingsnummer [...], vertegenwoordigd door Muhammet [achternaam], hierna "Kademe" (verwerker).

## 1. Onderwerp
Kademe stelt het leerplatform Kademe ter beschikking van de school. Daarbij verwerkt Kademe persoonsgegevens in opdracht van de school. Deze overeenkomst regelt die verwerking volgens artikel 28 van de Algemene Verordening Gegevensbescherming (AVG).

## 2. Welke gegevens, van wie en waarom
- **Betrokkenen**: leerlingen, leraren, schoolbeheerders en de directeur van de school.
- **Gegevens**: naam, e-mailadres, rol, klas, optioneel telefoonnummer, functie, groep en leerlingnummer; profielfoto (optioneel); leervoortgang, quizantwoorden en -scores, ingediende opdrachten en feedback, aanwezigheid en opmerkingen in het klasboek (als de school dat gebruikt), XP, trofeeën, badges en certificaten; de keuze om beloningen aan de klas te tonen; de bevestiging van de privacyverklaring (versie en tijdstip); inloggegevens (wachtwoord alleen als versleutelde hash); auditlog van acties van beheerders; meldingen met eventuele screenshots.
- **Doel**: het aanbieden van lessen, het opvolgen van leervoortgang, het toekennen van badges en certificaten, en het beheer van het platform. Niets anders.
- **Bijzondere gegevens**: dat een leerling bij deze school hoort of een badge voor een surah kreeg, kan iets zeggen over geloof. De school bepaalt welke uitzondering van art. 9 AVG daarvoor geldt [jurist]. Verder zet de school geen gegevens over gezondheid, godsdienst of andere bijzondere categorieën (art. 9 AVG) in vrije tekstvelden, tenzij nodig voor het onderwijs en vooraf afgesproken. Lesinhoud over godsdienst is geen persoonsgegeven.

## 3. Verplichtingen van Kademe
1. Verwerkt de gegevens alleen op schriftelijke instructie van de school (deze overeenkomst en het gebruik van het platform gelden als instructie).
2. Gebruikt de gegevens nooit voor eigen doeleinden, reclame, profilering of verkoop, en traint er geen AI-modellen mee.
3. Zorgt dat iedereen met toegang (alleen Muhammet als platformbeheerder) gebonden is aan geheimhouding.
4. Neemt passende technische en organisatorische maatregelen (zie bijlage A).
5. Helpt de school bij verzoeken van betrokkenen (inzage, verbetering, verwijdering, overdraagbaarheid) en bij een DPIA.
6. Meldt een datalek **zonder onredelijke vertraging en uiterlijk binnen 48 uur** na ontdekking aan de school, zodat de school binnen 72 uur kan melden aan de GBA (zie [datalekprocedure.md](datalekprocedure.md)).
7. Verleent medewerking aan een redelijke audit door of namens de school, maximaal één keer per jaar en na afspraak.

## 4. Subverwerkers
De school geeft algemene toestemming voor de subverwerkers in [subverwerkers.md](subverwerkers.md). Kademe meldt een nieuwe of vervangen subverwerker minstens 30 dagen vooraf; de school kan binnen die termijn gemotiveerd bezwaar maken. Kademe legt dezelfde verplichtingen op aan elke subverwerker.

## 5. Doorgifte buiten de EER
Gegevens worden zo veel mogelijk in de EU opgeslagen. Waar een subverwerker gegevens buiten de Europese Economische Ruimte verwerkt, gebeurt dat alleen met een geldige grondslag (adequaatheidsbesluit zoals het EU-US Data Privacy Framework, of standaardcontractbepalingen).

## 6. Duur en einde
De overeenkomst loopt zolang de school het platform gebruikt. Bij het einde kiest de school binnen 30 dagen tussen een export van haar gegevens of verwijdering. De directeur kan die export ook op elk moment zelf downloaden op het dashboard (zipbestand met CSV, JSON en de lesbestanden). Daarna verwijdert Kademe alle gegevens van de school binnen 60 dagen, ook uit back-ups bij hun gewone rotatie, tenzij de wet bewaring verplicht.

## 7. Aansprakelijkheid
Elke partij is aansprakelijk volgens artikel 82 AVG. [Beperking van aansprakelijkheid, bijvoorbeeld tot het bedrag dat de school in de laatste 12 maanden betaalde, af te stemmen.]

## 8. Toepasselijk recht
Belgisch recht. Geschillen: rechtbank van [arrondissement].

Opgemaakt te [plaats] op [datum], in twee exemplaren.

| Voor de school | Voor Kademe |
| --- | --- |
| [naam, functie, handtekening] | [naam, handtekening] |

## Bijlage A: beveiligingsmaatregelen
- Versleutelde verbinding (HTTPS, HSTS) en beveiligingsheaders.
- Wachtwoorden alleen als scrypt-hash; minimaal 12 tekens; beperking van inlogpogingen.
- Sessies in een `HttpOnly`/`Secure`-cookie: 7 dagen geldig na het laatste bezoek, uiterlijk 30 dagen na het aanmelden; alleen een hash in de database.
- Tweestapslogin met een code uit een app: voor de platformbeheerder aan vóór de eerste echte leerling in Kademe staat, voor de directeur en de schoolbeheerders verplicht tenzij de platformbeheerder dat voor de school uitzet. Een toestel kan 7 dagen onthouden worden.
- Strikte scheiding tussen scholen: elk verzoek wordt getoetst aan een actief lidmaatschap.
- Rechten per rol (leerling, leraar, schoolbeheerder, directeur); één platformbeheerder. Leerlingen zien van klasgenoten alleen naam, klas en level, tenzij de leerling zelf zijn beloningen toont.
- Auditlog van beheeracties, 1 jaar bewaard.
- Uploads gecontroleerd op type en inhoud, privé en niet in de cache.
- Dagelijkse back-ups bij de hostingprovider; jaarlijkse herstelproef (#45). [Nog niet waar op 27 december 2026: aanzetten en testen vóór ondertekening.]
- Afhankelijkheden worden opgevolgd op bekende lekken (beveiligingsaudit december 2026).
