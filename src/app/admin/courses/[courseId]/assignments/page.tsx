import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { interfaceText } from "@/lib/interface-language";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { CourseAssignments } from "@/components/course-assignments";
import { KCrumbs, KPageHeader } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { getManagedCourse } from "@/lib/course-management-server";
import "./assignments.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Toewijzingen | Kademe", "Atamalar | Kademe") };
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
  const coursePath = `/admin/courses/${result.course.id}`;

  return (
    <div className="admin-page k-admin-page course-assignments">
      <KCrumbs label={t("Kruimelpad", "Konum")} items={[
        { label: t("Cursussen", "Kurslar"), href: "/admin/courses" },
        { label: result.course.title, href: coursePath },
        { label: t("Toewijzingen", "Atamalar") },
      ]} />
      <KPageHeader eyebrow={t("Cursus", "Kurs")} title={t("Toewijzingen", "Atamalar")}
        description={<>{result.course.title} · {t("Kies wie deze cursus krijgt. Een leerling ziet de cursus meteen in \u201cMijn cursussen\u201d.", "Bu kursu kimin alacağını seçin. Öğrenci kursu hemen \u201cKurslarım\u201d bölümünde görür.")}</>}
        actions={<Link className="secondary-action ui-action-with-icon" href={`${coursePath}/progress`}><UiIcon name="trend" />{t("Voortgang", "İlerleme")}</Link>} />
      <CourseAssignments courseId={result.course.id} />
    </div>
  );
}
