import Link from "next/link";
import { redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { CourseTaskForm } from "@/components/course-task-form";
import { KPageHeader, KStateCard, KStatusText } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { requireTaskReviewer } from "@/lib/course-task-server";
import { interfaceLocale, interfaceNumber, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { parseReviewLimit, parseReviewTab, reviewTabSlug, REVIEW_HISTORY_LIMIT, REVIEW_PAGE_MAX, REVIEW_PAGE_SIZE, type ReviewItem, type ReviewTab } from "@/lib/teacher-work-prisma-store";
import { getTeacherWorkStore } from "@/lib/teacher-work-server";
import "@/components/quiz.css";
import "./nakijken.css";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata() {
  return { title: interfaceText(await readInterfaceLanguage())("Nakijken | Kademe", "Değerlendirme | Kademe") };
}

/**
 * Kademe 2.0 (v1.4.13, #215a): alle inzendingen die op de leraar wachten op één pagina, met tabbladen
 * Te beoordelen / Goedgekeurd / Teruggestuurd. Opdrachten worden hier meteen beoordeeld; quizzen met open vragen
 * openen de bestaande pagina van die quiz.
 */
export default async function ReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const suggestions = [
    t("Goed gedaan!", "Aferin!"),
    t("Netjes gewerkt.", "Düzenli çalışma."),
    t("Lees de opdracht nog eens goed.", "Görevi tekrar dikkatlice oku."),
    t("Schrijf nog wat meer.", "Biraz daha yaz."),
  ];
  const query = await searchParams;
  const tab = parseReviewTab(query.tab);
  const limit = parseReviewLimit(query.aantal);
  let items: ReviewItem[];
  let pendingCount: number;
  try {
    const tenant = await requireTaskReviewer();
    const store = await getTeacherWorkStore(tenant);
    [items, pendingCount] = await Promise.all([store.reviewList(tenant.organizationId, tab, limit), store.reviewCount(tenant.organizationId)]);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }

  const dateFormat = new Intl.DateTimeFormat(interfaceLocale(language), { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Brussels" });
  const tabs: Array<{ id: ReviewTab; label: string }> = [
    { id: "pending", label: t(`Te beoordelen (${format(pendingCount)})`, `Değerlendirilecek (${format(pendingCount)})`) },
    { id: "approved", label: t("Goedgekeurd", "Onaylandı") },
    { id: "rejected", label: t("Teruggestuurd", "Geri gönderildi") },
  ];
  const tabHref = (id: ReviewTab) => (reviewTabSlug[id] ? `/admin/nakijken?tab=${reviewTabSlug[id]}` : "/admin/nakijken");

  return (
    <div className="admin-page review-page">
      <KPageHeader
        eyebrow={t("Lesgeven", "Öğretim")}
        title={t("Nakijken", "Değerlendirme")}
        description={t("Opdrachten en open vragen van je leerlingen. Wie het langst wacht, staat bovenaan.", "Öğrencilerinin görevleri ve açık soruları. En uzun bekleyen en üstte.")}
      />
      <nav className="review-tabs" aria-label={t("Soort inzendingen", "Gönderim türü")}>
        {tabs.map(({ id, label }) => (
          <Link key={id} href={tabHref(id)} className="review-tab" aria-current={id === tab ? "page" : undefined} prefetch={false}>{label}</Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <KStateCard
          illustration="empty"
          title={tab === "pending" ? t("Alles is nagekeken", "Hepsi değerlendirildi") : tab === "approved" ? t("Nog niets goedgekeurd", "Henüz onaylanan yok") : t("Nog niets teruggestuurd", "Henüz geri gönderilen yok")}
          text={tab === "pending"
            ? t("Zodra een leerling een opdracht inlevert, zie je die hier.", "Bir öğrenci görev teslim ettiğinde burada görürsün.")
            : t("Nagekeken opdrachten verschijnen hier.", "Değerlendirilen görevler burada görünür.")}
        />
      ) : (
        <ol className="review-list">
          {items.map((item) => (
            <li key={`${item.kind}-${item.id}`}>
              <article className="review-item" aria-labelledby={`review-${item.id}`}>
                <header className="review-item-header">
                  <span className="review-avatar" aria-hidden="true">{item.learner.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toLocaleUpperCase(interfaceLocale(language))}</span>
                  <div className="review-item-heading">
                    <h2 id={`review-${item.id}`}>{item.learner}</h2>
                    <p>
                      <UiIcon name={item.kind === "quiz" ? "quiz" : "pencil"} />
                      <span>{item.kind === "quiz" ? t("Quiz met open vragen", "Açık sorulu test") : t("Opdracht", "Görev")}</span>
                      <span aria-hidden="true">·</span>
                      <Link href={`/admin/courses/${item.courseId}`} prefetch={false}>{item.courseTitle}</Link>
                      <span aria-hidden="true">·</span>
                      <span>{item.lessonTitle}</span>
                    </p>
                  </div>
                  <p className="review-item-date">
                    {tab === "pending"
                      ? <KStatusText status="waiting">{t(`Ingeleverd ${dateFormat.format(item.createdAt)}`, `Teslim: ${dateFormat.format(item.createdAt)}`)}</KStatusText>
                      : <KStatusText status={tab === "approved" ? "done" : "warning"}>{tab === "approved" ? t("Goedgekeurd", "Onaylandı") : t("Teruggestuurd", "Geri gönderildi")}{item.reviewedAt ? ` · ${dateFormat.format(item.reviewedAt)}` : ""}</KStatusText>}
                  </p>
                </header>
                {item.text ? <p className="review-item-answer">{item.text}</p> : null}
                {item.feedback ? <p className="review-item-feedback"><strong>{t("Jouw feedback", "Geri bildirimin")}</strong> {item.feedback}</p> : null}
                {item.kind === "task" && tab === "pending" ? (
                  <CourseTaskForm review label={t(`Beoordeling van ${item.learner}`, `${item.learner} değerlendirmesi`)} suggestions={suggestions}
                    endpoint={`/api/organizations/courses/${item.courseId}/tasks/${item.lessonId}/submissions/${item.id}`} />
                ) : null}
                {item.kind === "quiz" ? (
                  <Link className="primary-action ui-action-with-icon review-item-open" href={`/admin/courses/${item.courseId}/quizzes/${item.lessonId}`} prefetch={false}>
                    {t("Antwoorden nakijken", "Cevapları değerlendir")}<UiIcon name="arrow" />
                  </Link>
                ) : null}
              </article>
            </li>
          ))}
        </ol>
      )}
      {tab === "pending" && items.length < pendingCount && items.length > 0 ? (
        <div className="review-more">
          <p>{t(`${format(items.length)} van ${format(pendingCount)}, de langst wachtende eerst.`, `${format(pendingCount)} gönderimden ${format(items.length)} tanesi, en uzun bekleyen önce.`)}</p>
          {limit >= REVIEW_PAGE_MAX ? null
            : <Link className="secondary-action" href={`/admin/nakijken?aantal=${limit + REVIEW_PAGE_SIZE}`} scroll={false} prefetch={false}>{t("Meer tonen", "Daha fazla göster")}</Link>}
        </div>
      ) : null}
      {tab !== "pending" && items.length >= REVIEW_HISTORY_LIMIT ? (
        <p className="review-history-note">{t(`De laatste ${format(REVIEW_HISTORY_LIMIT)} staan hier. Oudere vind je bij de opdracht zelf.`, `Son ${format(REVIEW_HISTORY_LIMIT)} tanesi burada. Eskileri görevin kendisinde.`)}</p>
      ) : null}
    </div>
  );
}
