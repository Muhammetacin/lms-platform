import "server-only";
import { createTeacherWorkStore } from "@/lib/teacher-work-prisma-store";
import { ownClassesUserId } from "@/lib/team-scope";
import type { TenantContext } from "@/lib/tenant-context-core";

export async function getTeacherWorkStore(tenant: TenantContext) {
  const { db } = await import("@/lib/db");
  return createTeacherWorkStore(db, ownClassesUserId(tenant));
}

/** Teller voor "Nakijken" in de zijbalk; bij een fout gewoon geen teller. */
export async function readReviewCount(tenant: TenantContext) {
  try {
    return await (await getTeacherWorkStore(tenant)).reviewCount(tenant.organizationId);
  } catch {
    return 0;
  }
}
