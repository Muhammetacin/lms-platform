"use client";

import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceText, organizationRoleLabel, interfaceNumber } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { UiIcon } from "@/components/ui-icon";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { CourseBuilderDialog } from "@/components/course-builder-dialog";
import { CourseBuilderToastRegion } from "@/components/course-builder-toast-region";
import { announceCourseBuilderToast } from "@/components/course-builder-toast-region";
import type { Employee } from "@/lib/employee-management-core";
import {
  employeeApiErrorMessage,
  employeeDisplayName,
  employeeImportApiErrorMessage,
  isRecord,
  profileDraftFrom,
  profilePatchFrom,
  validateEmployeeProfileDraft,
  type EmployeeProfileDraft,
} from "@/lib/employee-management-ui-core";
import { EmployeeRoleControl } from "@/components/employee-role-control";
import { canChangeEmployeeRole } from "@/lib/employee-role-policy";
import type { EmployeeProfile } from "@/lib/employee-profile-core";

const employeesEndpoint = "/api/organizations/employees";
const maxImportBytes = 1024 * 1024;
const maxImportRows = 500;

async function readResponseBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function employeeListFrom(value: unknown): Employee[] | null {
  if (!isRecord(value) || !Array.isArray(value.employees)) return null;
  if (!value.employees.every((item) => isRecord(item)
      && typeof item.id === "string" && typeof item.email === "string"
      && (typeof item.name === "string" || item.name === null)
      && typeof item.active === "boolean" && ["OWNER", "ADMIN", "COACH", "MEMBER"].includes(String(item.role))
      && (item.jobTitle === undefined || typeof item.jobTitle === "string" || item.jobTitle === null)
      && (item.department === undefined || typeof item.department === "string" || item.department === null))) return null;
  return value.employees as Employee[];
}

function profileFrom(value: unknown): EmployeeProfile | null {
  if (!isRecord(value) || !isRecord(value.profile)) return null;
  const profile = value.profile;
  if (typeof profile.id !== "string" || typeof profile.email !== "string"
      || typeof profile.active !== "boolean" || !["OWNER", "ADMIN", "COACH", "MEMBER"].includes(String(profile.role))
      || !["employeeName", "jobTitle", "department", "phone", "employeeNumber"].every((field) =>
        profile[field] === undefined || profile[field] === null || typeof profile[field] === "string")) return null;
  return profile as unknown as EmployeeProfile;
}

function redirectForSession(router: ReturnType<typeof useRouter>) {
  router.replace("/login");
  router.refresh();
}

function InvitationDeliveryNotice() {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  return (
    <aside className="employee-invitation-notice" aria-label={t("Bezorging van uitnodiging", "Davet e-postasının teslimi")}>
      <span className="employee-notice-mark" aria-hidden="true">i</span>
      <p><strong>{t("Activatie-uitnodigingen verstuur je vanuit het medewerkersprofiel.", "Etkinleştirme davetleri çalışan profillerinden gönderilir.")}</strong> {t("De e-mailprovider bevestigt de aanvraag. De bezorging volgt apart.", "E-posta sağlayıcısı isteği onaylar. Teslimat ayrıca gerçekleşir.")}</p>
    </aside>
  );
}

