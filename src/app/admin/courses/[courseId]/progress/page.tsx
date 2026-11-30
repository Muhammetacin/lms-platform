import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { progressCount, progressStatus } from "@/lib/learning-progress";
import { getAssignedCourseProgress } from "@/lib/learning-progress-server";
import "./progress.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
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
  const t = interfaceText(await readInterfaceLanguage());
  const { courseId } = await params;
  const { page: pageParameter } = await searchParams;
  const requestedPage = typeof pageParameter === "string" && /^\d+$/.test(pageParameter) ? Number(pageParameter) : 1;
  let result: Awaited<ReturnType<typeof getAssignedCourseProgress>>;
  try {
    result = await getAssignedCourseProgress(courseId, requestedPage > 0 ? requestedPage : 1);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView />;
    return <AdminDataUnavailableView />;
  }
  if (!result) notFound();

  const { course, members, page, pageCount } = result;
  const pageUrl = `/admin/courses/${course.id}/progress`;
  return (
    <div className="admin-page course-progress-page">
      <Link className="back-link" href={`/admin/courses/${course.id}`}>{t("← Terug naar cursus", "← Kursa dön")}</Link>
      <h1>{t("Leervoortgang", "Öğrenme ilerlemesi")}</h1>
      <p>{course.title}</p>
      {members.length === 0 ? <p>{t("Er zijn geen actieve medewerkers met toegang tot deze cursus.", "Bu kursa erişimi olan etkin çalışan yok.")}</p> : (
        <>
          <div className="course-progress-table">
            <table aria-label={t("Voortgang per medewerker", "Çalışana göre ilerleme")}>
              <thead>
                <tr><th scope="col">{t("Medewerker", "Çalışan")}</th><th scope="col">{t("Status", "Durum")}</th><th scope="col">{t("Lessen", "Dersler")}</th></tr>
              </thead>
              <tbody>
                {members.map(({ id, name, email, progress }) => (
                  <tr key={id}>
                    <th scope="row">
                      {name}
                      {name !== email ? <span>{email}</span> : null}
                    </th>
                    <td>{progressStatus(progress)}</td>
                    <td>{progressCount(progress)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pageCount > 1 ? (
            <nav className="course-progress-pages" aria-label={t("Pagina’s leervoortgang", "İlerleme sayfaları")}>
              {page > 1 ? <Link href={`${pageUrl}?page=${page - 1}`}>{t("Vorige", "Önceki")}</Link> : null}
              <span>Pagina {page} van {pageCount}</span>
              {page < pageCount ? <Link href={`${pageUrl}?page=${page + 1}`}>{t("Volgende", "Sonraki")}</Link> : null}
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
