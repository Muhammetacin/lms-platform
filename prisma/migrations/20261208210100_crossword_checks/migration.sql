-- LMS-135: een woord van het kruiswoordraadsel staat in modelAnswer (nooit zichtbaar voor leerlingen), de omschrijving in prompt.
ALTER TABLE "QuizQuestion" DROP CONSTRAINT "QuizQuestion_bounds_check";
ALTER TABLE "QuizQuestion" ADD CONSTRAINT "QuizQuestion_bounds_check" CHECK (
    "position" BETWEEN 1 AND 40
    AND char_length(btrim("prompt")) BETWEEN 1 AND 300
    AND array_position("options", NULL) IS NULL
    AND array_position("correctIndexes", NULL) IS NULL
    AND ("modelAnswer" IS NULL OR "type" IN ('OPEN', 'WORD'))
    AND (
        ("type" = 'OPEN' AND cardinality("options") = 0 AND cardinality("correctIndexes") = 0 AND "correctIndex" = 0
            AND ("modelAnswer" IS NULL OR char_length("modelAnswer") <= 1000))
        OR ("type" = 'WORD' AND cardinality("options") = 0 AND cardinality("correctIndexes") = 0 AND "correctIndex" = 0
            AND "modelAnswer" IS NOT NULL AND char_length("modelAnswer") BETWEEN 2 AND 20)
        OR ("type" IN ('SINGLE', 'TRUE_FALSE') AND cardinality("options") BETWEEN 2 AND 6
            AND ("type" = 'SINGLE' OR cardinality("options") = 2)
            AND cardinality("correctIndexes") = 0
            AND "correctIndex" BETWEEN 0 AND cardinality("options") - 1)
        OR ("type" = 'MULTIPLE' AND cardinality("options") BETWEEN 2 AND 6
            AND cardinality("correctIndexes") BETWEEN 1 AND cardinality("options")
            AND 0 <= ALL ("correctIndexes") AND cardinality("options") > ALL ("correctIndexes"))
    )
);

-- Alleen toets en examen vragen een slaaggrens; een kruiswoordraadsel mag er een hebben.
ALTER TABLE "Quiz" DROP CONSTRAINT "Quiz_kind_settings_check";
ALTER TABLE "Quiz" ADD CONSTRAINT "Quiz_kind_settings_check" CHECK (
    ("maxAttempts" IS NULL OR "maxAttempts" BETWEEN 1 AND 10)
    AND ("kind" NOT IN ('TEST', 'EXAM') OR "minimumScore" IS NOT NULL)
);
