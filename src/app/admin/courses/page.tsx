import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { redirect } from "next/navigation";
import {
  AccessUnavailableView,
  AdminCourseListView,
  AdminDataUnavailableView,
} from "@/components/admin-portal-view";
import { getAdminCourses, getAdminPortalAccess } from "@/lib/admin-portal-server";
import { logFailure } from "@/lib/log-failure";

export async function generateMetadata() {
  return { title: interfaceText(await readInterfaceLanguage())("Cursussen | Kademe", "Kurslar | Kademe") };
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminCoursesPage() {
  const [access, language] = await Promise.all([getAdminPortalAccess(), readInterfaceLanguage()]);
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "forbidden") return <AccessUnavailableView language={language} />;
  if (access.kind === "unavailable") return <AdminDataUnavailableView language={language} />;

  let courses: Awaited<ReturnType<typeof getAdminCourses>>;
  try {
    courses = await getAdminCourses(access.tenant.organizationId);
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/admin/courses" });
    return <AdminDataUnavailableView language={language} />;
  }
  return <AdminCourseListView language={language} courses={courses} />;
}
