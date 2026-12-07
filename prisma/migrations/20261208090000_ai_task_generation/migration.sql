-- LMS-131: AI-taakgeneratie en beoordelingscriteria voor taken.
ALTER TYPE "AiGenerationKind" ADD VALUE 'TASK';

ALTER TABLE "Lesson" ADD COLUMN "taskCriteria" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
