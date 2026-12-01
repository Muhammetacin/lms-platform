import { PageHeader } from "@/components/page-header";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { interfaceText } from "@/lib/interface-language";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { CourseAssignments } from "@/components/course-assignments";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { getManagedCourse } from "@/lib/course-management-server";
import "./assignments.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Toewijzingen | LMS Platform", "Atamalar | LMS Platform") };
}

export const dynamic = "force-dynamic";

export default async function CourseAssignmentsPage({
  params,
}: { params: Promise<{ courseId: string }> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { courseId } = await params;
  let result: Awaited<ReturnType<typeof getManagedCourse>>;
  try {
    result = await getManagedCourse(courseId);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  if (result.kind === "not_found" || result.course.status !== "PUBLISHED") notFound();

  return (
    <div className="admin-page course-assignments">
      <Link className="back-link" href={`/admin/courses/${result.course.id}`}>{t("← Terug naar cursus", "← Kursa dön")}</Link>
      <PageHeader title={t("Toewijzingen", "Atamalar")} eyebrow={t("Cursustoegang", "Kurs erişimi")} />
      <p className="assignment-course-title">{result.course.title}</p>
      <CourseAssignments courseId={result.course.id} />
    </div>
  );
}
