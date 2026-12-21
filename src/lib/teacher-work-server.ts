import "server-only";
import { createTeacherWorkStore } from "@/lib/teacher-work-prisma-store";

export async function getTeacherWorkStore() {
  const { db } = await import("@/lib/db");
  return createTeacherWorkStore(db);
}

/** Teller voor "Nakijken" in de zijbalk; bij een fout gewoon geen teller. */
export async function readReviewCount(organizationId: string) {
  try {
    return await (await getTeacherWorkStore()).reviewCount(organizationId);
  } catch {
    return 0;
  }
}
