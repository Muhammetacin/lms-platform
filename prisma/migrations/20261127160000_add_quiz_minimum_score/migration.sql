ALTER TABLE "Quiz" ADD COLUMN "minimumScore" INTEGER;
ALTER TABLE "Quiz" ADD CONSTRAINT "Quiz_minimumScore_range"
  CHECK ("minimumScore" BETWEEN 1 AND 100);
