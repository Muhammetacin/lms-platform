import { StatusBadge } from "@/components/status-badge";
import { PageHeader } from "@/components/page-header";
import { interfaceText, interfaceNumber } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { ReportFilters, ReportPagination } from "@/components/report-controls";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { progressCount, progressStatus } from "@/lib/learning-progress";
import { readReportFilters, reportHref } from "@/lib/reporting-core";
import { getCourseReport } from "@/lib/reporting-server";
import "../reports.css";

export async function generateMetadata() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  return { title: t("Cursusrapport | LMS Platform", "Kurs raporu | LMS Platform") };
}

export const dynamic = "force-dynamic";

export default async function CourseReportPage({ params, searchParams }: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { courseId } = await params;
  const { format } = interfaceNumber(language);
  const percent = interfaceNumber(language, { style: "percent" });
  const filters = readReportFilters(await searchParams);
  let result: Awaited<ReturnType<typeof getCourseReport>>;
  try {
    result = await getCourseReport(courseId, filters);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  if (!result) notFound();

  const path = `/admin/reports/${result.course.id}`;
  return (
    <div className="admin-page reports-page">
      <Link className="back-link" href={reportHref("/admin/reports", filters)}>{t("← Rapportage", "← Raporlar")}</Link>
      <PageHeader title={result.course.title} eyebrow={t("Cursusrapport", "Kurs raporu")} />
      <ReportFilters path={path} filters={filters} detail />
      <dl className="report-metrics">
        <div><dt>{t("Medewerkers met toegang", "Erişimi olan çalışanlar")}</dt><dd>{format(result.assigned)}</dd></div>
        <div><dt>{t("Medewerkers met minstens één quizinzending", "En az bir test gönderen çalışanlar")}</dt><dd>{format(result.quizParticipants)}</dd></div>
      </dl>
      {result.members.length ? (
        <div className="report-table" role="region" aria-label={t("Rapport per medewerker", "Çalışana göre rapor")} tabIndex={0}>
          <table role="table" aria-label={t("Voortgang en quizscores per medewerker", "Çalışana göre ilerleme ve test puanları")}>
            <thead>
              <tr role="row">
                <th scope="col">{t("Medewerker", "Çalışan")}</th>
                <th scope="col">{t("Status", "Durum")}</th>
                <th scope="col">{t("Lessen", "Dersler")}</th>
                <th scope="col">{t("Laatste score per quiz", "Teste göre son puan")}</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {result.members.map(({ membershipId, name, email, completed, total, scores }) => (
                <tr key={membershipId} role="row">
                  <th scope="row" role="rowheader">{name}{name !== email ? <span className="report-member-email">{email}</span> : null}</th>
                  <td role="cell"><span aria-hidden="true" data-report-label={t("Status", "Durum")} /><StatusBadge tone={completed === 0 ? "neutral" : completed === total ? "positive" : "info"}>{progressStatus({ completed, total }, language)}</StatusBadge></td>
                  <td role="cell"><span aria-hidden="true" data-report-label={t("Lessen", "Dersler")} />{progressCount({ completed, total }, language)}</td>
                  <td role="cell" className="report-detail-scores">
                    <span aria-hidden="true" data-report-label={t("Laatste score per quiz", "Teste göre son puan")} />
                    {scores.length ? (
                      <ul className="report-quiz-scores">
                        {scores.map(({ lessonId, quizTitle, score, totalQuestions, minimumScore, passed }) => (
                          <li key={lessonId}>
                            <strong>{quizTitle}</strong> · {t(`${format(score)} van ${format(totalQuestions)}`, `${format(score)} / ${format(totalQuestions)}`)}
                            {minimumScore !== undefined ? <> · <StatusBadge tone={passed ? "positive" : "negative"}>{passed ? t("Geslaagd", "Başarılı") : t("Nog niet geslaagd", "Henüz başarılı değil")}</StatusBadge> ({t("slaaggrens", "geçme puanı")} {percent.format(minimumScore / 100)})</> : null}
                          </li>
                        ))}
                      </ul>
                    ) : t("Geen quizinzending", "Test gönderimi yok")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="report-empty">
          {filters.page > 1 ? <>{t("Geen medewerkers op deze pagina.", "Bu sayfada çalışan yok.")}{" "}<Link href={reportHref(path, filters)}>{t("Naar de eerste pagina", "İlk sayfaya git")}</Link></>
            : t("Geen medewerkers met toegang voor deze filters.", "Bu filtrelerle eşleşen erişim sahibi çalışan yok.")}
        </p>
      )}
      <ReportPagination path={path} filters={filters} hasNext={result.hasNext} />
    </div>
  );
}
