import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { PageHeader } from "@/components/page-header";
import { UiIcon } from "@/components/ui-icon";
import {
  auditActionLabel,
  auditActions,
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

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Auditlog | Kademe", "Denetim kaydı | Kademe") };
}

export const dynamic = "force-dynamic";

const path = "/admin/audit";

function retentionDays() {
  try {
    return readAuditRetentionDays(process.env.AUDIT_RETENTION_DAYS);
  } catch {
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
    <div className="admin-page reports-page audit-page">
      <PageHeader title={t("Auditlog", "Denetim kaydı")} eyebrow={t("Toezicht", "Denetim")} />
      <p className="reports-context">
        {t("Wie wat heeft gewijzigd in deze school, zoals leerlingen, klassen, cursustoegang en klasbadges. Alleen de directeur ziet dit.",
          "Bu okulda kimin neyi değiştirdiği: öğrenciler, sınıflar, kurs erişimi ve sınıf rozetleri. Bunu yalnızca müdür görür.")}
        {days ? <>{" "}{t(`Regels ouder dan ${interfaceNumber(language).format(days)} dagen worden automatisch verwijderd.`,
          `${interfaceNumber(language).format(days)} günden eski kayıtlar otomatik olarak silinir.`)}</> : null}
      </p>
      <Form action={path} className="report-filters" key={auditHref(path, filters)} aria-label={t("Auditfilters", "Denetim filtreleri")}>
        <label className="form-field">
          {t("Actie", "İşlem")}
          <select name="action" defaultValue={filters.action}>
            <option value="">{t("Alle acties", "Tüm işlemler")}</option>
            {auditActions.map((action) => <option key={action} value={action}>{auditActionLabel(action, language)}</option>)}
          </select>
        </label>
        <div className="report-filter-actions">
          <button className="primary-action" type="submit"><UiIcon name="filter" />{t("Filter toepassen", "Filtreyi uygula")}</button>
          <Link className="secondary-action report-icon-action" href={path} aria-label={t("Wissen", "Temizle")} title={t("Wissen", "Temizle")}><UiIcon name="reset" /></Link>
        </div>
      </Form>
      {result.rows.length ? (
        <div className="report-table" role="region" aria-label={t("Auditlog", "Denetim kaydı")} tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">{t("Tijdstip", "Zaman")}</th>
                <th scope="col">{t("Door", "Yapan")}</th>
                <th scope="col">{t("Actie", "İşlem")}</th>
                <th scope="col">{t("Betreft", "İlgili")}</th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row) => (
                <tr key={row.id}>
                  <td><time dateTime={row.createdAt.toISOString()}>{time.format(row.createdAt)}</time></td>
                  <td>{auditPartyLabel(row.actor, language)}</td>
                  <td>{auditActionLabel(row.action, language)}</td>
                  <td>
                    {auditPartyLabel(row.target, language)}
                    {row.related && !(row.target.kind === "badge" && row.target.learner) ? <span className="report-member-email">{auditPartyLabel(row.related, language)}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="report-empty">
          {filters.page > 1 ? <>{t("Geen regels op deze pagina.", "Bu sayfada kayıt yok.")}{" "}<Link href={auditHref(path, filters)}>{t("Naar de eerste pagina", "İlk sayfaya git")}</Link></>
            : t("Nog geen acties vastgelegd voor deze filter.", "Bu filtre için henüz kayıtlı işlem yok.")}
        </p>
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
