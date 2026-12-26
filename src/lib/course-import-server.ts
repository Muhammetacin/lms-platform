import "server-only";
import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { requireOrganizationPermission } from "@/lib/authorization";
import { COURSE_IMPORT_MAX_BYTES, createCourseImportHandlers } from "@/lib/course-import-core";
import { createPrismaCourseImportStore } from "@/lib/course-import-prisma-store";
import { requireTenantContext } from "@/lib/tenant-context";

export const courseImportHandlers = createCourseImportHandlers({
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  async getStore() {
    const { db } = await import("@/lib/db");
    return createPrismaCourseImportStore(db);
  },
  isTrustedRequest: isTrustedAuthRequest,
  readBody: (request) => readJsonBody(request, COURSE_IMPORT_MAX_BYTES),
});
