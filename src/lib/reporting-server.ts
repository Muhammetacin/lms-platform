import "server-only";
import { requireOrganizationPermission } from "@/lib/authorization";
import { reportPeriodStart, reportWeekStarts, type ReportFilters, type ReportPeriod } from "@/lib/reporting-core";
import { listCourseReports, readCourseReport, readReportSummary } from "@/lib/reporting-prisma-store";
import { requireTenantContext } from "@/lib/tenant-context";

async function requireReportOrganization() {
  const { organizationId } = await requireTenantContext();
  await requireOrganizationPermission(organizationId, "VIEW_ORGANIZATION_REPORTS");
  return organizationId;
}

export async function getCourseReports(filters: ReportFilters) {
  const organizationId = await requireReportOrganization();
  const { db } = await import("@/lib/db");
  return listCourseReports(db, organizationId, filters);
}

export async function getAllCourseReports(filters: ReportFilters) {
  const organizationId = await requireReportOrganization();
  const { db } = await import("@/lib/db");
  return (await listCourseReports(db, organizationId, filters, { all: true })).rows;
}

export async function getReportSummary(period: ReportPeriod) {
  const organizationId = await requireReportOrganization();
  const { db } = await import("@/lib/db");
  const now = new Date();
  return readReportSummary(db, organizationId, { from: reportPeriodStart(now, period), to: now, weekStarts: reportWeekStarts(now) });
}

export async function getCourseReport(courseId: string, filters: ReportFilters) {
  const organizationId = await requireReportOrganization();
  const { db } = await import("@/lib/db");
  return readCourseReport(db, organizationId, courseId, filters);
}