export function EmployeeOverview({ actorRole }: { actorRole: EmployeeProfile["role"] }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [roleFilter, setRoleFilter] = useState<Employee["role"] | "all">("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [createPending, setCreatePending] = useState(false);
  const createPendingRef = useRef(false);
  const [createEmail, setCreateEmail] = useState("");
  const [createName, setCreateName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importPending, setImportPending] = useState(false);
  const importPendingRef = useRef(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const importFileInputRef = useRef<HTMLInputElement>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [deactivateTarget, setDeactivateTarget] = useState<Employee | null>(null);
  const [deactivatePending, setDeactivatePending] = useState(false);
  const deactivatePendingRef = useRef(false);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);

  function reloadEmployees() {
    setLoading(true);
    setLoadError(null);
    setReloadVersion((version) => version + 1);
  }

  useEffect(() => {
    let current = true;
    void tenantFetch(employeesEndpoint, { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        const body = await readResponseBody(response);
        if (!current) return;
        if (response.status === 401) {
          redirectForSession(router);
          return;
        }
        const loaded = employeeListFrom(body);
        if (!response.ok || loaded === null) {
          setLoadError(response.status === 403
            ? t("Je hebt geen toegang tot de medewerkers van deze organisatie.", "Bu kuruluşun çalışanlarını görüntüleme izniniz yok.")
            : t("Medewerkersgegevens zijn tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Çalışan verileri şu anda kullanılamıyor. Biraz sonra tekrar deneyin."));
          return;
        }
        setEmployees(loaded.slice(0, 100));
      })
      .catch(() => {
        if (current) setLoadError(t("Medewerkersgegevens zijn tijdelijk niet beschikbaar. Controleer je verbinding en probeer opnieuw.", "Çalışan verileri kullanılamıyor. Bağlantınızı kontrol edip tekrar deneyin."));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => { current = false; };
  }, [reloadVersion, router, t]);

  const normalizedSearch = search.trim().toLocaleLowerCase();
  const filteredEmployees = employees.filter((employee) => {
    const searchMatches = normalizedSearch === "" || [
      employee.name,
      employee.email,
      employee.jobTitle,
      employee.department,
    ].some((value) => value?.toLocaleLowerCase().includes(normalizedSearch));
    const statusMatches = statusFilter === "all"
      || (statusFilter === "active" ? employee.active : !employee.active);
    const roleMatches = roleFilter === "all" || employee.role === roleFilter;
    return searchMatches && statusMatches && roleMatches;
  });

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createPendingRef.current) return;
    setCreateError(null);
    createPendingRef.current = true;
    setCreatePending(true);
    try {
      const response = await tenantFetch(employeesEndpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: createEmail, name: createName }),
      });
      const body = await readResponseBody(response);
      if (response.status === 401) {
        redirectForSession(router);
        return;
      }
      if (!response.ok) {
        setCreateError(employeeApiErrorMessage(response.status, body, language));
        return;
      }
      setCreateOpen(false);
      setCreateEmail("");
      setCreateName("");
      reloadEmployees();
      announceCourseBuilderToast({ title: t("Medewerker toegevoegd", "Çalışan eklendi"), message: t("Nieuwe medewerkers krijgen de rol Lid. Open het profiel om een activatie-uitnodiging te sturen.", "Yeni çalışanlara üye rolü verilir. Etkinleştirme daveti göndermek için profili açın.") });
    } catch {
      setCreateError(t("De medewerker kon niet worden toegevoegd. Controleer je verbinding en probeer opnieuw.", "Çalışan eklenemedi. Bağlantınızı kontrol edip tekrar deneyin."));
    } finally {
      createPendingRef.current = false;
      setCreatePending(false);
    }
  }

  async function submitImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (importPendingRef.current) return;
    setImportErrors([]);
    if (!importFile) {
      setImportErrors([t("Kies een CSV-bestand om verder te gaan.", "Devam etmek için bir CSV dosyası seçin.")]);
      return;
    }
    if (importFile.size > maxImportBytes) {
      setImportErrors([t("Het CSV-bestand mag maximaal 1 MiB groot zijn.", "CSV dosyası en fazla 1 MiB olabilir.")]);
      return;
    }
    importPendingRef.current = true;
    setImportPending(true);
    try {
      const form = new FormData();
      form.append("file", importFile);
      const response = await tenantFetch(`${employeesEndpoint}/import`, {
        method: "POST",
        credentials: "same-origin",
        body: form,
      });
      const body = await readResponseBody(response);
      if (response.status === 401) {
        redirectForSession(router);
        return;
      }
      if (!response.ok) {
        setImportErrors(employeeImportApiErrorMessage(response.status, body, language));
        return;
      }
      const imported = isRecord(body) && typeof body.imported === "number" ? body.imported : null;
      if (imported === null) {
        setImportErrors([t("De import kon niet worden bevestigd. Herlaad de medewerkerslijst voordat je opnieuw probeert.", "İçe aktarma doğrulanamadı. Tekrar denemeden önce çalışan listesini yenileyin.")]);
        return;
      }
      setImportOpen(false);
      setImportFile(null);
      reloadEmployees();
      announceCourseBuilderToast({ title: t("Medewerkers geïmporteerd", "Çalışanlar içe aktarıldı"), message: t(`${imported} ${imported === 1 ? "medewerker" : "medewerkers"} geïmporteerd. Er zijn geen uitnodigingen verstuurd.`, `${imported} çalışan içe aktarıldı. Davet e-postası gönderilmedi.`) });
    } catch {
      setImportErrors([t("Het importresultaat kon niet worden bevestigd. Controleer de medewerkerslijst voordat je opnieuw probeert.", "İçe aktarma sonucu doğrulanamadı. Tekrar denemeden önce çalışan listesini kontrol edin.")]);
    } finally {
      importPendingRef.current = false;
      setImportPending(false);
    }
  }

  async function confirmDeactivate() {
    if (!deactivateTarget || deactivatePendingRef.current) return;
    deactivatePendingRef.current = true;
    setDeactivatePending(true);
    setDeactivateError(null);
    try {
      const response = await tenantFetch(`${employeesEndpoint}/${encodeURIComponent(deactivateTarget.id)}/deactivate`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const body = await readResponseBody(response);
      if (response.status === 401) {
        redirectForSession(router);
        return;
      }
      if (!response.ok) {
        setDeactivateError(employeeApiErrorMessage(response.status, body, language));
        return;
      }
      setDeactivateTarget(null);
      reloadEmployees();
      announceCourseBuilderToast({ title: t("Medewerker gedeactiveerd", "Çalışan devre dışı bırakıldı"), message: t(`${employeeDisplayName(deactivateTarget)} heeft geen toegang meer tot deze organisatie.`, `${employeeDisplayName(deactivateTarget)} artık bu kuruluşa erişemez.`) });
    } catch {
      setDeactivateError(t("De medewerker kon niet worden gedeactiveerd. Controleer je verbinding en probeer opnieuw.", "Çalışan devre dışı bırakılamadı. Bağlantınızı kontrol edip tekrar deneyin."));
    } finally {
      deactivatePendingRef.current = false;
      setDeactivatePending(false);
    }
  }

  return (
    <>
    <div className="admin-page employee-page">
      <header className="admin-page-header">
        <div>
          <p className="admin-eyebrow">{t("Beheer", "Yönetim")}</p>
          <h1>{t("Medewerkers", "Çalışanlar")}</h1>
          <p className="employee-page-intro">{t("Beheer de medewerkers en profielen in je organisatie.", "Kuruluşunuzdaki çalışanları ve profillerini yönetin.")}</p>
        </div>
        <div className="employee-page-actions">
          <button className="secondary-action" type="button" onClick={() => { setImportFile(null); setImportErrors([]); if (importFileInputRef.current) importFileInputRef.current.value = ""; setImportOpen(true); }}>{t("CSV importeren", "CSV içe aktar")}</button>
          <button className="primary-action ui-action-with-icon" type="button" onClick={() => { setCreateError(null); setCreateOpen(true); }}><UiIcon name="plus" />{t("Medewerker toevoegen", "Çalışan ekle")}</button>
        </div>
      </header>

      <InvitationDeliveryNotice />

      <section className="employee-list-panel" aria-labelledby="employee-list-heading">
        <div className="employee-list-panel__heading">
          <div>
            <h2 id="employee-list-heading">{t("Medewerkers van de organisatie", "Kuruluş çalışanları")}</h2>
            <p>{t("Er worden maximaal 100 medewerkers geladen. Zoeken en filteren gebeurt in deze lijst.", "En fazla 100 çalışan yüklenir. Arama ve filtreler bu listeye uygulanır.")}</p>
          </div>
          <span className="employee-count">{t(`${interfaceNumber(language).format(employees.length)} geladen`, `${interfaceNumber(language).format(employees.length)} çalışan yüklendi`)}</span>
        </div>

        <div className="employee-filters" aria-label={t("Medewerkers zoeken en filteren", "Çalışan arama ve filtreler")}>
          <div className="form-field employee-search-field">
            <label htmlFor="employee-search">{t("Zoek medewerkers", "Çalışan ara")}</label>
            <input id="employee-search" type="search" value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder={t("Naam, e-mail, functie of afdeling", "Ad, e-posta, unvan veya departman")} />
          </div>
          <div className="form-field">
            <label id="employee-status-filter-label" htmlFor="employee-status-filter">{t("Status", "Durum")}</label>
            <CourseBuilderSelect<"all" | "active" | "inactive"> id="employee-status-filter"
              labelId="employee-status-filter-label" name="statusFilter" value={statusFilter} options={[
                { value: "all", label: t("Alle statussen", "Tüm durumlar") },
                { value: "active", label: t("Actief", "Etkin") },
                { value: "inactive", label: t("Inactief", "Etkin değil") },
              ]} onValueChange={setStatusFilter} />
          </div>
          <div className="form-field">
            <label id="employee-role-filter-label" htmlFor="employee-role-filter">{t("Rol", "Rol")}</label>
            <CourseBuilderSelect<Employee["role"] | "all"> id="employee-role-filter" labelId="employee-role-filter-label" name="roleFilter"
              value={roleFilter}
              options={[
                { value: "all", label: t("Alle rollen", "Tüm roller") },
                ...(["OWNER", "ADMIN", "COACH", "MEMBER"] as const).map((value) => ({
                  value,
                  label: organizationRoleLabel(value, language),
                })),
              ]}
              onValueChange={setRoleFilter} />
          </div>
        </div>

        {loading ? <p className="employee-state" role="status">{t("Medewerkers laden…", "Çalışanlar yükleniyor…")}</p> : null}
        {loadError ? (
          <div className="employee-error-panel" role="alert">
            <p>{loadError}</p>
            <button className="secondary-action" type="button" onClick={reloadEmployees}>{t("Probeer opnieuw", "Tekrar dene")}</button>
          </div>
        ) : null}
        {!loading && !loadError && employees.length === 0 ? (
          <section className="admin-empty-state employee-empty-state" aria-labelledby="empty-employees-title">
            <div className="employee-empty-icon" aria-hidden="true">＋</div>
            <h2 id="empty-employees-title">{t("Er zijn nog geen medewerkers", "Henüz çalışan yok")}</h2>
            <p>{t("Voeg een medewerker toe of importeer een CSV-bestand.", "Başlamak için bir çalışan ekleyin veya CSV içe aktarın.")}</p>
            <button className="primary-action ui-action-with-icon" type="button" onClick={() => setCreateOpen(true)}><UiIcon name="plus" />{t("Voeg je eerste medewerker toe", "İlk çalışanınızı ekleyin")}</button>
          </section>
        ) : null}
        {!loading && !loadError && employees.length > 0 && filteredEmployees.length === 0 ? (
          <p className="employee-state" role="status">{t("Geen medewerkers gevonden met deze zoekopdracht en filters.", "Aramanıza ve filtrelerinize uygun çalışan yok.")}</p>
        ) : null}
        {!loading && !loadError && filteredEmployees.length > 0 ? (
          <ul className="employee-list" aria-label={t("Medewerkers", "Çalışanlar")}>
            {filteredEmployees.map((employee) => (
              <li key={employee.id}>
                <article className="employee-card">
                  <div className="employee-card__identity">
                    <span className="employee-avatar" aria-hidden="true">{employeeDisplayName(employee).slice(0, 1).toLocaleUpperCase()}</span>
                    <div className="employee-card__name">
                      <h3>{employeeDisplayName(employee)}</h3>
                      <p>{employee.email}</p>
                    </div>
                  </div>
                  <dl className="employee-card__meta">
                    <div><dt>{t("Rol", "Rol")}</dt><dd>{organizationRoleLabel(employee.role, language)}</dd></div>
                    <div><dt>{t("Status", "Durum")}</dt><dd><span className={`employee-status-badge ${employee.active ? "is-active" : "is-inactive"}`}>{employee.active ? t("Actief", "Etkin") : t("Inactief", "Etkin değil")}</span></dd></div>
                    <div><dt>{t("Functietitel", "Görev unvanı")}</dt><dd>{employee.jobTitle || "—"}</dd></div>
                    <div><dt>{t("Afdeling", "Departman")}</dt><dd>{employee.department || "—"}</dd></div>
                  </dl>
                  <div className="employee-card__actions">
                    {(actorRole !== "COACH" || employee.role === "MEMBER") && <Link className="secondary-action ui-icon-action" href={`/admin/employees/${encodeURIComponent(employee.id)}`}
                      aria-label={t("Profiel bekijken", "Profili aç")} title={t("Profiel bekijken", "Profili aç")}><UiIcon name="view" /></Link>}
                    {employee.active && (actorRole !== "COACH" || employee.role === "MEMBER") ? <button className="employee-inline-danger" type="button" onClick={() => { setDeactivateError(null); setDeactivateTarget(employee); }}>{t("Deactiveren", "Devre dışı bırak")}</button> : null}
                  </div>
                </article>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <CourseBuilderDialog

        open={createOpen}
        title={t("Medewerker toevoegen", "Çalışan ekle")}
        description={t("Voeg een medewerker toe met een naam en e-mailadres. Nieuwe medewerkers krijgen de rol Lid.", "Adı ve e-posta adresiyle çalışan ekleyin. Yeni çalışanlara üye rolü verilir.")}
        dirty={Boolean(createEmail || createName)}
        pending={createPending}
        onClose={() => { setCreateOpen(false); setCreateEmail(""); setCreateName(""); setCreateError(null); }}
      >
        {(requestClose) => (
          <form className="employee-form" onSubmit={submitCreate}>
            {createError ? <p className="error-message" role="alert">{createError}</p> : null}
            <div className="form-field">
              <label htmlFor="new-employee-name">{t("Naam medewerker", "Çalışan adı")}</label>
              <input id="new-employee-name" name="name" value={createName} onChange={(event) => setCreateName(event.currentTarget.value)} minLength={2} maxLength={120} required autoComplete="name" />
            </div>
            <div className="form-field">
              <label htmlFor="new-employee-email">{t("E-mailadres", "E-posta")}</label>
              <input id="new-employee-email" name="email" type="email" value={createEmail} onChange={(event) => setCreateEmail(event.currentTarget.value)} maxLength={254} required autoComplete="email" />
              <p className="form-hint">{t("Maak een account aan met een naam en e-mailadres. Vanuit het profiel kun je de activatie-uitnodiging versturen.", "Ad ve e-posta adresiyle hesap oluşturun. Etkinleştirme davetini çalışan profilinden gönderebilirsiniz.")}</p>
            </div>
            <div className="form-actions">
              <button className="secondary-action" type="button" disabled={createPending} onClick={requestClose}>{t("Annuleren", "İptal")}</button>
              <button className="primary-action ui-action-with-icon" type="submit" disabled={createPending}><UiIcon name="plus" />{createPending ? t("Toevoegen…", "Ekleniyor…") : t("Medewerker toevoegen", "Çalışan ekle")}</button>
            </div>
          </form>
        )}
      </CourseBuilderDialog>

      <CourseBuilderDialog

        open={importOpen}
        title={t("Medewerkers importeren", "Çalışanları içe aktar")}
        description={t("Upload één CSV-bestand. De volledige lijst wordt gecontroleerd voordat medewerkers worden toegevoegd.", "Bir CSV dosyası yükleyin. Çalışanlar eklenmeden önce listenin tamamı doğrulanır.")}
        dirty={importFile !== null}
        pending={importPending}
        onClose={() => {
          setImportOpen(false);
          setImportFile(null);
          setImportErrors([]);
          if (importFileInputRef.current) importFileInputRef.current.value = "";
        }}
      >
        {(requestClose) => (
          <form className="employee-form" onSubmit={submitImport}>
            {importErrors.length > 0 ? <div className="employee-import-errors" role="alert" aria-label={t("Importmeldingen", "İçe aktarma bildirimleri")}><p>{t("Controleer de importstatus en de onderstaande meldingen voordat je opnieuw probeert.", "Tekrar denemeden önce içe aktarma durumunu ve aşağıdaki bildirimleri kontrol edin.")}</p><ul>{importErrors.map((message, index) => <li key={`${index}-${message}`}>{message}</li>)}</ul></div> : null}
            <div className="form-field">
              <label htmlFor="employee-csv-file">{t("CSV-bestand", "CSV dosyası")}</label>
              <input ref={importFileInputRef} id="employee-csv-file" name="file" type="file" accept=".csv,text/csv" required disabled={importPending} onChange={(event) => { setImportFile(event.currentTarget.files?.[0] ?? null); setImportErrors([]); }} />
              <p className="form-hint">{t(`Verplicht: email, name. Optioneel: jobTitle, department, phone, employeeNumber. Maximaal 1 MiB en ${interfaceNumber(language).format(maxImportRows)} medewerkers.`, `Zorunlu: email, name. İsteğe bağlı: jobTitle, department, phone, employeeNumber. En fazla 1 MiB ve ${interfaceNumber(language).format(maxImportRows)} çalışan.`)}</p>
            </div>
            <div className="form-actions">
              <button className="secondary-action" type="button" disabled={importPending} onClick={requestClose}>{t("Annuleren", "İptal")}</button>
              <button className="primary-action" type="submit" disabled={importPending || !importFile}>{importPending ? t("Importeren…", "İçe aktarılıyor…") : t("Medewerkers importeren", "Çalışanları içe aktar")}</button>
            </div>
          </form>
        )}
      </CourseBuilderDialog>

      <CourseBuilderDialog

        open={deactivateTarget !== null}
        title={t("Medewerker deactiveren?", "Çalışan devre dışı bırakılsın mı?")}
        description={deactivateTarget ? t(`${employeeDisplayName(deactivateTarget)} verliest de toegang tot deze organisatie. Het account en andere lidmaatschappen blijven bestaan.`, `${employeeDisplayName(deactivateTarget)} bu kuruluşa erişimini kaybeder. Hesabı ve diğer üyelikleri korunur.`) : undefined}
        size="confirmation"
        pending={deactivatePending}
        onClose={() => { setDeactivateTarget(null); setDeactivateError(null); }}
      >
        <div className="employee-confirmation">
          {deactivateError ? <p className="error-message" role="alert">{deactivateError}</p> : null}
          <div className="form-actions">
            <button className="secondary-action" type="button" disabled={deactivatePending} onClick={() => setDeactivateTarget(null)}>{t("Annuleren", "İptal")}</button>
            <button className="destructive-action" type="button" disabled={deactivatePending} onClick={() => void confirmDeactivate()}>{deactivatePending ? t("Deactiveren…", "Devre dışı bırakılıyor…") : t("Medewerker deactiveren", "Çalışanı devre dışı bırak")}</button>
          </div>
        </div>
      </CourseBuilderDialog>
    </div>
    <CourseBuilderToastRegion />
    </>
  );
}

type EmployeeAccessAction = "deactivate" | "reactivate" | "delete";

export function EmployeeProfilePage({ employeeId, actorRole }: { employeeId: string; actorRole: EmployeeProfile["role"] }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [profile, setProfile] = useState<EmployeeProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<EmployeeProfileDraft | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof EmployeeProfileDraft, string>>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savePending, setSavePending] = useState(false);
  const savePendingRef = useRef(false);
  const [confirmingAccess, setConfirmingAccess] = useState<"deactivate" | "delete" | null>(null);
  const [accessPending, setAccessPending] = useState<EmployeeAccessAction | null>(null);
  const accessPendingRef = useRef(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [invitationPending, setInvitationPending] = useState(false);
  const invitationPendingRef = useRef(false);
  const [invitationError, setInvitationError] = useState<string | null>(null);

  function reloadProfile() {
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    setReloadVersion((version) => version + 1);
  }

  useEffect(() => {
    let current = true;
    void tenantFetch(`${employeesEndpoint}/${encodeURIComponent(employeeId)}/profile`, { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        const body = await readResponseBody(response);
        if (!current) return;
        if (response.status === 401) {
          redirectForSession(router);
          return;
        }
        if (response.status === 404) {
          setNotFound(true);
          return;
        }
        const loaded = profileFrom(body);
        if (!response.ok || loaded === null) {
          setLoadError(response.status === 403
            ? t("Je hebt geen toegang tot dit medewerkersprofiel.", "Bu çalışan profiline erişiminiz yok.")
            : t("Dit medewerkersprofiel is tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Çalışan profili geçici olarak kullanılamıyor. Biraz sonra tekrar deneyin."));
          return;
        }
        setProfile(loaded);
      })
      .catch(() => { if (current) setLoadError(t("Dit medewerkersprofiel is tijdelijk niet beschikbaar. Controleer je verbinding en probeer opnieuw.", "Çalışan profili geçici olarak kullanılamıyor. Bağlantınızı kontrol edip tekrar deneyin.")); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [employeeId, reloadVersion, router]);

  const cleanDraft = profile ? profileDraftFrom(profile) : null;
  const dirty = Boolean(draft && cleanDraft && JSON.stringify(draft) !== JSON.stringify(cleanDraft));

  async function sendInvitation() {
    if (!profile || invitationPendingRef.current) return;
    invitationPendingRef.current = true;
    setInvitationPending(true);
    setInvitationError(null);
    try {
      const response = await tenantFetch(`${employeesEndpoint}/${encodeURIComponent(profile.id)}/invitation`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const body = await readResponseBody(response);
      if (response.status === 401) {
        redirectForSession(router);
        return;
      }
      if (!response.ok || !isRecord(body) || body.success !== true) {
        setInvitationError(employeeApiErrorMessage(response.status, body, language));
        return;
      }
      announceCourseBuilderToast({
        title: t("Uitnodigingsmail geaccepteerd", "Davet e-postası kabul edildi"),
        message: t("De e-mailprovider heeft de aanvraag geaccepteerd. De bezorging kan even duren.", "E-posta sağlayıcısı isteği kabul etti. Teslimat biraz zaman alabilir."),
      });
    } catch {
      setInvitationError(t("De uitnodigingsaanvraag kon niet worden bevestigd. Herlaad het profiel voordat je opnieuw probeert.", "Davet isteği doğrulanamadı. Tekrar denemeden önce profili yenileyin."));
    } finally {
      invitationPendingRef.current = false;
      setInvitationPending(false);
    }
  }

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || !draft || savePendingRef.current) return;
    const validation = validateEmployeeProfileDraft(draft, profile.employeeName !== null, language);
    setFieldErrors(validation);
    setSaveError(null);
    if (Object.keys(validation).length > 0) return;
    savePendingRef.current = true;
    setSavePending(true);
    try {
      const response = await tenantFetch(`${employeesEndpoint}/${encodeURIComponent(profile.id)}/profile`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profilePatchFrom(draft)),
      });
      const body = await readResponseBody(response);
      if (response.status === 401) {
        redirectForSession(router);
        return;
      }
      if (!response.ok) {
        setSaveError(employeeApiErrorMessage(response.status, body, language));
        return;
      }
      const updated = profileFrom(body);
      if (!updated) {
        setSaveError(t("Het profiel is opgeslagen. Herlaad deze pagina om de bijgewerkte gegevens te zien.", "Profil kaydedildi. Güncel bilgileri görmek için sayfayı yenileyin."));
        return;
      }
      setProfile(updated);
      setDraft(profileDraftFrom(updated));
      setEditing(false);
      announceCourseBuilderToast({ title: t("Profiel opgeslagen", "Profil kaydedildi"), message: t("De wijzigingen in het medewerkersprofiel zijn opgeslagen.", "Çalışan profilindeki değişiklikler kaydedildi.") });
    } catch {
      setSaveError(t("Het medewerkersprofiel kon niet worden opgeslagen. Controleer je verbinding en probeer opnieuw.", "Çalışan profili kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin."));
    } finally {
      savePendingRef.current = false;
      setSavePending(false);
    }
  }

  async function changeAccess(action: EmployeeAccessAction) {
    if (!profile || accessPendingRef.current) return;
    accessPendingRef.current = true;
    setAccessPending(action);
    setAccessError(null);
    try {
      const employeePath = `${employeesEndpoint}/${encodeURIComponent(profile.id)}`;
      const response = await tenantFetch(action === "delete" ? employeePath : `${employeePath}/${action}`, {
        method: action === "delete" ? "DELETE" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: action === "delete" ? undefined : "{}",
      });
      const body = await readResponseBody(response);
      if (response.status === 401) {
        redirectForSession(router);
        return;
      }
      if (!response.ok) {
        setAccessError(employeeApiErrorMessage(response.status, body, language));
        return;
      }
      if (action === "delete") {
        router.replace("/admin/employees");
        router.refresh();
        return;
      }
      if (!isRecord(body) || !isRecord(body.employee) || typeof body.employee.active !== "boolean") {
        setAccessError(t("De status van de medewerker kon niet worden bevestigd. Herlaad het profiel.", "Çalışanın durumu doğrulanamadı. Profili yenileyin."));
        return;
      }
      const active = body.employee.active;
      setProfile((current) => current?.id === profile.id ? { ...current, active } : current);
      setConfirmingAccess(null);
      announceCourseBuilderToast({
        title: active ? t("Medewerker opnieuw geactiveerd", "Çalışan yeniden etkinleştirildi") : t("Medewerker gedeactiveerd", "Çalışan devre dışı bırakıldı"),
        message: active ? t("De toegang tot deze organisatie is hersteld.", "Bu kuruluşa erişim yeniden verildi.") : t("De toegang tot deze organisatie is ingetrokken.", "Bu kuruluşa erişim kaldırıldı."),
      });
    } catch {
      setAccessError(t("De wijziging kon niet worden bevestigd. Controleer je verbinding en herlaad het profiel.", "Değişiklik doğrulanamadı. Bağlantınızı kontrol edip profili yenileyin."));
    } finally {
      accessPendingRef.current = false;
      setAccessPending(null);
    }
  }

  if (loading) return <div className="admin-page employee-profile-page"><p className="employee-state" role="status">{t("Medewerkersprofiel laden…", "Çalışan profili yükleniyor…")}</p></div>;
  if (notFound) return (
    <div className="admin-page employee-profile-page">
      <Link className="back-link" href="/admin/employees">{t("← Terug naar medewerkers", "← Çalışanlara dön")}</Link>
      <section className="employee-error-panel" role="status"><h1>{t("Medewerker niet beschikbaar", "Çalışan kullanılamıyor")}</h1><p>{t("Deze medewerker is niet beschikbaar in je organisatie.", "Bu çalışan kuruluşunuzda mevcut değil.")}</p></section>
    </div>
  );
  if (loadError || !profile) return (
    <div className="admin-page employee-profile-page">
      <Link className="back-link" href="/admin/employees">{t("← Terug naar medewerkers", "← Çalışanlara dön")}</Link>
      <section className="employee-error-panel" role="alert"><h1>{t("Profiel niet beschikbaar", "Profil kullanılamıyor")}</h1><p>{loadError ?? t("Dit medewerkersprofiel is niet beschikbaar.", "Çalışan profili kullanılamıyor.")}</p><button className="secondary-action" type="button" onClick={reloadProfile}>{t("Probeer opnieuw", "Tekrar dene")}</button></section>
    </div>
  );

  const displayName = profile.employeeName?.trim() || profile.email;
  const confirmingDelete = confirmingAccess === "delete";
  const openAccessConfirmation = (action: "deactivate" | "delete") => {
    setAccessError(null);
    setConfirmingAccess(action);
  };
  const closeAccessConfirmation = () => {
    setConfirmingAccess(null);
    setAccessError(null);
  };
  const confirmLabel = confirmingDelete ? t("Medewerker definitief verwijderen", "Çalışanı kalıcı olarak sil") : t("Medewerker deactiveren", "Çalışanı devre dışı bırak");
  const pendingLabel = confirmingDelete ? t("Verwijderen…", "Siliniyor…") : t("Deactiveren…", "Devre dışı bırakılıyor…");
  return (
    <div className="admin-page employee-profile-page">
      <Link className="back-link" href="/admin/employees">{t("← Terug naar medewerkers", "← Çalışanlara dön")}</Link>
      <header className="employee-profile-header">
        <div className="employee-profile-title">
          <p className="admin-eyebrow">{t("Medewerkersprofiel", "Çalışan profili")}</p>
          <h1 className={displayName === profile.email ? "employee-profile-heading--email" : undefined}>{displayName}</h1>
          {displayName !== profile.email && <p className="employee-profile-email">{profile.email}</p>}
        </div>
        <div className="employee-profile-actions">
          {profile.active && profile.role === "MEMBER" ? <button className="secondary-action" type="button" onClick={() => void sendInvitation()} disabled={invitationPending}>{invitationPending ? t("Uitnodiging versturen…", "Davet gönderiliyor…") : t("Activatie-uitnodiging versturen", "Etkinleştirme daveti gönder")}</button> : null}
          {(actorRole !== "COACH" || profile.role === "MEMBER") && <button className="secondary-action ui-action-with-icon" type="button" onClick={() => { setDraft(profileDraftFrom(profile)); setFieldErrors({}); setSaveError(null); setEditing(true); }}><UiIcon name="pencil" />{t("Profiel bewerken", "Profili düzenle")}</button>}
        </div>
      </header>

      <InvitationDeliveryNotice />
      {invitationError ? <p className="error-message" role="alert">{invitationError}</p> : null}

      <section className="employee-profile-panel" aria-labelledby="employee-profile-details-heading">
        <div className="employee-panel-heading"><div><p className="admin-eyebrow">{t("Organisatiegegevens", "Kuruluş bilgileri")}</p><h2 id="employee-profile-details-heading">{t("Profielgegevens", "Profil bilgileri")}</h2></div><span className={`employee-status-badge ${profile.active ? "is-active" : "is-inactive"}`}>{profile.active ? t("Actief", "Etkin") : t("Inactief", "Etkin değil")}</span></div>
        <dl className="employee-profile-grid">
          <div><dt>{t("Naam medewerker", "Çalışan adı")}</dt><dd>{profile.employeeName || "—"}</dd></div>
          <div><dt>{t("Functietitel", "Görev unvanı")}</dt><dd>{profile.jobTitle || "—"}</dd></div>
          <div><dt>{t("Afdeling", "Departman")}</dt><dd>{profile.department || "—"}</dd></div>
          <div><dt>{t("Telefoon", "Telefon")}</dt><dd>{profile.phone || "—"}</dd></div>
          <div><dt>{t("Personeelsnummer", "Çalışan numarası")}</dt><dd>{profile.employeeNumber || "—"}</dd></div>
          <div><dt>{t("E-mailadres", "E-posta")}</dt><dd>{profile.email}</dd></div>
          <div><dt>{t("Rol", "Rol")}</dt><dd>{organizationRoleLabel(profile.role, language)}</dd></div>
          <div><dt>{t("Accountstatus", "Hesap durumu")}</dt><dd>{profile.active ? t("Actief", "Etkin") : t("Inactief", "Etkin değil")}</dd></div>
        </dl>
      </section>

      {profile.active && canChangeEmployeeRole(actorRole, profile.role) && (
        <section className="employee-profile-panel" aria-label={t("Rol wijzigen", "Rolü değiştir")}>
          <EmployeeRoleControl employee={profile} canAssignAdmin={actorRole === "OWNER"}
            onSave={(role) => setProfile((current) => current && { ...current, role })} />
        </section>
      )}

      {(actorRole !== "COACH" || profile.role === "MEMBER") && <section className="employee-profile-panel employee-profile-notes" aria-labelledby="employee-access-heading">
        <div>
          <p className="admin-eyebrow">{t("Toegang", "Erişim")}</p>
          <h2 id="employee-access-heading">{t("Toegang tot de organisatie", "Kuruluşa erişim")}</h2>
          <p>{profile.active ? t("Deze medewerker heeft toegang tot de organisatie.", "Bu çalışan şu anda kuruluşa erişebilir.") : t("Deze medewerker is inactief en heeft geen toegang tot de organisatie.", "Bu çalışan etkin değil ve kuruluşa erişemez.")}</p>
          {confirmingAccess === null && accessError ? <p className="error-message" role="alert">{accessError}</p> : null}
        </div>
        {profile.active ? (
          <button className="destructive-action" type="button" disabled={accessPending !== null} onClick={() => openAccessConfirmation("deactivate")}>{t("Medewerker deactiveren", "Çalışanı devre dışı bırak")}</button>
        ) : (
          <div className="employee-profile-actions">
            <button className="secondary-action" type="button" disabled={accessPending !== null} onClick={() => void changeAccess("reactivate")}>
              {accessPending === "reactivate" ? t("Heractiveren…", "Yeniden etkinleştiriliyor…") : t("Medewerker heractiveren", "Çalışanı yeniden etkinleştir")}
            </button>
            <button className="destructive-action" type="button" disabled={accessPending !== null} onClick={() => openAccessConfirmation("delete")}>{t("Medewerker verwijderen", "Çalışanı sil")}</button>
          </div>
        )}
      </section>}

      <CourseBuilderDialog

        open={editing && draft !== null}
        title={t("Medewerkersprofiel bewerken", "Çalışan profilini düzenle")}
        description={t("Deze gegevens gelden voor je organisatie. E-mailadres, rol en status zijn alleen-lezen.", "Bu bilgiler kuruluşunuz için geçerlidir. E-posta, rol ve durum salt okunurdur.")}
        dirty={dirty}
        pending={savePending}
        onClose={() => setEditing(false)}
      >
        {(requestClose) => draft ? (
          <form className="employee-form" onSubmit={submitProfile} noValidate>
            {saveError ? <p className="error-message" role="alert">{saveError}</p> : null}
            <div className="form-field">
              <label htmlFor="profile-employee-name">{t("Naam medewerker", "Çalışan adı")}</label>
              <input id="profile-employee-name" value={draft.employeeName} maxLength={120} aria-invalid={fieldErrors.employeeName ? "true" : undefined} aria-describedby={fieldErrors.employeeName ? "profile-employee-name-error" : undefined} onChange={(event) => setDraft({ ...draft, employeeName: event.currentTarget.value })} required={profile.employeeName !== null} />
              {fieldErrors.employeeName ? <p className="field-error" id="profile-employee-name-error" role="alert">{fieldErrors.employeeName}</p> : null}
            </div>
            {(["jobTitle", "department", "phone", "employeeNumber"] as const).map((field) => {
              const label = field === "jobTitle" ? t("Functietitel", "Görev unvanı") : field === "employeeNumber" ? t("Personeelsnummer", "Çalışan numarası") : field === "phone" ? t("Telefoon", "Telefon") : t("Afdeling", "Departman");
              const errorId = `profile-${field}-error`;
              return (
                <div className="form-field" key={field}>
                  <label htmlFor={`profile-${field}`}>{label}</label>
                  <input id={`profile-${field}`} value={draft[field]} maxLength={120} aria-invalid={fieldErrors[field] ? "true" : undefined} aria-describedby={fieldErrors[field] ? errorId : undefined} onChange={(event) => setDraft({ ...draft, [field]: event.currentTarget.value })} />
                  {fieldErrors[field] ? <p className="field-error" id={errorId} role="alert">{fieldErrors[field]}</p> : null}
                </div>
              );
            })}
            <div className="employee-readonly-fields" aria-label={t("Accountgegevens (alleen-lezen)", "Hesap bilgileri (salt okunur)")}>
              <span>{t("E-mailadres", "E-posta")} <strong>{profile.email}</strong></span><span>{t("Rol", "Rol")} <strong>{organizationRoleLabel(profile.role, language)}</strong></span><span>{t("Status", "Durum")} <strong>{profile.active ? t("Actief", "Etkin") : t("Inactief", "Etkin değil")}</strong></span>
            </div>
            <div className="form-actions">
              <button className="secondary-action" type="button" disabled={savePending} onClick={requestClose}>{t("Annuleren", "İptal")}</button>
              <button className="primary-action" type="submit" disabled={savePending}>{savePending ? t("Opslaan…", "Kaydediliyor…") : t("Profiel opslaan", "Profili kaydet")}</button>
            </div>
          </form>
        ) : null}
      </CourseBuilderDialog>

      <CourseBuilderDialog

        open={confirmingAccess !== null}
        title={confirmingDelete ? t("Medewerker definitief verwijderen?", "Çalışan kalıcı olarak silinsin mi?") : t("Medewerker deactiveren?", "Çalışan devre dışı bırakılsın mı?")}
        description={confirmingDelete
          ? t(`Hiermee verwijder je het profiel, de toewijzingen, de voortgang en de prestaties van ${displayName} definitief uit deze organisatie. Het account en lidmaatschappen in andere organisaties blijven bestaan.`, `Bu işlem ${displayName} adlı çalışanın profilini, atamalarını, ilerlemesini ve başarılarını bu kuruluştan kalıcı olarak siler. Hesabı ve diğer kuruluşlardaki üyelikleri korunur.`)
          : t(`${displayName} verliest toegang tot deze organisatie. Je kunt de toegang herstellen door de medewerker opnieuw te activeren.`, `${displayName} bu kuruluşa erişimini kaybeder. Çalışanı yeniden etkinleştirerek erişimini geri verebilirsiniz.`)}
        size="confirmation"
        pending={accessPending !== null}
        onClose={closeAccessConfirmation}
      >
        <div className="employee-confirmation">
          {accessError ? <p className="error-message" role="alert">{accessError}</p> : null}
          <div className="form-actions">
            <button className="secondary-action" type="button" disabled={accessPending !== null} onClick={closeAccessConfirmation}>{t("Annuleren", "İptal")}</button>
            <button className="destructive-action" type="button" disabled={accessPending !== null} onClick={() => { if (confirmingAccess) void changeAccess(confirmingAccess); }}>
              {accessPending ? pendingLabel : confirmLabel}
            </button>
          </div>
        </div>
      </CourseBuilderDialog>
      <CourseBuilderToastRegion />
    </div>
  );
}
