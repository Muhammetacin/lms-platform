import Link from "next/link";
import { redirect } from "next/navigation";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { AdminWorkspace } from "@/components/admin-workspace";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { FeedbackTriageBoard } from "@/components/feedback-triage-board";
import { KPageHeader } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import { getAdminPortalAccess } from "@/lib/admin-portal-server";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { AuthorizationError } from "@/lib/authorization-core";
import {
  feedbackCategories,
  feedbackCategoryLabel,
  feedbackPriorities,
  feedbackPriorityLabel,
  feedbackStatusLabel,
  feedbackStatuses,
} from "@/lib/feedback-core";
import { feedbackSorts, parseFeedbackQueueFilters, type FeedbackEpic, type FeedbackQueue, type FeedbackQueueFilters } from "@/lib/feedback-triage-core";
import { getFeedbackTriageStore, requireFeedbackTriage } from "@/lib/feedback-triage-server";
import { interfaceNumber, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import "@/components/feedback.css";
import { requirePrivacyConsent } from "@/lib/privacy-consent-server";
import "./triage.css";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Wachtrij meldingen | Kademe", "Bildirim kuyruğu | Kademe") };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function toParams(raw: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) if (typeof value === "string") params.set(key, value);
  return params;
}

function hrefWith(filters: FeedbackQueueFilters, change: Partial<Record<string, string | null>>) {
  const params = new URLSearchParams();
  const current: Record<string, string | null> = {
    status: filters.status, category: filters.category, priority: filters.priority, school: filters.organizationId,
    epic: filters.epicId, q: filters.q, sort: filters.sort === "newest" ? null : filters.sort, page: null,
  };
  for (const [key, value] of Object.entries({ ...current, ...change })) if (value) params.set(key, value);
  const query = params.toString();
  return query ? `/feedback?${query}` : "/feedback";
}

function sortLabel(sort: (typeof feedbackSorts)[number], language: InterfaceLanguage) {
  const t = interfaceText(language);
  return { newest: t("Nieuwste eerst", "En yeni"), oldest: t("Oudste eerst", "En eski"), priority: t("Prioriteit", "Öncelik"), updated: t("Laatst bijgewerkt", "Son güncellenen") }[sort];
}

/** LMS-146: triage queue, only for the platformbeheerder. v1.4.36 (#216): in de Kademe-stijl, in de gewone beheeromgeving. */
function FeedbackFilterBar({ language, filters, schools, epics }: {
  language: InterfaceLanguage;
  filters: FeedbackQueueFilters;
  schools: Array<{ id: string; name: string }>;
  epics: FeedbackEpic[];
}) {
  const t = interfaceText(language);
  return (
    <form className="tr-filters" method="get" action="/feedback" key={hrefWith(filters, {})}>
      <span className="k-search-field tr-search">
        <UiIcon name="search" />
        <input type="search" name="q" defaultValue={filters.q ?? ""} placeholder={t("Zoek op KD-nummer of titel", "KD numarası veya başlık ara")} aria-label={t("Zoeken", "Ara")} />
      </span>
      <CourseBuilderSelect name="status" defaultValue={filters.status ?? ""} label={t("Status", "Durum")}
        options={[
          { value: "", label: t("Alle statussen", "Tüm durumlar") },
          { value: "open", label: t("Open", "Açık") },
          { value: "closed", label: t("Afgesloten", "Kapatılan") },
          ...feedbackStatuses.map((status) => ({ value: status, label: feedbackStatusLabel(status, language) })),
        ]} />
      <CourseBuilderSelect name="category" defaultValue={filters.category ?? ""} label={t("Soort", "Tür")}
        options={[
          { value: "", label: t("Alle soorten", "Tüm türler") },
          ...feedbackCategories.map((category) => ({ value: category, label: feedbackCategoryLabel(category, language) })),
        ]} />
      <CourseBuilderSelect name="priority" defaultValue={filters.priority ?? ""} label={t("Prioriteit", "Öncelik")}
        options={[
          { value: "", label: t("Alle prioriteiten", "Tüm öncelikler") },
          { value: "none", label: t("Zonder prioriteit", "Önceliksiz") },
          ...feedbackPriorities.map((priority) => ({ value: priority, label: feedbackPriorityLabel(priority, language) })),
        ]} />
      <CourseBuilderSelect name="school" defaultValue={filters.organizationId ?? ""} label={t("School", "Okul")}
        options={[
          { value: "", label: t("Alle scholen", "Tüm okullar") },
          ...schools.map((school) => ({ value: school.id, label: school.name })),
        ]} />
      <CourseBuilderSelect name="epic" defaultValue={filters.epicId ?? ""} label="Epic"
        options={[
          { value: "", label: t("Alle epics", "Tüm epikler") },
          { value: "none", label: t("Zonder epic", "Epiksiz") },
          ...epics.map((epic) => ({ value: epic.id, label: epic.title })),
        ]} />
      <CourseBuilderSelect name="sort" defaultValue={filters.sort} label={t("Sorteren", "Sırala")}
        options={feedbackSorts.map((sort) => ({ value: sort, label: sortLabel(sort, language) }))} />
      <span className="tr-filter-actions">
        <button type="submit" className="secondary-action">{t("Toepassen", "Uygula")}</button>
        <Link className="tr-reset" href="/feedback">{t("Wissen", "Temizle")}</Link>
      </span>
    </form>
  );
}

