import { Prisma } from "../generated/prisma/client.ts";

// Use integer arithmetic so a rounded display percentage cannot pass a quiz.
export const qualifyingQuizAttempt = Prisma.sql`
  (quiz."minimumScore" IS NULL OR attempt.score * 100 >= quiz."minimumScore" * attempt."totalQuestions")
`;
