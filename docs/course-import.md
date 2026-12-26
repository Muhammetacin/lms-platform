# Cursusbestand

Een cursusbestand is één JSON-bestand waaruit Kademe een complete conceptcursus maakt (`/admin/courses/new`, **Cursus uit een bestand laden**, of `POST /api/organizations/course-imports`). Rechten: `MANAGE_COURSES`. De code staat in `src/lib/course-import-core.ts`.

```json
{
  "format": "kademe-course",
  "version": 1,
  "title": "Titel van de cursus",
  "description": "Korte beschrijving of null",
  "award": "BADGE",
  "aiContent": true,
  "modules": [
    {
      "title": "Module 1",
      "description": null,
      "lessons": [
        { "title": "Lezen", "type": "TEXT", "text": "Lestekst" },
        { "title": "Kijken", "type": "VIDEO", "url": "https://example.com/video" },
        { "title": "Huiswerk", "type": "TASK", "text": "Wat de leerling doet", "criteria": ["Wat de leraar nakijkt"] },
        {
          "title": "Quiz",
          "type": "QUIZ",
          "quiz": {
            "kind": "QUIZ",
            "minimumScore": null,
            "maxAttempts": null,
            "questions": [{ "prompt": "Vraag", "options": ["A", "B"], "correctIndex": 0 }]
          }
        }
      ]
    }
  ]
}
```

- `award`: `BADGE`, `CERTIFICATE` of `null`.
- `aiContent`: `true` als de inhoud met AI is gemaakt. Een schoolbeheerder of de directeur keurt de cursus dan goed voordat hij gepubliceerd kan worden.
- `VIDEO`, `PDF`, `IMAGE` en `LINK` gebruiken `url` (https). Bestanden zelf zitten niet in het cursusbestand.
- `quiz` heeft dezelfde vorm als de quizbouwer: `kind` is `QUIZ`, `TEST`, `EXAM` of `CROSSWORD`; `TEST` en `EXAM` vragen een `minimumScore`.
- Hoogstens 40 modules, 60 lessen per module en 2 MB. Elke les heeft inhoud, zodat het concept meteen te publiceren is.
- Een onbekend veld of een ongeldige waarde weigert het hele bestand met `400 invalid_course_file` en `path`, geteld vanaf 1: `modules[2].lessons[4].quiz.questions[3]`.
