-- LMS-133: meer vraagtypen en open vragen die een leraar nakijkt.
CREATE TYPE "QuizQuestionType" AS ENUM ('SINGLE', 'MULTIPLE', 'TRUE_FALSE', 'OPEN');

ALTER TABLE "QuizQuestion" ADD COLUMN "type" "QuizQuestionType" NOT NULL DEFAULT 'SINGLE';
ALTER TABLE "QuizQuestion" ADD COLUMN "correctIndexes" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];
ALTER TABLE "QuizQuestion" ADD COLUMN "modelAnswer" TEXT;

ALTER TABLE "QuizAttempt" ADD COLUMN "answers" JSONB;
ALTER TABLE "QuizAttempt" ADD COLUMN "pendingReview" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "QuizAttempt" ADD COLUMN "reviewedAt" TIMESTAMP(3);
ALTER TABLE "QuizAttempt" ADD COLUMN "reviewedById" UUID;

CREATE INDEX "QuizAttempt_organizationId_quizId_pendingReview_idx" ON "QuizAttempt"("organizationId", "quizId", "pendingReview");

-- Vragen per type: open vragen hebben geen opties, meerkeuze met meerdere antwoorden bewaart correctIndexes,
-- waar/onwaar heeft precies twee opties.
ALTER TABLE "QuizQuestion" DROP CONSTRAINT "QuizQuestion_bounds_check";
ALTER TABLE "QuizQuestion" ADD CONSTRAINT "QuizQuestion_bounds_check" CHECK (
    "position" BETWEEN 1 AND 20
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

-- selections bewaart -1 voor vragen zonder één gekozen optie (meerdere antwoorden, open vraag); answers bewaart het volledige antwoord.
ALTER TABLE "QuizAttempt" DROP CONSTRAINT "QuizAttempt_score_check";
ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_score_check" CHECK (
    "totalQuestions" BETWEEN 1 AND 20
    AND "score" BETWEEN 0 AND "totalQuestions"
    AND cardinality("selections") = "totalQuestions"
    AND array_position("selections", NULL) IS NULL
    AND -1 <= ALL ("selections") AND 5 >= ALL ("selections")
    AND ("pendingReview" = false OR "answers" IS NOT NULL)
);
