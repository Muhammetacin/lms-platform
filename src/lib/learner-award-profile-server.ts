import "server-only";
import { createLearnerAwardProfileStore } from "@/lib/learner-award-profile-prisma-store";

export async function getLearnerAwardProfileStore() {
  const { db } = await import("@/lib/db");
  return createLearnerAwardProfileStore(db);
}
