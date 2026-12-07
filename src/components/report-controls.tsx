import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Form from "next/form";
import Link from "next/link";
import { ReportStatusSelect } from "@/components/report-status-select";
import { UiIcon } from "@/components/ui-icon";
import { REPORT_SEARCH_LIMIT, reportHref, type ReportFilters as Filters } from "@/lib/reporting-core";

export async function ReportFilters({ path, filters, detail = false }: { path: string; filters: Filters; detail?: boolean }) {
  const t = interfaceText(await readInterfaceLanguage());
  return (
    <Form action={path} className="report-filters" key={reportHref(path, filters)} aria-label={t("Rapportfilters", "Rapor filtreleri")}>
      {detail && filters.course ? <input type="hidden" name="course" value={filters.course} /> : null}
      {detail ? null : (
        <label className="form-field">
          {t("Cursusnaam", "Kurs adı")}
          <input name="course" type="search" maxLength={REPORT_SEARCH_LIMIT} defaultValue={filters.course} />
        </label>
      )}
      <label className="form-field">
        {t("Klasnaam", "Sınıf adı")}
        <input name="team" type="search" maxLength={REPORT_SEARCH_LIMIT} defaultValue={filters.team} />
      </label>
      <ReportStatusSelect initialStatuses={filters.statuses ?? (filters.status ? [filters.status] : [])} />
      <div className="report-filter-actions">
        <button className="primary-action" type="submit"><UiIcon name="filter" />{t("Filters toepassen", "Filtreleri uygula")}</button>
        <Link className="secondary-action report-icon-action" href={detail ? reportHref(path, { ...filters, team: "", status: "", statuses: undefined }) : path}
          aria-label={t("Wissen", "Temizle")} title={t("Wissen", "Temizle")}><UiIcon name="reset" /></Link>
      </div>
    </Form>
  );
}

export async function ReportPagination({ path, filters, hasNext }: { path: string; filters: Filters; hasNext: boolean }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  if (filters.page === 1 && !hasNext) return null;
  return (
    <nav className="report-pagination" aria-label={t("Rapportpagina’s", "Rapor sayfaları")}>
      {filters.page > 1 ? <Link className="secondary-action report-icon-action" href={reportHref(path, filters, filters.page - 1)}
        aria-label={t("Vorige", "Önceki")} title={t("Vorige", "Önceki")}><UiIcon name="previous" /></Link> : null}
      <span>{t("Pagina", "Sayfa")} {interfaceNumber(language).format(filters.page)}</span>
      {hasNext ? <Link className="secondary-action report-icon-action" href={reportHref(path, filters, filters.page + 1)}
        aria-label={t("Volgende", "Sonraki")} title={t("Volgende", "Sonraki")}><UiIcon name="next" /></Link> : null}
    </nav>
  );
}
