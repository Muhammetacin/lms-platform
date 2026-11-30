import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Form from "next/form";
import Link from "next/link";
import { progressLabels } from "@/lib/learning-progress";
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
        {t("Teamnaam", "Ekip adı")}
        <input name="team" type="search" maxLength={REPORT_SEARCH_LIMIT} defaultValue={filters.team} />
      </label>
      <label className="form-field">
        {t("Voortgangsstatus", "İlerleme durumu")}
        <select name="status" defaultValue={filters.status}>
          <option value="">{t("Alle statussen", "Tüm durumlar")}</option>
          <option value="notStarted">{t(progressLabels.notStarted, "Başlanmadı")}</option>
          <option value="inProgress">{t(progressLabels.inProgress, "Devam ediyor")}</option>
          <option value="completed">{t(progressLabels.completed, "Tamamlandı")}</option>
        </select>
      </label>
      <div className="report-filter-actions">
        <button className="primary-action" type="submit">{t("Filters toepassen", "Filtreleri uygula")}</button>
        <Link className="secondary-action" href={detail ? reportHref(path, { ...filters, team: "", status: "" }) : path}>{t("Wissen", "Temizle")}</Link>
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
      {filters.page > 1 ? <Link href={reportHref(path, filters, filters.page - 1)}>{t("Vorige", "Önceki")}</Link> : null}
      <span>{t("Pagina", "Sayfa")} {interfaceNumber(language).format(filters.page)}</span>
      {hasNext ? <Link href={reportHref(path, filters, filters.page + 1)}>{t("Volgende", "Sonraki")}</Link> : null}
    </nav>
  );
}
