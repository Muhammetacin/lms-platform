# Register van verwerkingen (Kademe als verwerker)

> **Concept**, artikel 30 lid 2 AVG. Stand december 2026 (v2.0.1).

**Verwerker**: Kademe, [adres], [ondernemingsnummer], contact: [e-mailadres support].
**Verwerkingsverantwoordelijken**: de scholen die Kademe gebruiken (lijst bijhouden in bijlage).

| Nr | Verwerking | Betrokkenen | Gegevens | Bewaartermijn | Opslag |
| --- | --- | --- | --- | --- | --- |
| 1 | Accounts en aanmelden | Leerlingen, leraren, schoolbeheerders, directeur | Naam, e-mail, wachtwoord-hash, sessies, rol | Zolang het lid actief is; 12 maanden na deactiveren verwijderd; verlopen sessies dagelijks gewist | Railway (database) |
| 2 | Ledenbeheer van de school | Idem | Klas, functie, groep, telefoon, leerlingnummer (optioneel) | Tot verwijderen, uiterlijk 12 maanden na deactiveren | Railway |
| 3 | Uitnodigingen en wachtwoordherstel | Idem | E-mail, naam van de leerling en de school (in de uitnodigingsmail), token-hash, vervaldatum | Uitnodiging 30 dagen na vervallen gewist, herstellink 24 uur na vervallen | Railway, e-maildienst |
| 4 | Leren en voortgang | Leerlingen | Voltooide lessen, quizpogingen en antwoorden, opdrachten en feedback van de leraar | Zolang de leerling actief is; 12 maanden na deactiveren verwijderd | Railway |
| 5 | Gamification en bewijzen | Leerlingen | XP, levels, trofeeën, cursusbadges, klasbadges (met notitie van de leraar), certificaten, scorebord; keuze om beloningen aan de klas te tonen | Idem | Railway |
| 6 | Profielfoto | Leerlingen | Foto (optioneel, door de leerling zelf) | Tot verwijderen | Railway |
| 7 | Auditlog | Directeur, schoolbeheerders, leraren (wie iets wijzigde) | Wie, wat, wanneer, welk object | 1 jaar | Railway |
| 8 | Meldingen (feedback) | Leraren, schoolbeheerders, directeur | Tekst, context (pagina, rol, browser), screenshots | Screenshots 6 maanden, tekst 2 jaar na afsluiten | Railway |
| 9 | AI-cursusassistent | Leraren | Wie genereerde wat (logboek); inhoud gaat naar Anthropic | Logboek 1 jaar; de inhoud van een voorstel dat niet is toegevoegd 30 dagen | Railway, Anthropic (alleen lesinhoud) |
| 10 | Inlogbeveiliging | Iedereen die inlogt | Hash van e-mail en IP-adres, aantal pogingen | 5 minuten | Railway |
| 11 | Bevestiging privacyverklaring | Iedereen die zich aanmeldt | Versie (datum) van de verklaring en tijdstip van bevestigen | Zolang het account bestaat | Railway |
| 12 | Klasboek (als de school het gebruikt) | Leerlingen; leraren (wie het invulde) | Aanwezig, te laat, gewettigd of ongewettigd afwezig per les, met een korte opmerking; lesnotitie en huiswerk van de klas | Zolang de leerling actief is; 12 maanden na deactiveren verwijderd | Railway |
| 13 | Tweestapslogin | Platformbeheerder, directeurs, schoolbeheerders | Versleutelde sleutel van de app, gehashte reservecodes, onthouden toestellen (alleen een hash) | Tot uitzetten; een onthouden toestel 7 dagen | Railway |

> **Let op:** de bewaartermijnen zijn gebouwd, maar het dagelijks wissen staat nog niet ingepland op de hosting. Zet dat aan vóór de start met echte leerlingen, anders kloppen de termijnen hierboven niet.

**Beveiligingsmaatregelen**: zie bijlage A van de [verwerkersovereenkomst](verwerkersovereenkomst.md) en `docs/security-audit-2026-12.md`.
**Doorgifte buiten de EER**: zie [subverwerkers.md](subverwerkers.md).
