import { redirect } from "next/navigation";
import { AdminWorkspace } from "@/components/admin-workspace";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { KIconTile, KPageHeader, KStatTile, KStatusText } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import { getAdminPortalAccess } from "@/lib/admin-portal-server";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { feedbackCategoryLabel, feedbackTicketCode } from "@/lib/feedback-core";
import type { FeedbackQueueFilters } from "@/lib/feedback-triage-core";
import { getFeedbackTriageStore } from "@/lib/feedback-triage-server";
import { interfaceLocale, interfaceNumber, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { listOrganizations } from "@/lib/organization-directory";
import { platformGreeting, relativeDaysLabel, summarizePlatformSchools } from "@/lib/platform-start-core";
import { requirePrivacyConsent } from "@/lib/privacy-consent-server";
import { getTwoFactorStore } from "@/lib/two-factor-server";
import "../admin/dashboard.css";
import "./platform.css";
import { logFailure } from "@/lib/log-failure";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata() {
  return { title: interfaceText(await readInterfaceLanguage())("Start | Kademe", "Başlangıç | Kademe") };
}

const queueFilters = (change: Partial<FeedbackQueueFilters>): FeedbackQueueFilters => ({
  status: null, category: null, priority: null, organizationId: null, epicId: null, q: null, sort: "newest", page: 1, ...change,
});

/** v1.4.35 (#216): de platformbeheerder begint bij wat aandacht vraagt: nieuwe meldingen en inactieve scholen. */
export default async function PlatformStartPage() {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  await requirePrivacyConsent();
  const [language, access] = await Promise.all([readInterfaceLanguage(), getAdminPortalAccess()]);
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);

  let directory: Awaited<ReturnType<typeof listOrganizations>>;
  try {
    directory = await listOrganizations(user.id);
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/platform" });
    return <AdminDataUnavailableView language={language} />;
  }
  if (!directory.platformAdmin) return <AccessUnavailableView language={language} />;

  let feedback;
  let twoFactorOn: boolean;
  try {
    twoFactorOn = (await (await getTwoFactorStore()).status(user.id)).enabledAt !== null;
    const store = await getFeedbackTriageStore();
    const [oldestNew, latestOpen, high, urgent] = await Promise.all([
      store.queue(queueFilters({ status: "NEW", sort: "oldest" })),
      store.queue(queueFilters({ status: "open", sort: "newest" })),
      store.queue(queueFilters({ status: "NEW", priority: "HIGH" })),
      store.queue(queueFilters({ status: "NEW", priority: "URGENT" })),
    ]);
    feedback = { oldestNew, latestOpen, highNew: high.total + urgent.total };
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/platform" });
    return <AdminDataUnavailableView language={language} />;
  }

  const now = new Date();
  const schools = summarizePlatformSchools(directory.organizations.map((school) => ({
    name: school.name, archived: school.archivedAt !== null, inactiveAt: school.inactiveAt, learnerCount: school.learnerCount,
  })));
  const counts = feedback.oldestNew.counts;
  const newCount = counts.NEW;
  const openCount = counts.NEW + counts.IN_REVIEW + counts.PLANNED + counts.IN_PROGRESS;
  const oldest = feedback.oldestNew.tickets[0];
  const latest = feedback.latestOpen.tickets.slice(0, 3);
  const dateLabel = new Intl.DateTimeFormat(interfaceLocale(language), { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Brussels" }).format(now);
  const shortDate = new Intl.DateTimeFormat(interfaceLocale(language), { day: "numeric", month: "short", timeZone: "Europe/Brussels" });
  const capitalized = dateLabel.charAt(0).toLocaleUpperCase(interfaceLocale(language)) + dateLabel.slice(1);

  const feedbackTitle = newCount === 1 ? t("1 nieuwe melding", "1 yeni bildirim") : t(`${format(newCount)} nieuwe meldingen`, `${format(newCount)} yeni bildirim`);
  const feedbackHint = oldest ? [
    t(`Oudste: ${feedbackTicketCode(oldest.number)}, ${relativeDaysLabel(oldest.createdAt, now, "nl")}.`,
      `En eski: ${feedbackTicketCode(oldest.number)}, ${relativeDaysLabel(oldest.createdAt, now, "tr")}.`),
    feedback.highNew > 0 ? t(` ${format(feedback.highNew)} met prioriteit hoog of dringend.`, ` ${format(feedback.highNew)} tanesi yüksek veya acil öncelikli.`) : "",
  ].join("") : null;
  const inactiveTitle = schools.inactive.length === 1 ? t("1 inactieve school", "1 pasif okul") : t(`${format(schools.inactive.length)} inactieve scholen`, `${format(schools.inactive.length)} pasif okul`);
  const inactiveHint = schools.inactive.slice(0, 3)
    .map((school) => t(`${school.name} (sinds ${shortDate.format(school.since)})`, `${school.name} (${shortDate.format(school.since)} tarihinden beri)`))
    .join(", ") + (schools.inactive.length > 3 ? t(` en nog ${schools.inactive.length - 3}`, ` ve ${schools.inactive.length - 3} okul daha`) : "");

  const tiles = [
    {
      key: "feedback", icon: "flag" as const, empty: newCount === 0, title: newCount === 0 ? t("Geen nieuwe meldingen", "Yeni bildirim yok") : feedbackTitle,
      hint: newCount === 0 ? t("Alles is bekeken. Nieuwe meldingen van scholen komen vanzelf in de wachtrij.", "Hepsi incelendi. Okullardan gelen yeni bildirimler kuyruğa kendiliğinden düşer.") : feedbackHint,
      action: t("Naar de wachtrij", "Kuyruğa git"), href: newCount === 0 ? "/feedback?status=open" : "/feedback?status=NEW&sort=oldest",
    },
    {
      key: "schools", icon: "pause" as const, empty: schools.inactive.length === 0,
      title: schools.inactive.length === 0 ? t("Geen inactieve scholen", "Pasif okul yok") : inactiveTitle,
      hint: schools.inactive.length === 0 ? t("Elke school kan aanmelden en lesgeven.", "Her okul giriş yapıp ders verebiliyor.") : inactiveHint,
      action: t("Scholen bekijken", "Okullara bak"), href: "/organizations",
    },
    {
      // LMS-189 (#268): vóór de eerste echte leerling moet de tweede stap bij het aanmelden aanstaan.
      key: "security", icon: "lock" as const, empty: twoFactorOn,
      title: twoFactorOn ? t("Tweestapslogin staat aan", "İki adımlı giriş açık") : t("Zet tweestapslogin aan", "İki adımlı girişi aç"),
      hint: twoFactorOn ? t("Aanmelden vraagt je wachtwoord en een code van je telefoon.", "Giriş için parolan ve telefonundaki kod gerekir.")
        : t("Je kunt bij alle scholen. Bescherm je account met een code van je telefoon.", "Tüm okullara erişebiliyorsun. Hesabını telefonundaki kodla koru."),
      action: twoFactorOn ? t("Bekijken", "Görüntüle") : t("Instellen", "Ayarla"), href: "/platform/security",
    },
  ];

  const content = (
    <div className="admin-page dashboard-page platform-start">
      <KPageHeader eyebrow={t("Platform", "Platform")} title={platformGreeting(now, language)}
        description={t(
          `${capitalized} · ${schools.total === 1 ? "1 school" : `${format(schools.total)} scholen`}, ${openCount === 1 ? "1 open melding" : `${format(openCount)} open meldingen`}.`,
          `${capitalized} · ${format(schools.total)} okul, ${format(openCount)} açık bildirim.`,
        )} />

      <section className="teacher-todo" aria-labelledby="platform-todo-title">
        <h2 id="platform-todo-title">{t("Te doen", "Yapılacaklar")}</h2>
        <ul className="teacher-todo-grid platform-todo-grid">
          {tiles.map((tile) => (
            <li key={tile.key} className="teacher-todo-tile platform-todo-tile" data-empty={tile.empty ? "true" : undefined}>
              <KIconTile icon={tile.empty ? "checkCircle" : tile.icon} tone={tile.empty ? "neutral" : "accent"} size={56} />
              <div className="platform-todo-text">
                <p className="teacher-todo-title">{tile.title}</p>
                {tile.hint ? <p className="platform-todo-hint">{tile.hint}</p> : null}
              </div>
              <a className={tile.empty ? "secondary-action" : "primary-action"} href={tile.href}>{tile.action}<UiIcon name="arrow" /></a>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="platform-figures-title">
        <h2 className="admin-dashboard-section-title platform-section-title" id="platform-figures-title">{t("In cijfers", "Rakamlarla")}</h2>
        <div className="platform-stat-grid">
          <KStatTile visual={<KIconTile icon="organizations" size={40} />} value={format(schools.total)} label={t("Scholen", "Okul")}
            hint={t(`${format(schools.active)} actief, ${format(schools.inactive.length)} inactief`, `${format(schools.active)} aktif, ${format(schools.inactive.length)} pasif`)} neutral={schools.total === 0} />
          <KStatTile visual={<KIconTile icon="flag" size={40} />} value={format(openCount)} label={t("Open meldingen", "Açık bildirim")}
            hint={t(`${format(newCount)} nieuw`, `${format(newCount)} yeni`)} neutral={openCount === 0} />
          <KStatTile visual={<KIconTile icon="employees" size={40} />} value={format(schools.learners)} label={t("Leerlingen", "Öğrenci")}
            hint={t("in alle scholen", "tüm okullarda")} neutral={schools.learners === 0} />
          <KStatTile visual={<KIconTile icon="alert" size={40} tone={feedback.oldestNew.urgentOpenBugs === 0 ? "neutral" : "accent"} />} value={format(feedback.oldestNew.urgentOpenBugs)}
            label={t("Urgente bugs", "Acil hata")} hint={feedback.oldestNew.urgentOpenBugs === 0 ? t("Niets dringends", "Acil bir şey yok") : t("open, prioriteit hoog of dringend", "açık, yüksek veya acil öncelik")}
            neutral={feedback.oldestNew.urgentOpenBugs === 0} />
        </div>
      </section>

      <section className="platform-latest" aria-labelledby="platform-latest-title">
        <div className="platform-latest-head">
          <h2 id="platform-latest-title">{t("Laatste meldingen", "Son bildirimler")}</h2>
          <a className="secondary-action" href="/feedback?status=open">{t("Alle meldingen", "Tüm bildirimler")}<UiIcon name="arrow" /></a>
        </div>
        {latest.length === 0 ? (
          <p className="platform-latest-empty">{t("Er zijn geen open meldingen.", "Açık bildirim yok.")}</p>
        ) : (
          <ul className="platform-latest-list">
            {latest.map((ticket) => (
              <li key={ticket.id}>
                <span className="platform-ticket-code">{feedbackTicketCode(ticket.number)}</span>
                <span className="platform-ticket-text">
                  <a href={`/feedback?q=${encodeURIComponent(feedbackTicketCode(ticket.number))}`}>{ticket.title}</a>
                  <small>{ticket.organizationName} · {feedbackCategoryLabel(ticket.category, language)} · {relativeDaysLabel(ticket.createdAt, now, language)}</small>
                </span>
                {ticket.status === "NEW" ? <KStatusText status="info" icon="bell">{t("Nieuw", "Yeni")}</KStatusText> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );

  if (access.kind === "allowed") {
    return <AdminWorkspace profile={access.profile} role={access.tenant.role} language={language}>{content}</AdminWorkspace>;
  }
  return (
    <AdminWorkspace profile={{ name: user.name, email: user.email, organizationName: t("Alle scholen", "Tüm okullar"), platformAdmin: true }} language={language}>
      {content}
    </AdminWorkspace>
  );
}
