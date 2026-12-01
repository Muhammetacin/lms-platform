import { PageHeader } from "@/components/page-header";
import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { ReportFilters, ReportPagination } from "@/components/report-controls";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { readReportFilters, reportHref } from "@/lib/reporting-core";
import { getCourseReports } from "@/lib/reporting-server";
import "./reports.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Rapportage | LMS Platform", "Raporlar | LMS Platform") };
}

export const dynamic = "force-dynamic";

const path = "/admin/reports";

export default async function ReportsPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const filters = readReportFilters(await searchParams);
  let result: Awaited<ReturnType<typeof getCourseReports>>;
  try {
    result = await getCourseReports(filters);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }

  return (
    <div className="admin-page reports-page">
      <PageHeader title={t("Rapportage", "Raporlar")} eyebrow={t("Inzicht", "Analiz")} />
      <p className="reports-context">{t("Voortgang van medewerkers met toegang tot een gepubliceerde cursus.", "Yayımlanmış kurslara erişimi olan çalışanların ilerlemesi.")}</p>
      <ReportFilters path={path} filters={filters} />
      {result.rows.length ? (
        <div className="report-table" role="region" aria-label={t("Cursusrapporten", "Kurs raporları")} tabIndex={0}>
          <table role="table" aria-label={t("Voortgang per cursus", "Kursa göre ilerleme")}>
            <thead>
              <tr role="row">
                <th scope="col">{t("Cursus", "Kurs")}</th>
                <th scope="col">{t("Medewerkers met toegang", "Erişimi olan çalışanlar")}</th>
                <th scope="col">{t("Nog niet gestart", "Başlanmadı")}</th>
                <th scope="col">{t("Bezig", "Devam ediyor")}</th>
                <th scope="col">{t("Afgerond", "Tamamlandı")}</th>
                <th scope="col">{t("Quizdeelnemers", "Test katılımcıları")}</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {result.rows.map((course) => (
                <tr key={course.id} role="row">
                  <th scope="row" role="rowheader"><Link href={reportHref(`${path}/${course.id}`, filters)} prefetch={false}>{course.title}</Link></th>
                  <td role="cell"><span aria-hidden="true" data-report-label={t("Met toegang", "Erişim var")} />{format(course.assigned)}</td>
                  <td role="cell"><span aria-hidden="true" data-report-label={t("Nog niet gestart", "Başlanmadı")} />{format(course.notStarted)}</td>
                  <td role="cell"><span aria-hidden="true" data-report-label={t("Bezig", "Devam ediyor")} />{format(course.inProgress)}</td>
                  <td role="cell"><span aria-hidden="true" data-report-label={t("Afgerond", "Tamamlandı")} />{format(course.completed)}</td>
                  <td role="cell"><span aria-hidden="true" data-report-label={t("Quizdeelnemers", "Test katılımcıları")} />{format(course.quizParticipants)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="report-empty">
          {filters.page > 1 ? <>{t("Geen cursussen op deze pagina.", "Bu sayfada kurs yok.")}{" "}<Link href={reportHref(path, filters)}>{t("Naar de eerste pagina", "İlk sayfaya git")}</Link></>
            : t("Geen gepubliceerde cursussen voor deze filters.", "Bu filtrelerle eşleşen yayımlanmış kurs yok.")}
        </p>
      )}
      <ReportPagination path={path} filters={filters} hasNext={result.hasNext} />
    </div>
  );
}
