import { Prisma } from "../generated/prisma/client.ts";

// Use integer arithmetic so a rounded display percentage cannot pass a quiz.
// LMS-133: an attempt with open answers counts only after a teacher has checked them.
export const qualifyingQuizAttempt = Prisma.sql`
  (NOT attempt."pendingReview" AND (quiz."minimumScore" IS NULL OR attempt.score * 100 >= quiz."minimumScore" * attempt."totalQuestions"))
`;
