import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { redirect } from "next/navigation";
import {
  AccessUnavailableView,
  AdminDataUnavailableView,
} from "@/components/admin-portal-view";
import { CreateCoursePageView } from "@/components/course-management-view";
import { CourseForm } from "@/components/course-form";
import { CourseImport } from "@/components/course-import";
import { AiCourseCreator, type AiAvailability, type AiCourseDraft } from "@/components/ai-course-creator";
import { storedAiCourse } from "@/lib/ai-course-core";
import { getAdminPortalAccess } from "@/lib/admin-portal-server";
import { getAiAvailability, getAiProposalForBuilder } from "@/lib/ai-generation-server";
import "@/components/quiz.css";
import "@/components/ai-quiz.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Cursus aanmaken | Kademe", "Kurs oluştur | Kademe") };
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function NewCoursePage({ searchParams }: { searchParams: Promise<{ voorstel?: string | string[] }> }) {
  const { voorstel } = await searchParams;
  const language = await readInterfaceLanguage();
  const access = await getAdminPortalAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "forbidden") return <AccessUnavailableView language={language} />;
  if (access.kind === "unavailable") return <AdminDataUnavailableView language={language} />;

  // LMS-132: the AI panel only shows for staff who may manage courses.
  let availability: AiAvailability | null = null;
  let initialDraft: AiCourseDraft | null = null;
  try {
    availability = await getAiAvailability();
    // v1.6.1: a course outline from "Eerder gemaakt" opens here as a preview.
    const proposal = typeof voorstel === "string" ? await getAiProposalForBuilder(voorstel, { builder: "course" }) : null;
    const outline = proposal ? storedAiCourse(proposal.output) : null;
    if (proposal && outline) initialDraft = { generationId: proposal.id, course: outline };
  } catch {
    availability = null;
  }

  return <CreateCoursePageView language={language}
    aiPanel={availability ? <div id="ai-course"><AiCourseCreator availability={availability} initialDraft={initialDraft} /></div> : null}
    importPanel={<CourseImport />}
    form={<CourseForm mode="create" />} />;
}
