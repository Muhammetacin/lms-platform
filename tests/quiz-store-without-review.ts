import type { LearnerQuizStore } from "../src/lib/learner-quiz-core.ts";

/**
 * v1.4.14 (#211): de quizstore geeft na een poging ook het antwoordoverzicht (`review`). Oudere databasetests
 * vergelijken alleen score en status; deze wrapper laat het overzicht weg. Het overzicht zelf wordt apart getest.
 */
export function withoutReview<T extends LearnerQuizStore>(store: T): T {
  return {
    ...store,
    async get(identity, address) {
      const quiz = await store.get(identity, address);
      if (!quiz) return quiz;
      const rest = { ...quiz };
      delete rest.review;
      return rest;
    },
    async submit(identity, address, submission) {
      const result = await store.submit(identity, address, submission);
      if (result.kind !== "scored") return result;
      const rest = { ...result };
      delete rest.review;
      return rest;
    },
  };
}
