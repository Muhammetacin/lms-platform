import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { KIconTile, KPageHeader, KStateCard } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import {
  auditActionCategory,
  auditActionLabel,
  auditActions,
  auditCategoryIcons,
  auditCategoryLabel,
  auditHref,
  auditPartyLabel,
  readAuditFilters,
  readAuditRetentionDays,
} from "@/lib/audit-log-core";
import { getAuditLog } from "@/lib/audit-log-server";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { interfaceLocale, interfaceNumber, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import "../reports/reports.css";
import "./audit.css";
import { logFailure } from "@/lib/log-failure";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Auditlog | Kademe", "Denetim kaydı | Kademe") };
}

export const dynamic = "force-dynamic";

const path = "/admin/audit";

function retentionDays() {
  try {
    return readAuditRetentionDays(process.env.AUDIT_RETENTION_DAYS);
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/admin/audit" });
    return null;
  }
}

export default async function AuditLogPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const filters = readAuditFilters(await searchParams);
  let result: Awaited<ReturnType<typeof getAuditLog>>;
  try {
    result = await getAuditLog(filters);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  const time = new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Brussels" });
  const days = retentionDays();

  return (
    <div className="admin-page k-admin-page reports-page audit-page">
      <KPageHeader
        eyebrow={t("Mijn school", "Okulum")}
        title={t("Auditlog", "Denetim kaydı")}
        description={<>
          {t("Wie wat heeft gewijzigd in deze school, zoals leerlingen, klassen, cursustoegang en klasbadges. Alleen de directeur ziet dit.",
            "Bu okulda kimin neyi değiştirdiği: öğrenciler, sınıflar, kurs erişimi ve sınıf rozetleri. Bunu yalnızca müdür görür.")}
          {days ? <>{" "}{t(`Regels ouder dan ${interfaceNumber(language).format(days)} dagen worden automatisch verwijderd.`,
            `${interfaceNumber(language).format(days)} günden eski kayıtlar otomatik olarak silinir.`)}</> : null}
        </>}
      />
      <Form action={path} className="report-filters" key={auditHref(path, filters)} aria-label={t("Auditfilters", "Denetim filtreleri")}>
        <label className="form-field">
          {t("Actie", "İşlem")}
          <CourseBuilderSelect name="action" defaultValue={filters.action ?? ""} label={t("Actie", "İşlem")}
            options={[
              { value: "", label: t("Alle acties", "Tüm işlemler") },
              ...auditActions.map((action) => ({ value: action, label: auditActionLabel(action, language) })),
            ]} />
        </label>
        <div className="report-filter-actions">
          <button className="primary-action" type="submit"><UiIcon name="filter" />{t("Filter toepassen", "Filtreyi uygula")}</button>
          <Link className="secondary-action report-icon-action" href={path} aria-label={t("Wissen", "Temizle")} title={t("Wissen", "Temizle")}><UiIcon name="reset" /></Link>
        </div>
      </Form>
      {result.rows.length ? (
        <ol className="k-card audit-events" aria-label={t("Auditlog", "Denetim kaydı")}>
          {result.rows.map((row) => {
            const category = auditActionCategory(row.action);
            return (
              <li key={row.id} className="audit-event">
                <KIconTile icon={auditCategoryIcons[category]} tone={category === "privacy" ? "accent" : "neutral"} size={40} />
                <div className="audit-event-text">
                  <p className="audit-event-title"><strong>{auditPartyLabel(row.actor, language)}</strong>{" · "}{auditActionLabel(row.action, language)}</p>
                  <p className="audit-event-target">
                    <span className="k-visually-hidden">{t("Betreft: ", "İlgili: ")}</span>
                    {auditPartyLabel(row.target, language)}
                    {row.related && !(row.target.kind === "badge" && row.target.learner) ? <> · {auditPartyLabel(row.related, language)}</> : null}
                  </p>
                  <p className="audit-event-meta">
                    <time dateTime={row.createdAt.toISOString()}>{time.format(row.createdAt)}</time>{" · "}{auditCategoryLabel(category, language)}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <KStateCard illustration="empty"
          title={filters.page > 1 ? t("Geen regels op deze pagina.", "Bu sayfada kayıt yok.") : t("Nog geen acties vastgelegd voor deze filter.", "Bu filtre için henüz kayıtlı işlem yok.")}
          text={filters.page > 1 ? undefined : t("Zodra iemand iets wijzigt in de school, verschijnt het hier.", "Okulda biri bir şey değiştirdiğinde burada görünür.")}
          action={filters.page > 1 ? <Link className="secondary-action" href={auditHref(path, filters)}>{t("Naar de eerste pagina", "İlk sayfaya git")}</Link> : undefined} />
      )}
      {filters.page > 1 || result.hasNext ? (
        <nav className="report-pagination" aria-label={t("Auditpagina’s", "Denetim sayfaları")}>
          {filters.page > 1 ? <Link className="secondary-action report-icon-action" href={auditHref(path, filters, filters.page - 1)}
            aria-label={t("Vorige", "Önceki")} title={t("Vorige", "Önceki")}><UiIcon name="previous" /></Link> : null}
          <span>{t("Pagina", "Sayfa")} {interfaceNumber(language).format(filters.page)}</span>
          {result.hasNext ? <Link className="secondary-action report-icon-action" href={auditHref(path, filters, filters.page + 1)}
            aria-label={t("Volgende", "Sonraki")} title={t("Volgende", "Sonraki")}><UiIcon name="next" /></Link> : null}
        </nav>
      ) : null}
    </div>
  );
}
