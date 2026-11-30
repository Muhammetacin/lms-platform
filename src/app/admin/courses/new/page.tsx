import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { redirect } from "next/navigation";
import {
  AccessUnavailableView,
  AdminDataUnavailableView,
} from "@/components/admin-portal-view";
import { CreateCoursePageView } from "@/components/course-management-view";
import { CourseForm } from "@/components/course-form";
import { getAdminPortalAccess } from "@/lib/admin-portal-server";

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

  return <CreateCoursePageView language={language} form={<CourseForm mode="create" />} />;
}
