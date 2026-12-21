import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { notFound } from "next/navigation";
import { AuthorizationError } from "@/lib/authorization-core";
import { can, requireOrganizationPermission } from "@/lib/authorization";
import { CoursePreviewUnavailable, CoursePreviewView } from "@/components/course-preview";
import { FeedbackReportButton } from "@/components/feedback-report";
import { loadCoursePreview } from "@/lib/course-preview-core";
import { coursePreviewStore } from "@/lib/course-preview-store";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";
import { requirePrivacyConsent } from "@/lib/privacy-consent-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function CoursePreviewPage({
  params,
}: { params: Promise<{ courseId: string }> }) {
  await requirePrivacyConsent();
  const language = await readInterfaceLanguage();
  const { courseId } = await params;
  let organizationId: string;
  let canViewFeedback = false;

  try {
    const tenant = await requireTenantContext();
    await requireOrganizationPermission(tenant.organizationId, "MANAGE_COURSES");
    organizationId = tenant.organizationId;
    canViewFeedback = await can(tenant.organizationId, "VIEW_SCHOOL_FEEDBACK");
  } catch (error) {
    if (!(error instanceof AuthorizationError) && !(error instanceof TenantContextError)) {
      console.error("Course preview authorization could not be completed.");
    }
    return <CoursePreviewUnavailable language={language} />;
  }

  let result;
  try {
    result = await loadCoursePreview(coursePreviewStore, organizationId, courseId);
  } catch {
    console.error("Course preview page could not be loaded.");
    return <CoursePreviewUnavailable language={language} />;
  }

  if (result.kind === "not_found") notFound();
  return (
    <>
      <CoursePreviewView language={language} course={result.course} />
      <FeedbackReportButton variant="floating" canView={canViewFeedback} />
    </>
  );
}
