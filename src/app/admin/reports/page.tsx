import { interfaceLocale, interfaceNumber, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { CourseCover } from "@/components/course-cover";
import { KDataList, KIconTile, KPageHeader, KProgressBar, KStateCard, KStatTile } from "@/components/kademe-ui";
import { ReportFilters, ReportPagination } from "@/components/report-controls";
import { UiIcon } from "@/components/ui-icon";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { readCourseCoverOrder } from "@/lib/course-cover-order";
import { readInterfaceAppearance } from "@/lib/interface-theme-server";
import { readReportFilters, readReportPeriod, reportHref, type ReportFilters as Filters, type ReportPeriod } from "@/lib/reporting-core";
import { getCourseReports, getReportSummary } from "@/lib/reporting-server";
import type { ReportSummary } from "@/lib/reporting-prisma-store";
import "./reports.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Rapportage | Kademe", "Raporlar | Kademe") };
}

export const dynamic = "force-dynamic";

const path = "/admin/reports";

/** De periode hoort bij de tegels; de filters van de cursuslijst blijven behouden. */
function periodHref(filters: Filters, period: ReportPeriod) {
  const href = reportHref(path, filters, filters.page);
  if (period === "month") return href;
  return `${href}${href.includes("?") ? "&" : "?"}period=schoolYear`;
}

function percent(value: number | null, format: (value: number) => string) {
  return value === null ? null : `${format(value)} %`;
}

