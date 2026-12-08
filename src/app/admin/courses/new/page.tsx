import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { redirect } from "next/navigation";
import {
  AccessUnavailableView,
  AdminDataUnavailableView,
} from "@/components/admin-portal-view";
import { CreateCoursePageView } from "@/components/course-management-view";
import { CourseForm } from "@/components/course-form";
import { AiCourseCreator, type AiAvailability } from "@/components/ai-course-creator";
import { getAdminPortalAccess } from "@/lib/admin-portal-server";
import { getAiAvailability } from "@/lib/ai-generation-server";
import "@/components/quiz.css";
import "@/components/ai-quiz.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Cursus aanmaken | LMS Platform", "Kurs oluştur | LMS Platform") };
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function NewCoursePage() {
  const language = await readInterfaceLanguage();
  const access = await getAdminPortalAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "forbidden") return <AccessUnavailableView language={language} />;
  if (access.kind === "unavailable") return <AdminDataUnavailableView language={language} />;

  // LMS-132: the AI panel only shows for staff who may manage courses.
  let availability: AiAvailability | null = null;
  try {
    availability = await getAiAvailability();
  } catch {
    availability = null;
  }

  return <CreateCoursePageView language={language}
    aiPanel={availability ? <AiCourseCreator availability={availability} /> : null}
    form={<CourseForm mode="create" />} />;
}
