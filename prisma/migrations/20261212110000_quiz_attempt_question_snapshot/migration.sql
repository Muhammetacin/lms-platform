-- Issue #66 deel 2: elke quizpoging bewaart een kopie van de vragen zoals ze bij het maken waren.

-- AlterTable
ALTER TABLE "QuizAttempt" ADD COLUMN "questions" JSONB;

-- Bestaande pogingen krijgen de vragen zoals ze nu zijn: de beste kennis die er is.
UPDATE "QuizAttempt" AS attempt
SET "questions" = snapshot.questions
FROM (
  SELECT question."quizId",
    jsonb_agg(jsonb_build_object(
      'type', question."type",
      'prompt', question."prompt",
      'options', to_jsonb(question."options"),
      'correctIndex', question."correctIndex",
      'correctIndexes', to_jsonb(question."correctIndexes"),
      'modelAnswer', question."modelAnswer"
    ) ORDER BY question."position") AS questions
  FROM "QuizQuestion" AS question
  GROUP BY question."quizId"
) AS snapshot
WHERE snapshot."quizId" = attempt."quizId" AND attempt."questions" IS NULL;
