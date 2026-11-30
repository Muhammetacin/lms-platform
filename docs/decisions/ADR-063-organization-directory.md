# ADR-063 — Organisatiekeuze en organisatiebeheer

## Besluit

Het LMS houdt de gekozen organisatie bij in een HttpOnly-cookie voor de
browsersessie. De server verifieert bij elk verzoek het actieve lidmaatschap
en de status van de organisatie. Zonder geldige keuze geldt het oudste actieve
lidmaatschap in een beschikbare organisatie. Aan- en uitloggen wissen de keuze.

De tenant-API vergelijkt de organisatie waarvoor de pagina werd geladen met
de actuele organisatie van het verzoek. Bij een expliciete keuze is die context
verplicht voor wijzigingen. Een tabblad dat nog op de oude organisatie staat
kan daardoor geen wijziging in de nieuwe organisatie opslaan.

De platformbeheerrol is een afzonderlijk accountkenmerk dat standaard uitstaat.
Een platformbeheerder kan de organisatiecatalogus beheren. Toegang tot cursussen,
medewerkers en overige tenantgegevens vereist het gewone actieve lidmaatschap.
De platformbeheerder die een organisatie aanmaakt krijgt daar een eigenaarslidmaatschap.
Organisatiebeheerders en eigenaars kunnen hun eigen actieve organisatie hernoemen.

Verwijderen zet een archiefdatum. Dit bewaart lidmaatschappen, cursussen,
leerhistoriek en auditgebeurtenissen. Gearchiveerde organisaties kunnen geen
tenantcontext meer leveren en hun uitnodigingen zijn onbruikbaar zolang ze
gearchiveerd zijn. Alleen de platformbeheerder kan een organisatie herstellen.
De lifecycle-wijzigingen en bijbehorende auditgebeurtenis worden samen opgeslagen.

## Verificatie

De geïsoleerde browserproeven in
`tests/e2e/organization-directory.spec.ts` controleren wisselen, afscherming,
wijzigingen vanuit een oud tabblad en de volledige beheerflow met herstel.