function WeekChart({ summary, language }: { summary: ReportSummary; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const day = new Intl.DateTimeFormat(interfaceLocale(language), { day: "numeric", month: "short" });
  const highest = Math.max(1, ...summary.weeks.map(({ lessonsCompleted }) => lessonsCompleted));
  const weeks = summary.weeks.map((week) => ({ ...week, label: day.format(new Date(week.start)) }));
  const spoken = weeks.map(({ label, lessonsCompleted }) => t(`week van ${label}: ${lessonsCompleted}`, `${label} haftası: ${lessonsCompleted}`)).join(", ");
  return (
    <section className="k-card report-chart-card" aria-labelledby="report-chart-title">
      <h2 id="report-chart-title">{t("Afgeronde lessen per week", "Haftalık tamamlanan dersler")}</h2>
      <p className="k-muted">{t(`Laatste ${weeks.length} weken · alle klassen`, `Son ${weeks.length} hafta · tüm sınıflar`)}</p>
      <div className="report-chart" role="img" aria-label={`${t("Afgeronde lessen per week", "Haftalık tamamlanan dersler")}: ${spoken}`}>
        {weeks.map((week) => (
          <div key={week.start} className="report-chart-column" aria-hidden="true">
            <span className="report-chart-value">{format(week.lessonsCompleted)}</span>
            <span className="report-chart-bar" data-empty={week.lessonsCompleted === 0 || undefined}
              style={{ height: `${Math.round((week.lessonsCompleted / highest) * 100)}%` }} />
            <span className="report-chart-label">{week.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export default async function ReportsPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const params = await searchParams;
  const filters = readReportFilters(params);
  const period = readReportPeriod(params);
  const { theme } = await readInterfaceAppearance();
  let result: Awaited<ReturnType<typeof getCourseReports>>;
  let summary: ReportSummary;
  let coverOrder: Map<string, number> | undefined;
  try {
    [result, summary] = await Promise.all([getCourseReports(filters), getReportSummary(period)]);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  try {
    const { requireTenantContext } = await import("@/lib/tenant-context");
    coverOrder = await readCourseCoverOrder((await requireTenantContext()).organizationId);
  } catch {
    coverOrder = undefined;
  }

  const periodText = period === "month" ? t("deze maand", "bu ay") : t("dit schooljaar", "bu eğitim yılı");
  const exportHref = reportHref(`${path}/export`, filters).replace(/[?&]page=\d+/, "");

  return (
    <div className="admin-page k-admin-page reports-page">
      <KPageHeader
        eyebrow={t("Mijn school", "Okulum")}
        title={t("Rapportage", "Raporlar")}
        description={t("Hoe gaat het met leren in jouw school? Cijfers van leerlingen met toegang tot een gepubliceerde cursus.", "Okulunuzda öğrenme nasıl gidiyor? Yayımlanmış kurslara erişimi olan öğrencilerin rakamları.")}
        actions={<a className="secondary-action ui-action-with-icon" href={exportHref} download><UiIcon name="download" />{t("Downloaden (CSV)", "İndir (CSV)")}</a>}
      />
      <nav className="report-period" aria-label={t("Periode", "Dönem")}>
        {(["month", "schoolYear"] as const).map((value) => (
          <Link key={value} className="k-filter-button" href={periodHref(filters, value)} aria-current={value === period ? "page" : undefined} prefetch={false}>
            {value === "month" ? t("Deze maand", "Bu ay") : t("Dit schooljaar", "Bu eğitim yılı")}
          </Link>
        ))}
      </nav>
      <section className="k-stat-row report-stats" aria-label={t(`Samenvatting ${periodText}`, `Özet, ${periodText}`)}>
        <KStatTile neutral={summary.activeLearners === 0} visual={<KIconTile icon="employees" tone={summary.activeLearners ? "primary" : "neutral"} size={40} />}
          value={format(summary.activeLearners)} label={t("Actieve leerlingen", "Aktif öğrenciler")}
          hint={t(`van ${format(summary.totalLearners)} · ${periodText}`, `${format(summary.totalLearners)} öğrenciden · ${periodText}`)} />
        <KStatTile neutral={summary.lessonsCompleted === 0} visual={<KIconTile icon="checkCircle" tone={summary.lessonsCompleted ? "success" : "neutral"} size={40} />}
          value={format(summary.lessonsCompleted)} label={t("Lessen afgerond", "Tamamlanan dersler")} hint={periodText} />
        <KStatTile neutral={summary.averageQuizScore === null} visual={<KIconTile icon="quiz" tone={summary.averageQuizScore === null ? "neutral" : "accent"} size={40} />}
          value={percent(summary.averageQuizScore, format) ?? "–"} label={t("Gem. quizscore", "Ort. test puanı")}
          hint={summary.averageQuizScore === null ? t("Nog geen quizpogingen", "Henüz test denemesi yok") : periodText} />
        <KStatTile neutral={summary.rewards === 0} visual={<KIconTile icon="award" tone={summary.rewards ? "accent" : "neutral"} size={40} />}
          value={format(summary.rewards)} label={t("Beloningen", "Ödüller")} hint={periodText} />
      </section>
      <WeekChart summary={summary} language={language} />

      <section className="report-courses" aria-labelledby="report-courses-title">
        <h2 id="report-courses-title">{t("Per cursus", "Kursa göre")}</h2>
        <ReportFilters path={path} filters={filters} />
        {result.rows.length ? (
          <KDataList caption={t("Voortgang per cursus", "Kursa göre ilerleme")}
            columns={[
              { key: "course", label: t("Cursus", "Kurs"), hideLabelOnPhone: true },
              { key: "assigned", label: t("Leerlingen", "Öğrenciler") },
              { key: "progress", label: t("Gem. voortgang", "Ort. ilerleme") },
              { key: "notStarted", label: t("Nog niet gestart", "Başlanmadı") },
              { key: "inProgress", label: t("Bezig", "Devam ediyor") },
              { key: "completed", label: t("Afgerond", "Tamamlandı") },
              { key: "quiz", label: t("Quizscore", "Test puanı") },
            ]}
            rows={result.rows.map((course) => ({
              key: course.id,
              cells: {
                course: (
                  <span className="report-course">
                    <CourseCover courseId={course.id} order={coverOrder?.get(course.id)} theme={theme} className="report-course-cover" />
                    <Link href={reportHref(`${path}/${course.id}`, filters)} prefetch={false}>{course.title}</Link>
                  </span>
                ),
                assigned: format(course.assigned),
                progress: course.averageProgress === null ? <span className="k-muted">–<span className="k-visually-hidden">{t("Nog geen leerlingen", "Henüz öğrenci yok")}</span></span> : (
                  <KProgressBar done={course.averageProgress} total={100} language={language} text={`${format(course.averageProgress)} %`}
                    label={t(`Gemiddelde voortgang ${course.title}`, `${course.title} ortalama ilerleme`)} />
                ),
                notStarted: format(course.notStarted),
                inProgress: format(course.inProgress),
                completed: format(course.completed),
                quiz: course.averageQuizScore === null ? <span className="k-muted">–<span className="k-visually-hidden">{t("Nog geen quizpogingen", "Henüz test denemesi yok")}</span></span> : (
                  <span className="report-quiz">
                    <strong>{format(course.averageQuizScore)} %</strong>
                    <small>{course.quizParticipants === 1 ? t("1 deelnemer", "1 katılımcı") : t(`${format(course.quizParticipants)} deelnemers`, `${format(course.quizParticipants)} katılımcı`)}</small>
                  </span>
                ),
              },
            }))} />
        ) : (
          <KStateCard illustration="empty" title={filters.page > 1 ? t("Geen cursussen op deze pagina.", "Bu sayfada kurs yok.") : t("Geen gepubliceerde cursussen voor deze filters.", "Bu filtrelerle eşleşen yayımlanmış kurs yok.")}
            text={filters.page > 1 ? undefined : t("Pas de filters aan of wis ze om alle cursussen te zien.", "Tüm kursları görmek için filtreleri değiştirin veya temizleyin.")}
            action={filters.page > 1 ? <Link className="secondary-action" href={reportHref(path, filters)}>{t("Naar de eerste pagina", "İlk sayfaya git")}</Link> : undefined} />
        )}
        <ReportPagination path={path} filters={filters} hasNext={result.hasNext} />
      </section>
    </div>
  );
}