export default async function FeedbackTriagePage({ searchParams }: { searchParams: SearchParams }) {
  await requirePrivacyConsent();
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const filters = parseFeedbackQueueFilters(toParams(await searchParams));
  let queue: FeedbackQueue;
  let epics: FeedbackEpic[];
  let schools: Array<{ id: string; name: string }>;
  try {
    await requireFeedbackTriage();
    const store = await getFeedbackTriageStore();
    [queue, epics, schools] = await Promise.all([store.queue(filters), store.epics(), store.schools()]);
  } catch (error) {
    if (error instanceof AuthorizationError && error.code === "unauthenticated") redirect("/login");
    if (error instanceof AuthorizationError && error.code === "forbidden") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  const [user, access] = await Promise.all([getAuthenticatedUser().catch(() => null), getAdminPortalAccess()]);
  const { format } = interfaceNumber(language);
  const counts = queue.counts;
  const open = counts.NEW + counts.IN_REVIEW + counts.PLANNED + counts.IN_PROGRESS;
  const closed = counts.DELIVERED + counts.REJECTED + counts.DUPLICATE;
  const pages = Math.max(1, Math.ceil(queue.total / queue.pageSize));
  // v1.4.36 (#216): de statusfilters zijn links met een teller, zoals in de mockup.
  const statusLinks: Array<{ value: FeedbackQueueFilters["status"]; label: string; count: number }> = [
    { value: "NEW", label: t("Nieuw", "Yeni"), count: counts.NEW },
    { value: "IN_REVIEW", label: t("In beoordeling", "İnceleniyor"), count: counts.IN_REVIEW },
    { value: "PLANNED", label: t("Gepland", "Planlandı"), count: counts.PLANNED },
    { value: "IN_PROGRESS", label: t("In uitvoering", "Sürüyor"), count: counts.IN_PROGRESS },
    { value: "open", label: t("Alle open", "Tüm açıklar"), count: open },
    { value: "closed", label: t("Afgesloten", "Kapatılanlar"), count: closed },
    { value: null, label: t("Alle", "Tümü"), count: open + closed },
  ];

  const content = (
    <div className="admin-page tr-page">
      <KPageHeader eyebrow={t("Platform", "Platform")} title={t("Wachtrij meldingen", "Bildirim kuyruğu")}
        description={t("Eén wachtrij voor alle scholen. Beoordeel nieuwe meldingen: status, prioriteit en soort. Koppel meldingen die samen worden opgelost aan een epic.",
          "Tüm okullar için tek kuyruk. Yeni bildirimleri değerlendirin: durum, öncelik ve tür. Birlikte çözülecek bildirimleri bir epiğe bağlayın.")} />

      <nav className="k-filter-bar tr-status-filters" aria-label={t("Filter op status", "Duruma göre filtrele")}>
        {statusLinks.map((link) => {
          const active = filters.status === link.value;
          return (
            <Link key={link.value ?? "all"} className="k-filter-button" href={hrefWith(filters, { status: link.value, epic: null })} aria-current={active ? "page" : undefined} prefetch={false}>
              {link.label}<span className="k-filter-count">{format(link.count)}</span>
            </Link>
          );
        })}
      </nav>

      {queue.urgentOpenBugs > 0 ? (
        <p className="tr-urgent">
          <UiIcon name="alert" />
          <span>{queue.urgentOpenBugs === 1 ? t("1 open bug met prioriteit hoog of dringend.", "Yüksek veya acil öncelikli 1 açık hata.") : t(`${format(queue.urgentOpenBugs)} open bugs met prioriteit hoog of dringend.`, `Yüksek veya acil öncelikli ${format(queue.urgentOpenBugs)} açık hata.`)}</span>
          <Link href="/feedback?status=open&category=BUG&sort=priority" prefetch={false}>{t("Bekijken", "Göster")}</Link>
        </p>
      ) : null}

      <FeedbackTriageBoard
        language={language}
        queue={queue}
        epics={epics}
        filters={filters}
        filterBar={<FeedbackFilterBar language={language} filters={filters} schools={schools} epics={epics} />}
        pagination={pages > 1 ? (
          <nav className="tr-pages" aria-label={t("Pagina's", "Sayfalar")}>
            {filters.page > 1 ? <Link href={hrefWith(filters, { page: String(filters.page - 1) })}><UiIcon name="previous" />{t("Vorige", "Önceki")}</Link> : <span />}
            <span>{t(`Pagina ${filters.page} van ${pages}`, `Sayfa ${filters.page} / ${pages}`)}</span>
            {filters.page < pages ? <Link href={hrefWith(filters, { page: String(filters.page + 1) })}>{t("Volgende", "Sonraki")}<UiIcon name="next" /></Link> : <span />}
          </nav>
        ) : null}
      />
      <p className="tr-footer">{t("Prioriteit, epics en interne notities zijn alleen voor jou zichtbaar. De indiener ziet status, reacties en duplicaatmeldingen.",
        "Öncelik, epikler ve iç notlar yalnızca size görünür. Bildiren kişi durumu, yanıtları ve mükerrer bildirimleri görür.")}</p>
    </div>
  );

  if (access.kind === "allowed") {
    return <AdminWorkspace profile={access.profile} role={access.tenant.role} language={language}>{content}</AdminWorkspace>;
  }
  return (
    <AdminWorkspace profile={{ name: user?.name ?? null, email: user?.email ?? "", organizationName: t("Alle scholen", "Tüm okullar"), platformAdmin: true }} language={language}>
      {content}
    </AdminWorkspace>
  );
}
