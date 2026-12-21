import "server-only";
import { cache } from "react";

/**
 * v1.4.10 (designtafel, unaniem): de volgorde waarin de cursussen van een school zijn aangemaakt (ook concepten),
 * zodat dashboard, catalogus en cursuspagina dezelfde kleur tonen en twee cursussen na elkaar nooit dezelfde
 * kleur krijgen. Eén keer per verzoek gelezen.
 */
export const readCourseCoverOrder = cache(async (organizationId: string): Promise<Map<string, number>> => {
  const { db } = await import("@/lib/db");
  const courses = await db.course.findMany({
    where: { organizationId },
    select: { id: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return new Map(courses.map(({ id }, index) => [id, index]));
});
