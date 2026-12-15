# Register van verwerkingen (Kademe als verwerker)

> **Concept**, artikel 30 lid 2 AVG. Stand december 2026 (v1.2.x).

**Verwerker**: Kademe, [adres], [ondernemingsnummer], contact: [e-mailadres support].
**Verwerkingsverantwoordelijken**: de scholen die Kademe gebruiken (lijst bijhouden in bijlage).

| Nr | Verwerking | Betrokkenen | Gegevens | Bewaartermijn | Opslag |
| --- | --- | --- | --- | --- | --- |
| 1 | Accounts en aanmelden | Leerlingen, leraren, schoolbeheerders, directeur | Naam, e-mail, wachtwoord-hash, sessies, rol | Zolang het lid actief is; sessies 7 dagen | Railway (database) |
| 2 | Ledenbeheer van de school | Idem | Klas, functie, afdeling, telefoon, leerlingnummer (optioneel) | Tot de school het lid verwijdert | Railway |
| 3 | Uitnodigingen en wachtwoordherstel | Idem | E-mail, token-hash, vervaldatum | Token vervalt; e-mail via de e-maildienst | Railway, e-maildienst |
| 4 | Leren en voortgang | Leerlingen | Voltooide lessen, quizpogingen en antwoorden, opdrachten en feedback van de leraar | Tot de school de leerling verwijdert (termijn: zie #170) | Railway |
| 5 | Gamification en bewijzen | Leerlingen | XP, levels, trofeeën, cursusbadges, klasbadges, certificaten, scorebord | Idem | Railway |
| 6 | Profielfoto | Leerlingen | Foto (optioneel, door de leerling zelf) | Tot verwijderen | Railway |
| 7 | Auditlog | Directeur, schoolbeheerders, leraren (wie iets wijzigde) | Wie, wat, wanneer, welk object | 1 jaar | Railway |
| 8 | Meldingen (feedback) | Leraren, schoolbeheerders, directeur | Tekst, context (pagina, rol, browser), screenshots | Tekst blijft; screenshots 6 maanden na afsluiten | Railway |
| 9 | AI-cursusassistent | Leraren | Wie genereerde wat (logboek); inhoud gaat naar Anthropic | Logboek: zie #170 | Railway, Anthropic (alleen lesinhoud) |
| 10 | Inlogbeveiliging | Iedereen die inlogt | Hash van e-mail en IP-adres, aantal pogingen | 5 minuten | Railway |

**Beveiligingsmaatregelen**: zie bijlage A van de [verwerkersovereenkomst](verwerkersovereenkomst.md) en `docs/security-audit-2026-12.md`.
**Doorgifte buiten de EER**: zie [subverwerkers.md](subverwerkers.md).
