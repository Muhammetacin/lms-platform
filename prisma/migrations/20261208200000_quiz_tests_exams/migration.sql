-- LMS-134: toets en examen. Een toets of examen heeft altijd een slaaggrens en kan het aantal pogingen beperken.
CREATE TYPE "QuizKind" AS ENUM ('QUIZ', 'TEST', 'EXAM');

ALTER TABLE "Quiz" ADD COLUMN "kind" "QuizKind" NOT NULL DEFAULT 'QUIZ';
ALTER TABLE "Quiz" ADD COLUMN "maxAttempts" INTEGER;
ALTER TABLE "Quiz" ADD CONSTRAINT "Quiz_kind_settings_check" CHECK (
    ("maxAttempts" IS NULL OR "maxAttempts" BETWEEN 1 AND 10)
    AND ("kind" = 'QUIZ' OR "minimumScore" IS NOT NULL)
);

-- Een examen telt tot 40 vragen.
ALTER TABLE "QuizQuestion" DROP CONSTRAINT "QuizQuestion_bounds_check";
ALTER TABLE "QuizQuestion" ADD CONSTRAINT "QuizQuestion_bounds_check" CHECK (
    "position" BETWEEN 1 AND 40
    AND char_length(btrim("prompt")) BETWEEN 1 AND 300
    AND array_position("options", NULL) IS NULL
    AND array_position("correctIndexes", NULL) IS NULL
    AND ("modelAnswer" IS NULL OR "type" = 'OPEN')
    AND (
        ("type" = 'OPEN' AND cardinality("options") = 0 AND cardinality("correctIndexes") = 0 AND "correctIndex" = 0
            AND ("modelAnswer" IS NULL OR char_length("modelAnswer") <= 1000))
        OR ("type" IN ('SINGLE', 'TRUE_FALSE') AND cardinality("options") BETWEEN 2 AND 6
            AND ("type" = 'SINGLE' OR cardinality("options") = 2)
            AND cardinality("correctIndexes") = 0
            AND "correctIndex" BETWEEN 0 AND cardinality("options") - 1)
        OR ("type" = 'MULTIPLE' AND cardinality("options") BETWEEN 2 AND 6
            AND cardinality("correctIndexes") BETWEEN 1 AND cardinality("options")
            AND 0 <= ALL ("correctIndexes") AND cardinality("options") > ALL ("correctIndexes"))
    )
);

ALTER TABLE "QuizAttempt" DROP CONSTRAINT "QuizAttempt_score_check";
ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_score_check" CHECK (
    "totalQuestions" BETWEEN 1 AND 40
    AND "score" BETWEEN 0 AND "totalQuestions"
    AND cardinality("selections") = "totalQuestions"
    AND array_position("selections", NULL) IS NULL
    AND -1 <= ALL ("selections") AND 5 >= ALL ("selections")
    AND ("pendingReview" = false OR "answers" IS NOT NULL)
);
