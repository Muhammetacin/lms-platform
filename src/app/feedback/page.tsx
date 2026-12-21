import Link from "next/link";
import { redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { KademeMark } from "@/components/brand-logo";
import { FeedbackTriageBoard } from "@/components/feedback-triage-board";
import { UiIcon } from "@/components/ui-icon";
import { UserMenu } from "@/components/user-menu";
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
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { RELEASE_VERSION } from "@/lib/release-version";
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

/** LMS-146: triage queue in Regie style, only for the platformbeheerder. */
function FeedbackFilterBar({ language, filters, schools, epics }: {
  language: InterfaceLanguage;
  filters: FeedbackQueueFilters;
  schools: Array<{ id: string; name: string }>;
  epics: FeedbackEpic[];
}) {
  const t = interfaceText(language);
  return (
    <form className="tr-filters" method="get" action="/feedback">
      <input type="search" name="q" defaultValue={filters.q ?? ""} placeholder={t("Zoek op KD-nummer of titel", "KD numarası veya başlık ara")} aria-label={t("Zoeken", "Ara")} />
      <select name="status" defaultValue={filters.status ?? ""} aria-label={t("Status", "Durum")}>
        <option value="">{t("Alle statussen", "Tüm durumlar")}</option>
        <option value="open">{t("Open", "Açık")}</option>
        <option value="closed">{t("Afgesloten", "Kapatılan")}</option>
        {feedbackStatuses.map((status) => <option key={status} value={status}>{feedbackStatusLabel(status, language)}</option>)}
      </select>
      <select name="category" defaultValue={filters.category ?? ""} aria-label={t("Soort", "Tür")}>
        <option value="">{t("Alle soorten", "Tüm türler")}</option>
        {feedbackCategories.map((category) => <option key={category} value={category}>{feedbackCategoryLabel(category, language)}</option>)}
      </select>
      <select name="priority" defaultValue={filters.priority ?? ""} aria-label={t("Prioriteit", "Öncelik")}>
        <option value="">{t("Alle prioriteiten", "Tüm öncelikler")}</option>
        <option value="none">{t("Zonder prioriteit", "Önceliksiz")}</option>
        {feedbackPriorities.map((priority) => <option key={priority} value={priority}>{feedbackPriorityLabel(priority, language)}</option>)}
      </select>
      <select name="school" defaultValue={filters.organizationId ?? ""} aria-label={t("School", "Okul")}>
        <option value="">{t("Alle scholen", "Tüm okullar")}</option>
        {schools.map((school) => <option key={school.id} value={school.id}>{school.name}</option>)}
      </select>
      <select name="epic" defaultValue={filters.epicId ?? ""} aria-label="Epic">
        <option value="">{t("Alle epics", "Tüm epikler")}</option>
        <option value="none">{t("Zonder epic", "Epiksiz")}</option>
        {epics.map((epic) => <option key={epic.id} value={epic.id}>{epic.title}</option>)}
      </select>
      <select name="sort" defaultValue={filters.sort} aria-label={t("Sorteren", "Sırala")}>
        {feedbackSorts.map((sort) => <option key={sort} value={sort}>{sortLabel(sort, language)}</option>)}
      </select>
      <button type="submit">{t("Toepassen", "Uygula")}</button>
      <Link className="tr-reset" href="/feedback">{t("Wissen", "Temizle")}</Link>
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
  const user = await getAuthenticatedUser().catch(() => null);
  const adminName = user?.name?.trim() || user?.email;
  const open = queue.counts.NEW + queue.counts.IN_REVIEW + queue.counts.PLANNED + queue.counts.IN_PROGRESS;
  const pages = Math.max(1, Math.ceil(queue.total / queue.pageSize));
  const navigation = [
    { href: "/feedback?status=open", label: t("Open meldingen", "Açık bildirimler"), active: filters.status === "open" },
    { href: "/feedback", label: t("Alle meldingen", "Tüm bildirimler"), active: filters.status === null && !filters.epicId },
    { href: "/feedback?status=NEW", label: t("Nieuw", "Yeni"), active: filters.status === "NEW" },
    { href: "/feedback?status=closed", label: t("Afgesloten", "Kapatılanlar"), active: filters.status === "closed" },
  ];

  return (
    <div className="tr-shell">
      <aside className="tr-rail" aria-label={t("Meldingen", "Bildirimler")}>
        <Link className="tr-brand" href="/feedback">
          <span className="tr-logo" aria-hidden="true"><KademeMark /></span>
          <span>Kademe<small>{t("MELDINGEN", "BİLDİRİMLER")}</small></span>
        </Link>
        <nav aria-label={t("Wachtrij", "Kuyruk")}>
          {navigation.map((item) => (
            <Link key={item.href} href={item.href} aria-current={item.active ? "page" : undefined}>{item.label}</Link>
          ))}
        </nav>
        <div className="tr-rail-foot">
          <Link href="/admin">{t("← Naar het beheer", "← Yönetime dön")}</Link>
          <Link href="/organizations">{t("Scholen", "Okullar")}</Link>
          <small className="portal-version-label">{RELEASE_VERSION}</small>
        </div>
      </aside>

      <main className="tr-main" id="admin-main">
        <header className="tr-top"><span>{t("Platform", "Platform")} <b>/</b> {t("Meldingen", "Bildirimler")}</span><UserMenu name={adminName} detail={t("Platformbeheerder", "Platform yöneticisi")} /></header>
        <div className="tr-content">
          <section className="tr-hero">
            <div>
              <p className="tr-eyebrow">{t("TRIAGE", "TRİYAJ")}</p>
              <h1>{t("Wachtrij", "Kuyruk")}</h1>
              <p>{t("Meldingen van alle scholen: sorteren, filteren, samenvoegen tot epics en duplicaten markeren.",
                "Tüm okulların bildirimleri: sırala, filtrele, epiklerde birleştir ve mükerrerleri işaretle.")}</p>
            </div>
          </section>

          <div className="tr-metrics">
            <Link className="tr-metric" href="/feedback?status=NEW"><i>{t("Nieuw", "Yeni")}</i><strong>{queue.counts.NEW}</strong><span>{t("nog niet bekeken", "henüz incelenmedi")}</span></Link>
            <Link className="tr-metric" href="/feedback?status=IN_REVIEW"><i>{t("In beoordeling", "İnceleniyor")}</i><strong>{queue.counts.IN_REVIEW}</strong><span>{t("wacht op een besluit", "karar bekliyor")}</span></Link>
            <Link className="tr-metric" href="/feedback?status=open&sort=priority"><i>{t("Open", "Açık")}</i><strong>{open}</strong><span>{t(`waarvan ${queue.counts.PLANNED + queue.counts.IN_PROGRESS} gepland of bezig`, `${queue.counts.PLANNED + queue.counts.IN_PROGRESS} planlı veya sürüyor`)}</span></Link>
            <Link className="tr-metric" href="/feedback?status=open&category=BUG&sort=priority"><i>{t("Urgente bugs", "Acil hatalar")}</i><strong>{queue.urgentOpenBugs}</strong><span>{t("open, prioriteit hoog of dringend", "açık, öncelik yüksek veya acil")}</span></Link>
          </div>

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
          <footer className="tr-footer">{t("Prioriteit, epics en interne notities zijn alleen voor jou zichtbaar. De indiener ziet status, reacties en duplicaatmeldingen.",
            "Öncelik, epikler ve iç notlar yalnızca size görünür. Bildiren kişi durumu, yanıtları ve mükerrer bildirimleri görür.")}</footer>
        </div>
      </main>
    </div>
  );
}
