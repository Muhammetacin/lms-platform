import { StatusBadge } from "@/components/status-badge";
import { PageHeader } from "@/components/page-header";
import { interfaceText, interfaceNumber } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { progressCount, progressStatus } from "@/lib/learning-progress";
import { getAssignedCourseProgress } from "@/lib/learning-progress-server";
import "./progress.css";

export async function generateMetadata() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  return { title: t("Leervoortgang | LMS Platform", "Öğrenme ilerlemesi | LMS Platform") };
}

export const dynamic = "force-dynamic";

export default async function CourseProgressPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { courseId } = await params;
  const { page: pageParameter } = await searchParams;
  const requestedPage = typeof pageParameter === "string" && /^\d+$/.test(pageParameter) ? Number(pageParameter) : 1;
  let result: Awaited<ReturnType<typeof getAssignedCourseProgress>>;
  try {
    result = await getAssignedCourseProgress(courseId, requestedPage > 0 ? requestedPage : 1);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  if (!result) notFound();

  const { course, members, page, pageCount } = result;
  const pageUrl = `/admin/courses/${course.id}/progress`;
  return (
    <div className="admin-page course-progress-page">
      <Link className="back-link" href={`/admin/courses/${course.id}`}>{t("← Terug naar cursus", "← Kursa dön")}</Link>
      <PageHeader title={t("Leervoortgang", "Öğrenme ilerlemesi")} eyebrow={t("Cursusdeelnemers", "Kurs katılımcıları")} />
      <p>{course.title}</p>
      {members.length === 0 ? <p>{t("Er zijn geen actieve medewerkers met toegang tot deze cursus.", "Bu kursa erişimi olan etkin çalışan yok.")}</p> : (
        <>
          <div className="course-progress-table">
            <table role="table" aria-label={t("Voortgang per medewerker", "Çalışana göre ilerleme")}>
              <thead>
                <tr role="row"><th scope="col">{t("Medewerker", "Çalışan")}</th><th scope="col">{t("Status", "Durum")}</th><th scope="col">{t("Lessen", "Dersler")}</th></tr>
              </thead>
              <tbody>
                {members.map(({ id, name, email, progress }) => (
                  <tr role="row" key={id}>
                    <th scope="row">
                      {name}
                      {name !== email ? <span>{email}</span> : null}
                    </th>
                    <td role="cell"><span aria-hidden="true" data-progress-label={t("Status", "Durum")} /><StatusBadge tone={progress.completed === 0 ? "neutral" : progress.completed === progress.total ? "positive" : "info"}>{progressStatus(progress, language)}</StatusBadge></td>
                    <td role="cell"><span aria-hidden="true" data-progress-label={t("Lessen", "Dersler")} />{progressCount(progress, language)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pageCount > 1 ? (
            <nav className="course-progress-pages" aria-label={t("Pagina’s leervoortgang", "İlerleme sayfaları")}>
              {page > 1 ? <Link href={`${pageUrl}?page=${page - 1}`}>{t("Vorige", "Önceki")}</Link> : null}
              <span>{t(`Pagina ${interfaceNumber(language).format(page)} van ${interfaceNumber(language).format(pageCount)}`, `Sayfa ${interfaceNumber(language).format(page)} / ${interfaceNumber(language).format(pageCount)}`)}</span>
              {page < pageCount ? <Link href={`${pageUrl}?page=${page + 1}`}>{t("Volgende", "Sonraki")}</Link> : null}
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
