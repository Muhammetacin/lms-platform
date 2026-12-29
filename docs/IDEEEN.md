# Ideeën voor later

Dit is een lijst met ideeën die we in de toekomst misschien bouwen. Zolang een idee hier staat, is het **nog niet beslist en nog niet gebouwd**. Wat het platform nu doet, staat in `docs/REGELS.md`.

> **Onderhoud:** komt er een nieuw idee bij, dan zet je het hier met de datum. Wordt een idee een ticket, dan zet je het issuenummer erbij. Is het gebouwd, dan haal je het hier weg en komt de regel in `docs/REGELS.md`.

| Datum | Idee | Waarom | Stand |
| --- | --- | --- | --- |
| 2026-12-12 | **Auditlog archiveren** voordat de regels na 1 jaar gewist worden, bijvoorbeeld als export. | Oudere wijzigingen later nog kunnen nakijken. | Voorlopig niet gewenst (Muhammet, 2026-12-12). |
| 2026-12-21 | **Eén taal per titel**: aparte Nederlandse en Turkse velden voor cursus-, module- en lestitels, zodat een titel niet meer "Rekenen · Matematik" heet. | Kortere, rustigere titels op kaarten en in de les. | Beslist: eigen epic na v2.0.0 (Muhammet, 2026-12-21). Nog niet gebouwd. |
| 2026-12-21 | **Duur per les**, **"laatst geopend"**, **cursusbeeld zelf kiezen**, **huiswerk afvinken**, **trendpijlen op het scorebord**, **"nieuw sinds je laatste bezoek"** | Kwamen op de designtafel van het nieuwe design (epic #205), maar hoorden niet bij die epic. | Idee. |
| 2026-12-21 | **Pagina Handleiding in het menu**, met een eigen handleiding per rol (leerling, leraar, schoolbeheerder, directeur, platformbeheerder). | Uitleg altijd bereikbaar in de app zelf, niet alleen als los document voor de directeur. | Idee (Muhammet, 2026-12-21). |
| 2026-12-21 | **Online betalen in Kademe**: lesgeld via de app, en later misschien **premium cursussen** die een school of gezin apart koopt. Oudercontact blijft via het account van het kind lopen (de ouder kijkt mee met de voortgang van het kind); er komt dus geen apart ouderaccount. | Lesgeld innen zonder losse overschrijvingen, en een mogelijke extra inkomstenbron. | Idee, nog niet bouwen (Muhammet, 2026-12-21). |
| 2026-12-26 | **Geluid in een les**: een leraar voegt een geluidsfragment toe, bijvoorbeeld de uitspraak van een woord, een dua of een surah. | Leerlingen kunnen thuis luisteren en oefenen; past bij de klasbadges voor dua en surah. | Idee, nu niet dringend (Muhammet, 2026-12-26). |
| 2026-12-26 | **Engels als derde taal**: alle teksten in de app vertalen naar het Engels, en Engels in de taalkeuze zetten met de vlag van het Verenigd Koninkrijk. | Nog niet genoemd. | Idee, nog niet bouwen (Muhammet, 2026-12-26). Open punt: moet de marketingwebsite kademe.online ook Engels krijgen? |
| 2026-12-29 | **XP per leerling bewaren** als totaal (ook per week en per maand), in plaats van het telkens opnieuw te berekenen. | Het scorebord en het profiel openen dan nog sneller. Elke les, quiz, opdracht, badge en aanwezigheid moet het totaal dan bijwerken, en bij een nieuwe XP-regel moet alles opnieuw berekend worden. | Ticket #319 (LMS-209), voor later (Muhammet, 2026-12-29). Sinds v2.0.33 berekent het scorebord alleen de eigen klas. |
| 2026-12-16 | **Schoolkiezer** voor iemand die lid is van meerdere scholen. | Sinds v1.2.13 staat de scholenpagina alleen open voor de platformbeheerder, dus zo iemand kan niet meer zelf van school wisselen. | Idee. |

## Gebouwd of beslist

Deze ideeën stonden hier eerder en staan nu als regel in `docs/REGELS.md`:

- **Een hele school definitief wissen**: gebouwd in v2.0.27, enkel voor de platformbeheerder.
- **Wachtwoord vergeten/herstellen**: gebouwd in v1.2.6 (#162).
- **Gegevens van een leerling bewaren**: beslist en gebouwd in v1.2.7 (#170). Alles blijft bewaard zolang de leerling actief is; 12 maanden na deactiveren wordt het automatisch verwijderd.
- **AI-assistent als eigen werkplek** (mockup van 21-12-2026): gebouwd in v1.6.0 tot v1.6.5. Maken, eerder gemaakt en gebruik als percentage staan op de pagina AI-assistent; nakijken gebeurt in de gewone bouwer (REGELS hoofdstuk 10).
