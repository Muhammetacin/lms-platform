# Leerhistoriek bij inhoudswijzigingen (issue #66)

Wat gebeurt er met het werk van leerlingen als een leraar een cursus achteraf verandert? Besloten door Muhammet op 2026-12-12.

| # | Situatie | Regel |
|---|---|---|
| 1 | Les verwijderen waar leerlingen al aan werkten | Mag echt gewist worden, maar pas na een waarschuwing die toont wat er verloren gaat. |
| 2 | Slaaggrens van een quiz wijzigen | De nieuwe grens geldt voor iedereen, ook voor eerdere pogingen. |
| 3 | Quizvragen wijzigen na pogingen | Elke poging bewaart een kopie van de vragen en antwoorden zoals ze toen waren (`QuizAttempt.questions`). |
| 4 | Uitgereikte badges en certificaten | Blijven altijd geldig, wat er ook aan de cursus verandert. |
| 5 | Nieuwe les in een al afgeronde cursus | De cursus telt weer als onvolledig; het certificaat blijft. |
| 6 | Cursus definitief verwijderen | Mag na een dubbele bevestiging (cursusnaam intypen); alles verdwijnt. |
| 7 | Wie mag inhoud met leerlinghistoriek verwijderen | Alleen de directeur, de schoolbeheerder en de platformbeheerder. |

## Wat telt als leerlinghistoriek

Afgeronde lessen, ingeleverde taken (met beoordeling), quizpogingen, inschrijvingen en uitgereikte badges of certificaten.
XP wordt afgeleid uit dit werk en verdwijnt dus mee.

## Hoe het werkt

- Een les, module of cursus zonder leerlinghistoriek verwijdert een leraar zoals voorheen.
- Een gepubliceerde cursus moet eerst offline gezet worden; dat blijft ongewijzigd.
- `DELETE` zonder bevestiging geeft bij historiek:
  - `403 learner_history_delete_forbidden` voor een leraar,
  - `409 learner_history_confirmation_required` voor directeur, schoolbeheerder en platformbeheerder,
  - steeds met `impact`: aantallen leerlingen, afgeronde lessen, taken, quizpogingen, inschrijvingen en bewijzen.
- Les en module: opnieuw versturen met `{ "confirmLearnerHistory": true }`.
- Cursus: opnieuw versturen met `{ "confirmTitle": "<cursusnaam>" }`; een verkeerde naam geeft `409 course_title_mismatch`.
- Recht: `DELETE_LEARNER_HISTORY` (rol ADMIN of hoger).
- Elke verwijdering met historiek komt in het auditlog (`LESSON_/MODULE_/COURSE_DELETED_WITH_HISTORY`).

Regels 2, 4 en 5 werkten al zo; de punten zijn hier vastgelegd zodat ze niet per ongeluk veranderen.

## Kopie van de quizvragen (deel 2)

- Bij elke ingeleverde poging slaat het platform de vragen op in `QuizAttempt.questions` (soort, vraag, opties, juiste antwoorden, voorbeeldantwoord).
- Nakijken van open antwoorden gebruikt die kopie; ontbreekt ze, dan de huidige vragen.
- De migratie gaf bestaande pogingen de vragen zoals ze op dat moment in de quiz stonden.
