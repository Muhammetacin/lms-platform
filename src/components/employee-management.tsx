"use client";

import { PageHeader } from "@/components/page-header";
import { KAvatar, KCrumbs, KDataList, KPageHeader, KProgressBar, KStateCard, KStatusText } from "@/components/kademe-ui";
import { KMoreMenu } from "@/components/kademe-more-menu";
import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceText, organizationRoleLabel, interfaceNumber, interfaceLocale, type InterfaceLanguage } from "@/lib/interface-language";
import { INACTIVE_MEMBER_RETENTION_MONTHS, isDeletionSoon, scheduledDeletionDate } from "@/lib/retention-core";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { UiIcon } from "@/components/ui-icon";
import { FilterPicker } from "@/components/filter-picker";
import { CourseBuilderDialog } from "@/components/course-builder-dialog";
import { CourseBuilderToastRegion } from "@/components/course-builder-toast-region";
import { announceCourseBuilderToast } from "@/components/course-builder-toast-region";
import { MEMBER_LIST_LIMIT, type Employee } from "@/lib/employee-management-core";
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
import { FilePicker } from "@/components/file-picker";

const employeesEndpoint = "/api/organizations/employees";
const maxImportBytes = 1024 * 1024;
const maxImportRows = 500;
/** LMS-190 (#269): rows shown at once; search and filters always use the whole school. */
const listPageSize = 50;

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
      && (item.department === undefined || typeof item.department === "string" || item.department === null)
      && (item.employeeNumber === undefined || typeof item.employeeNumber === "string" || item.employeeNumber === null)
      && (item.scheduledDeletionAt === undefined || typeof item.scheduledDeletionAt === "string" || item.scheduledDeletionAt === null))) return null;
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

function deletionDateLabel(value: string | null | undefined, language: InterfaceLanguage): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(interfaceLocale(language), { day: "numeric", month: "long", year: "numeric" }).format(date);
}

function dateLabel(value: string, language: InterfaceLanguage) {
  return new Intl.DateTimeFormat(interfaceLocale(language), { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Brussels" }).format(new Date(value));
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
      <p><strong>{t("Activatie-uitnodigingen verstuur je vanuit het profiel van het lid.", "Etkinleştirme davetleri üye profillerinden gönderilir.")}</strong> {t("Een hele klas tegelijk uitnodigen doe je op de pagina van de klas.", "Tüm sınıfı birden sınıfın sayfasından davet edebilirsin.")} {t("De e-mailprovider bevestigt de aanvraag. De bezorging volgt apart.", "E-posta sağlayıcısı isteği onaylar. Teslimat ayrıca gerçekleşir.")}</p>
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
  const [statusFilter, setStatusFilter] = useState<Array<"active" | "inactive">>([]);
  const [roleFilter, setRoleFilter] = useState<Employee["role"][]>([]);
  const [visibleCount, setVisibleCount] = useState(listPageSize);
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
            ? t("Je hebt geen toegang tot de leden van deze school.", "Bu okulun üyelerini görüntüleme izniniz yok.")
            : t("De gegevens van de leden zijn tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Üye verileri şu anda kullanılamıyor. Biraz sonra tekrar deneyin."));
          return;
        }
        setEmployees(loaded);
      })
      .catch(() => {
        if (current) setLoadError(t("De gegevens van de leden zijn tijdelijk niet beschikbaar. Controleer je verbinding en probeer opnieuw.", "Üye verileri kullanılamıyor. Bağlantınızı kontrol edip tekrar deneyin."));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => { current = false; };
  }, [reloadVersion, router, t]);

  // Leden beheren doet de schoolbeheerder of directeur; een leraar ziet alleen zichzelf en de leden van zijn klassen.
  const canManage = actorRole !== "COACH";
  const listIntro = canManage
    ? t("Iedereen in je school: leerlingen en personeel.", "Okulunuzdaki herkes: öğrenciler ve personel.")
    : t("Jij en iedereen in je klassen.", "Siz ve sınıflarınızdaki herkes.");
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const learnerCount = employees.filter((employee) => employee.role === "MEMBER").length;
  const filteredEmployees = employees.filter((employee) => {
    const searchMatches = normalizedSearch === "" || [
      employee.name,
      employee.email,
      employee.jobTitle,
      employee.department,
      employee.employeeNumber,
    ].some((value) => value?.toLocaleLowerCase().includes(normalizedSearch));
    const statusMatches = statusFilter.length === 0 || statusFilter.includes(employee.active ? "active" : "inactive");
    const roleMatches = roleFilter.length === 0 || roleFilter.includes(employee.role);
    return searchMatches && statusMatches && roleMatches;
  });

  const shownEmployees = filteredEmployees.slice(0, visibleCount);

  // LMS-160 (#170): members deactivated 12 months ago are deleted automatically; the school sees them 30 days ahead.
  const now = new Date();
  const deletionSoon = employees
    .filter((employee) => !employee.active && isDeletionSoon(employee.scheduledDeletionAt ? new Date(employee.scheduledDeletionAt) : null, now))
    .sort((left, right) => String(left.scheduledDeletionAt).localeCompare(String(right.scheduledDeletionAt)));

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
      // In a long list the new learner is on a later page: show them right away.
      if (employees.length >= listPageSize) setSearch(createEmail.trim());
      setCreateEmail("");
      setCreateName("");
      reloadEmployees();
      announceCourseBuilderToast({ title: t("Lid toegevoegd", "Üye eklendi"), message: t("Nieuwe leden beginnen met de rol Leerling. Open het profiel om een activatie-uitnodiging te sturen.", "Yeni üyeler Öğrenci rolüyle başlar. Etkinleştirme daveti göndermek için profili açın.") });
    } catch {
      setCreateError(t("Het lid kon niet worden toegevoegd. Controleer je verbinding en probeer opnieuw.", "Üye eklenemedi. Bağlantınızı kontrol edip tekrar deneyin."));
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
        setImportErrors([t("De import kon niet worden bevestigd. Herlaad de ledenlijst voordat je opnieuw probeert.", "İçe aktarma doğrulanamadı. Tekrar denemeden önce üye listesini yenileyin.")]);
        return;
      }
      setImportOpen(false);
      setImportFile(null);
      reloadEmployees();
      announceCourseBuilderToast({ title: t("Leden geïmporteerd", "Üyeler içe aktarıldı"), message: t(`${imported} ${imported === 1 ? "lid" : "leden"} geïmporteerd. Er zijn geen uitnodigingen verstuurd.`, `${imported} üye içe aktarıldı. Davet e-postası gönderilmedi.`) });
    } catch {
      setImportErrors([t("Het importresultaat kon niet worden bevestigd. Controleer de ledenlijst voordat je opnieuw probeert.", "İçe aktarma sonucu doğrulanamadı. Tekrar denemeden önce üye listesini kontrol edin.")]);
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
      announceCourseBuilderToast({ title: t("Lid gedeactiveerd", "Üye devre dışı bırakıldı"), message: t(`${employeeDisplayName(deactivateTarget)} heeft geen toegang meer tot deze school.`, `${employeeDisplayName(deactivateTarget)} artık bu okula erişemez.`) });
    } catch {
      setDeactivateError(t("Het lid kon niet worden gedeactiveerd. Controleer je verbinding en probeer opnieuw.", "Üye devre dışı bırakılamadı. Bağlantınızı kontrol edip tekrar deneyin."));
    } finally {
      deactivatePendingRef.current = false;
      setDeactivatePending(false);
    }
  }

  return (
    <>
    <div className="admin-page employee-page k-admin-page">
      <KPageHeader title={t("Leden", "Üyeler")} eyebrow={t("Mijn school", "Okulum")} titleId="employee-list-heading"
        description={loading || loadError ? listIntro
          : t(`${interfaceNumber(language).format(employees.length)} ${employees.length === 1 ? "lid" : "leden"}: ${interfaceNumber(language).format(learnerCount)} ${learnerCount === 1 ? "leerling" : "leerlingen"} en ${interfaceNumber(language).format(employees.length - learnerCount)} personeel.`, `${interfaceNumber(language).format(employees.length)} üye: ${interfaceNumber(language).format(learnerCount)} öğrenci ve ${interfaceNumber(language).format(employees.length - learnerCount)} personel.`)}
        actions={canManage ? <>
          <button className="secondary-action ui-action-with-icon" type="button" onClick={() => { setImportFile(null); setImportErrors([]); if (importFileInputRef.current) importFileInputRef.current.value = ""; setImportOpen(true); }}><UiIcon name="upload" />{t("CSV importeren", "CSV içe aktar")}</button>
          <button className="primary-action ui-action-with-icon" type="button" onClick={() => { setCreateError(null); setCreateOpen(true); }}><UiIcon name="plus" />{t("Lid toevoegen", "Üye ekle")}</button>
        </> : undefined} />

      <InvitationDeliveryNotice />

      <section className="employee-list-section" aria-labelledby="employee-list-heading">
        <div className="employee-filters" aria-label={t("Leden zoeken en filteren", "Üye arama ve filtreler")}>
          <div className="form-field employee-search-field">
            <label htmlFor="employee-search">{t("Zoek leden", "Üye ara")}</label>
            <input id="employee-search" type="search" value={search} onChange={(event) => { setSearch(event.currentTarget.value); setVisibleCount(listPageSize); }} placeholder={t("Naam, e-mail, lidnummer, functie of groep", "Ad, e-posta, üye numarası, görev veya grup")} />
          </div>
          <FilterPicker label={t("Status", "Durum")} allLabel={t("Alle statussen", "Tüm durumlar")}
            selected={statusFilter} onChange={(next) => { setStatusFilter(next); setVisibleCount(listPageSize); }} options={[
              { value: "active", label: t("Actief", "Etkin") },
              { value: "inactive", label: t("Inactief", "Etkin değil") },
            ]} />
          <FilterPicker label={t("Rol", "Rol")} allLabel={t("Alle rollen", "Tüm roller")}
            selected={roleFilter} onChange={(next) => { setRoleFilter(next); setVisibleCount(listPageSize); }}
            options={(["OWNER", "ADMIN", "COACH", "MEMBER"] as const).map((value) => ({
              value, label: organizationRoleLabel(value, language),
            }))} />
        </div>

        {canManage && !loading && !loadError && deletionSoon.length > 0 ? (
          <section className="employee-retention-notice" aria-labelledby="employee-retention-heading">
            <h3 id="employee-retention-heading">{t("Binnenkort automatisch verwijderd", "Yakında otomatik olarak silinecek")}</h3>
            <p>{t(`Wie ${INACTIVE_MEMBER_RETENTION_MONTHS} maanden inactief is, wordt met alle gegevens verwijderd. Heractiveer een lid dat moet blijven, of laat het lid eerst de eigen gegevens downloaden.`, `${INACTIVE_MEMBER_RETENTION_MONTHS} ay etkin olmayan kişi tüm verileriyle silinir. Kalması gereken üyeyi yeniden etkinleştirin veya önce kendi verilerini indirmesini sağlayın.`)}</p>
            <ul>
              {deletionSoon.map((employee) => (
                <li key={employee.id}>
                  <Link href={`/admin/employees/${encodeURIComponent(employee.id)}`}>{employeeDisplayName(employee)}</Link>
                  {" "}<span>{t(`op ${deletionDateLabel(employee.scheduledDeletionAt, language)}`, `${deletionDateLabel(employee.scheduledDeletionAt, language)} tarihinde`)}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {loading ? <p className="employee-state" role="status">{t("Leden laden…", "Üyeler yükleniyor…")}</p> : null}
        {loadError ? (
          <div className="employee-error-panel k-inline-error" role="alert">
            <p>{loadError}</p>
            <button className="secondary-action" type="button" onClick={reloadEmployees}>{t("Probeer opnieuw", "Tekrar dene")}</button>
          </div>
        ) : null}
        {!loading && !loadError && employees.length === 0 ? (
          <KStateCard illustration="empty" title={t("Er zijn nog geen leden", "Henüz üye yok")}
            text={t("Voeg een lid toe of importeer een CSV-bestand. Daarna stuur je vanuit het profiel de activatie-uitnodiging.", "Bir üye ekleyin veya CSV içe aktarın. Ardından etkinleştirme davetini profilden gönderin.")}
            action={<button className="primary-action ui-action-with-icon" type="button" onClick={() => setCreateOpen(true)}><UiIcon name="plus" />{t("Voeg je eerste lid toe", "İlk üyenizi ekleyin")}</button>} />
        ) : null}
        {!loading && !loadError && employees.length > 0 && filteredEmployees.length === 0 ? (
          <p className="employee-state" role="status">{t("Geen leden gevonden met deze zoekopdracht en filters.", "Aramanıza ve filtrelerinize uygun üye yok.")}</p>
        ) : null}
        {!loading && !loadError && filteredEmployees.length > 0 ? (
          <KDataList caption={t("Leden", "Üyeler")}
            columns={[
              { key: "name", label: t("Naam", "Ad"), hideLabelOnPhone: true },
              { key: "role", label: t("Rol", "Rol") },
              { key: "classes", label: t("Klassen", "Sınıflar") },
              { key: "status", label: t("Status", "Durum") },
              { key: "actions", label: t("Acties", "İşlemler"), hideLabelOnPhone: true },
            ]}
            rows={shownEmployees.map((employee) => {
              const name = employeeDisplayName(employee);
              // Een leraar krijgt de profielvelden alleen van zichzelf en zijn leerlingen; van een collega alleen de naam.
              const canOpen = canManage || employee.jobTitle !== undefined;
              const profileHref = `/admin/employees/${encodeURIComponent(employee.id)}`;
              const classNames = Array.isArray(employee.classNames) ? employee.classNames : [];
              return {
                key: employee.id,
                cells: {
                  name: <span className="k-person-cell">
                    <KAvatar name={name} />
                    <span className="k-person-cell-text">
                      {canOpen ? <Link className="k-person-cell-name" href={profileHref}>{name}</Link> : <span className="k-person-cell-name">{name}</span>}
                      <span className="k-person-cell-meta">{employee.email}</span>
                    </span>
                  </span>,
                  role: <span className="k-person-cell-text">
                    <span>{organizationRoleLabel(employee.role, language)}</span>
                    {employee.employeeNumber ? <span className="k-person-cell-meta">{t(`Lidnummer ${employee.employeeNumber}`, `Üye no. ${employee.employeeNumber}`)}</span> : null}
                  </span>,
                  classes: classNames.length > 0 ? <span className="employee-classes">{classNames.join(", ")}</span> : <span className="k-muted">—</span>,
                  status: <span className="employee-status-cell">
                    <KStatusText status={employee.active ? "done" : "info"} icon={employee.active ? undefined : "pause"}>{employee.active ? t("Actief", "Etkin") : t("Inactief", "Etkin değil")}</KStatusText>
                    {!employee.active && employee.scheduledDeletionAt ? <dl className="employee-deletion"><dt>{t("Verwijderd op", "Silinme tarihi")}</dt><dd>{deletionDateLabel(employee.scheduledDeletionAt, language)}</dd></dl> : null}
                  </span>,
                  actions: canOpen ? <span className="k-row-actions">
                    <Link className="secondary-action" href={profileHref} aria-label={t(`Profiel bekijken: ${name}`, `Profili aç: ${name}`)}>{t("Bekijken", "Görüntüle")}</Link>
                    {canManage && employee.active ? (
                      <KMoreMenu label={t(`Meer acties voor ${name}`, `${name} için daha fazla işlem`)}
                        danger={<button type="button" onClick={() => { setDeactivateError(null); setDeactivateTarget(employee); }}><UiIcon name="pause" />{t("Deactiveren…", "Devre dışı bırak…")}</button>}>
                        <Link href={profileHref}><UiIcon name="pencil" />{t("Gegevens bewerken", "Bilgileri düzenle")}</Link>
                      </KMoreMenu>
                    ) : null}
                  </span> : null,
                },
              };
            })} />
        ) : null}
        {!loading && !loadError && filteredEmployees.length > listPageSize ? (
          <div className="k-list-more">
            <p className="k-list-note" role="status">{t(`${shownEmployees.length} van ${interfaceNumber(language).format(filteredEmployees.length)} getoond. Zoeken gebeurt in de hele lijst.`, `${interfaceNumber(language).format(filteredEmployees.length)} kişiden ${shownEmployees.length} gösteriliyor. Arama tüm listede yapılır.`)}</p>
            {shownEmployees.length < filteredEmployees.length ? <button className="secondary-action" type="button" onClick={() => setVisibleCount((count) => count + listPageSize)}>{t("Meer tonen", "Daha fazla göster")}</button> : null}
          </div>
        ) : null}
        {employees.length >= MEMBER_LIST_LIMIT ? <p className="k-list-note">{t(`Er worden maximaal ${MEMBER_LIST_LIMIT} mensen geladen.`, `En fazla ${MEMBER_LIST_LIMIT} kişi yüklenir.`)}</p> : null}
      </section>

      <CourseBuilderDialog

        open={createOpen}
        title={t("Lid toevoegen", "Üye ekle")}
        description={t("Voeg een lid toe met een naam en e-mailadres. Het lidnummer komt vanzelf. Een nieuw lid begint met de rol Leerling; heeft het lid het account geactiveerd, dan kies je op het profiel een andere rol.", "Adı ve e-posta adresiyle üye ekleyin. Üye numarası otomatik verilir. Yeni üyeler Öğrenci rolüyle başlar; hesabını etkinleştiren üyenin rolünü profilinden değiştirebilirsiniz.")}
        dirty={Boolean(createEmail || createName)}
        pending={createPending}
        onClose={() => { setCreateOpen(false); setCreateEmail(""); setCreateName(""); setCreateError(null); }}
      >
        {(requestClose) => (
          <form className="employee-form" onSubmit={submitCreate}>
            {createError ? <p className="error-message" role="alert">{createError}</p> : null}
            <div className="form-field">
              <label htmlFor="new-employee-name">{t("Naam", "Ad")}</label>
              <input id="new-employee-name" name="name" value={createName} onChange={(event) => setCreateName(event.currentTarget.value)} minLength={2} maxLength={120} required autoComplete="name" />
            </div>
            <div className="form-field">
              <label htmlFor="new-employee-email">{t("E-mailadres", "E-posta")}</label>
              <input id="new-employee-email" name="email" type="email" value={createEmail} onChange={(event) => setCreateEmail(event.currentTarget.value)} maxLength={254} required autoComplete="email" />
              <p className="form-hint">{t("Maak een account aan met een naam en e-mailadres. Vanuit het profiel kun je de activatie-uitnodiging versturen.", "Ad ve e-posta adresiyle hesap oluşturun. Etkinleştirme davetini üyenin profilinden gönderebilirsiniz.")}</p>
            </div>
            <div className="form-actions">
              <button className="secondary-action" type="button" disabled={createPending} onClick={requestClose}>{t("Annuleren", "İptal")}</button>
              <button className="primary-action ui-action-with-icon" type="submit" disabled={createPending}><UiIcon name="plus" />{createPending ? t("Toevoegen…", "Ekleniyor…") : t("Lid toevoegen", "Üye ekle")}</button>
            </div>
          </form>
        )}
      </CourseBuilderDialog>

      <CourseBuilderDialog

        open={importOpen}
        title={t("Leden importeren", "Üyeleri içe aktar")}
        description={t("Upload één CSV-bestand. De volledige lijst wordt gecontroleerd voordat leden worden toegevoegd.", "Bir CSV dosyası yükleyin. Üyeler eklenmeden önce listenin tamamı doğrulanır.")}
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
              <FilePicker ref={importFileInputRef} id="employee-csv-file" name="file" accept=".csv,text/csv" required disabled={importPending} onChange={(event) => { setImportFile(event.currentTarget.files?.[0] ?? null); setImportErrors([]); }} />
              <p className="form-hint">{t("Kolommen in het bestand: ", "Dosyadaki sütunlar: ")}<code>email</code>, <code>name</code> {t("(verplicht)", "(zorunlu)")}; <code>jobTitle</code>, <code>department</code>, <code>phone</code>, <code>employeeNumber</code>, <code>class</code> {t(`(optioneel). Bij class zet je de naam van een klas die al bestaat; het lid zit dan meteen in die klas. Maximaal 1 MiB en ${interfaceNumber(language).format(maxImportRows)} leden.`, `(isteğe bağlı). class sütununa var olan bir sınıfın adını yaz; üye hemen o sınıfa eklenir. En fazla 1 MiB ve ${interfaceNumber(language).format(maxImportRows)} üye.`)}</p>
            </div>
            <div className="form-actions">
              <button className="secondary-action" type="button" disabled={importPending} onClick={requestClose}>{t("Annuleren", "İptal")}</button>
              <button className="primary-action" type="submit" disabled={importPending || !importFile}>{importPending ? t("Importeren…", "İçe aktarılıyor…") : t("Leden importeren", "Üyeleri içe aktar")}</button>
            </div>
          </form>
        )}
      </CourseBuilderDialog>

      <CourseBuilderDialog

        open={deactivateTarget !== null}
        title={t("Lid deactiveren?", "Üye devre dışı bırakılsın mı?")}
        description={deactivateTarget ? t(`${employeeDisplayName(deactivateTarget)} verliest de toegang tot deze school. Blijft het lid ${INACTIVE_MEMBER_RETENTION_MONTHS} maanden inactief, dan worden de gegevens in deze school automatisch verwijderd.`, `${employeeDisplayName(deactivateTarget)} bu okula erişimini kaybeder. Üye ${INACTIVE_MEMBER_RETENTION_MONTHS} ay etkin olmazsa bu okuldaki verileri otomatik olarak silinir.`) : undefined}
        size="confirmation"
        pending={deactivatePending}
        onClose={() => { setDeactivateTarget(null); setDeactivateError(null); }}
      >
        <div className="employee-confirmation">
          {deactivateError ? <p className="error-message" role="alert">{deactivateError}</p> : null}
          <div className="form-actions">
            <button className="secondary-action" type="button" disabled={deactivatePending} onClick={() => setDeactivateTarget(null)}>{t("Annuleren", "İptal")}</button>
            <button className="destructive-action" type="button" disabled={deactivatePending} onClick={() => void confirmDeactivate()}>{deactivatePending ? t("Deactiveren…", "Devre dışı bırakılıyor…") : t("Lid deactiveren", "Üyeyi devre dışı bırak")}</button>
          </div>
        </div>
      </CourseBuilderDialog>
    </div>
    <CourseBuilderToastRegion />
    </>
  );
}

type EmployeeAccessAction = "deactivate" | "reactivate" | "delete";

/** v1.4.21: samenvatting van de server (klassen, lid sinds, level, cursusvoortgang). */
export type EmployeeProfileSummary = {
  classes: Array<{ id: string; name: string }>;
  memberSince: string;
  learner: { xp: number; level: number } | null;
  courses: Array<{ id: string; title: string; completed: number; total: number }>;
};

export function EmployeeProfilePage({ employeeId, actorRole, own = false, platformAdmin = false, twoFactorOn = false, summary = null }: {
  employeeId: string; actorRole: EmployeeProfile["role"]; own?: boolean; platformAdmin?: boolean; twoFactorOn?: boolean; summary?: EmployeeProfileSummary | null;
}) {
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
  const [resetPending, setResetPending] = useState(false);
  const [confirmingTwoFactor, setConfirmingTwoFactor] = useState(false);
  const [twoFactorPending, setTwoFactorPending] = useState(false);
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);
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
            ? t("Je hebt geen toegang tot dit profiel.", "Bu profile erişiminiz yok.")
            : t("Dit profiel is tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Bu profil geçici olarak kullanılamıyor. Biraz sonra tekrar deneyin."));
          return;
        }
        setProfile(loaded);
      })
      .catch(() => { if (current) setLoadError(t("Dit profiel is tijdelijk niet beschikbaar. Controleer je verbinding en probeer opnieuw.", "Bu profil geçici olarak kullanılamıyor. Bağlantınızı kontrol edip tekrar deneyin.")); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [employeeId, reloadVersion, router]);

  // Een leraar wijzigt alleen zijn eigen profiel, zonder het lidnummer; de server controleert dat ook.
  const canManage = actorRole !== "COACH";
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

  /** LMS-152 (#162): the schoolbeheerder or directeur mails a one-time reset link to this member. */
  async function sendPasswordReset() {
    if (!profile || resetPending) return;
    setResetPending(true);
    setInvitationError(null);
    try {
      const response = await tenantFetch(`${employeesEndpoint}/${encodeURIComponent(profile.id)}/password-reset`, {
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
      if (response.status === 409) {
        setInvitationError(t("Deze persoon heeft nog geen wachtwoord of is inactief. Stuur eerst een activatie-uitnodiging.", "Bu kişinin henüz parolası yok veya etkin değil. Önce bir etkinleştirme daveti gönder."));
        return;
      }
      if (!response.ok || !isRecord(body) || body.success !== true) {
        setInvitationError(employeeApiErrorMessage(response.status, body, language));
        return;
      }
      announceCourseBuilderToast({
        title: t("Herstellink verstuurd", "Sıfırlama bağlantısı gönderildi"),
        message: t("De link is 1 uur geldig en werkt één keer.", "Bağlantı 1 saat geçerlidir ve bir kez çalışır."),
      });
    } catch {
      setInvitationError(t("De herstellink kon niet worden verstuurd. Probeer het later opnieuw.", "Sıfırlama bağlantısı gönderilemedi. Daha sonra tekrar dene."));
    } finally {
      setResetPending(false);
    }
  }

  /** v2.0.38: telefoon en reservecodes kwijt; alleen de platformbeheerder. */
  async function resetTwoFactor() {
    if (!profile || twoFactorPending) return;
    setTwoFactorPending(true);
    setTwoFactorError(null);
    try {
      const response = await tenantFetch(`${employeesEndpoint}/${encodeURIComponent(profile.id)}/two-factor-reset`, {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}",
      });
      if (response.status === 401) {
        redirectForSession(router);
        return;
      }
      if (!response.ok) {
        setTwoFactorError(employeeApiErrorMessage(response.status, await readResponseBody(response), language));
        return;
      }
      setConfirmingTwoFactor(false);
      router.refresh();
      announceCourseBuilderToast({
        title: t("Tweestapslogin teruggezet", "İki adımlı giriş sıfırlandı"),
        message: t("Bij de volgende aanmelding stelt deze persoon ze opnieuw in.", "Bu kişi bir sonraki girişte yeniden ayarlayacak."),
      });
    } catch {
      setTwoFactorError(t("Terugzetten lukte niet. Controleer je verbinding en probeer opnieuw.", "Sıfırlanamadı. Bağlantını kontrol edip tekrar dene."));
    } finally {
      setTwoFactorPending(false);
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
        body: JSON.stringify(canManage ? profilePatchFrom(draft) : { ...profilePatchFrom(draft), employeeNumber: undefined }),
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
      announceCourseBuilderToast({ title: t("Profiel opgeslagen", "Profil kaydedildi"), message: t("De wijzigingen in het profiel zijn opgeslagen.", "Profildeki değişiklikler kaydedildi.") });
    } catch {
      setSaveError(t("Het profiel kon niet worden opgeslagen. Controleer je verbinding en probeer opnieuw.", "Profil kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin."));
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
        setAccessError(t("De status van het lid kon niet worden bevestigd. Herlaad het profiel.", "Üyenin durumu doğrulanamadı. Profili yenileyin."));
        return;
      }
      const active = body.employee.active;
      setProfile((current) => current?.id === profile.id
        ? { ...current, active, scheduledDeletionAt: active ? null : scheduledDeletionDate(new Date())?.toISOString() ?? null }
        : current);
      setConfirmingAccess(null);
      announceCourseBuilderToast({
        title: active ? t("Lid opnieuw geactiveerd", "Üye yeniden etkinleştirildi") : t("Lid gedeactiveerd", "Üye devre dışı bırakıldı"),
        message: active ? t("De toegang tot deze school is hersteld.", "Bu okula erişim yeniden verildi.") : t("De toegang tot deze school is ingetrokken.", "Bu okula erişim kaldırıldı."),
      });
    } catch {
      setAccessError(t("De wijziging kon niet worden bevestigd. Controleer je verbinding en herlaad het profiel.", "Değişiklik doğrulanamadı. Bağlantınızı kontrol edip profili yenileyin."));
    } finally {
      accessPendingRef.current = false;
      setAccessPending(null);
    }
  }

  if (loading) return <div className="admin-page employee-profile-page k-admin-page"><p className="employee-state" role="status">{t("Profiel laden…", "Profil yükleniyor…")}</p></div>;
  if (notFound) return (
    <div className="admin-page employee-profile-page k-admin-page">
      <KCrumbs label={t("Kruimelpad", "Gezinti yolu")} items={[{ href: "/admin/employees", label: t("Leden", "Üyeler") }]} />
      <KStateCard illustration="not-found" headingLevel={1} role="status" className="employee-error-panel" title={t("Lid niet beschikbaar", "Üye kullanılamıyor")} text={t("Dit lid is niet beschikbaar in je school.", "Bu üye okulunuzda mevcut değil.")} />
    </div>
  );
  if (loadError || !profile) return (
    <div className="admin-page employee-profile-page k-admin-page">
      <KCrumbs label={t("Kruimelpad", "Gezinti yolu")} items={[{ href: "/admin/employees", label: t("Leden", "Üyeler") }]} />
      <KStateCard illustration="error" headingLevel={1} role="alert" className="employee-error-panel" title={t("Profiel niet beschikbaar", "Profil kullanılamıyor")} text={loadError ?? t("Dit profiel is niet beschikbaar.", "Bu profil kullanılamıyor.")}
        action={<button className="secondary-action" type="button" onClick={reloadProfile}>{t("Probeer opnieuw", "Tekrar dene")}</button>} />
    </div>
  );

  const displayName = profile.employeeName?.trim() || profile.email;
  const canDeactivate = canManage && profile.active;
  const canSendReset = profile.active && (actorRole === "OWNER" ? profile.role !== "OWNER" : actorRole === "ADMIN" && (profile.role === "MEMBER" || profile.role === "COACH"));
  // Eigen gegevens mag iedereen downloaden, die van een ander alleen de directeur.
  const exportHref = own ? "/api/learn/export" : actorRole === "OWNER" ? `/api/organizations/employees/${profile.id}/export` : null;
  const hasMoreActions = canDeactivate || canSendReset || twoFactorOn || exportHref !== null;
  const confirmingDelete = confirmingAccess === "delete";
  const openAccessConfirmation = (action: "deactivate" | "delete") => {
    setAccessError(null);
    setConfirmingAccess(action);
  };
  const closeAccessConfirmation = () => {
    setConfirmingAccess(null);
    setAccessError(null);
  };
  const confirmLabel = confirmingDelete ? t("Lid definitief verwijderen", "Üyeyi kalıcı olarak sil") : t("Lid deactiveren", "Üyeyi devre dışı bırak");
  const pendingLabel = confirmingDelete ? t("Verwijderen…", "Siliniyor…") : t("Deactiveren…", "Devre dışı bırakılıyor…");
  return (
    <div className="admin-page employee-profile-page k-admin-page">
      <KCrumbs label={t("Kruimelpad", "Gezinti yolu")} items={[{ href: "/admin/employees", label: t("Leden", "Üyeler") }, { label: displayName }]} />
      <header className="k-card person-hero">
        <KAvatar name={displayName} size={72} />
        <div className="person-hero-text">
          <p className="k-eyebrow">{organizationRoleLabel(profile.role, language)}</p>
          <h1 className={displayName === profile.email ? "employee-profile-heading--email" : undefined}>{displayName}</h1>
          {displayName !== profile.email && <p className="employee-profile-email">{profile.email}</p>}
          {summary ? (
            <ul className="person-hero-facts" aria-label={t("Kort overzicht", "Kısa özet")}>
              <li><UiIcon name="teams" />{summary.classes.length > 0 ? summary.classes.map(({ name }) => name).join(", ") : t("Nog geen klas", "Henüz sınıf yok")}</li>
              {summary.learner ? <li><UiIcon name="star" />{t(`Level ${summary.learner.level}`, `Seviye ${summary.learner.level}`)} · {interfaceNumber(language).format(summary.learner.xp)} XP</li> : null}
              <li><UiIcon name="calendar" />{t(`Lid sinds ${dateLabel(summary.memberSince, language)}`, `${dateLabel(summary.memberSince, language)} tarihinden beri üye`)}</li>
            </ul>
          ) : null}
        </div>
        <div className="person-hero-actions">
          {profile.active && profile.role === "MEMBER" ? <button className="secondary-action ui-action-with-icon" type="button" onClick={() => void sendInvitation()} disabled={invitationPending}><UiIcon name="mail" />{invitationPending ? t("Uitnodiging versturen…", "Davet gönderiliyor…") : t("Activatie-uitnodiging versturen", "Etkinleştirme daveti gönder")}</button> : null}
          {(canManage || own) && <button className="secondary-action ui-action-with-icon" type="button" onClick={() => { setDraft(profileDraftFrom(profile)); setFieldErrors({}); setSaveError(null); setEditing(true); }}><UiIcon name="pencil" />{t("Profiel bewerken", "Profili düzenle")}</button>}
          {hasMoreActions ? (
            <KMoreMenu label={t(`Meer acties voor ${displayName}`, `${displayName} için daha fazla işlem`)}
              danger={canDeactivate ? <button type="button" disabled={accessPending !== null} onClick={() => openAccessConfirmation("deactivate")}><UiIcon name="pause" />{t("Deactiveren…", "Devre dışı bırak…")}</button> : undefined}>
              {canSendReset
                ? <button type="button" onClick={() => void sendPasswordReset()} disabled={resetPending}><UiIcon name="link" />{resetPending ? t("Versturen…", "Gönderiliyor…") : t("Herstellink sturen", "Sıfırlama bağlantısı gönder")}</button> : null}
              {twoFactorOn ? <button type="button" onClick={() => { setTwoFactorError(null); setConfirmingTwoFactor(true); }}><UiIcon name="lock" />{t("Tweestapslogin terugzetten…", "İki adımlı girişi sıfırla…")}</button> : null}
              {exportHref ? <a href={exportHref} download><UiIcon name="download" />{t("Gegevens downloaden", "Verileri indir")}</a> : null}
            </KMoreMenu>
          ) : null}
        </div>
      </header>

      <InvitationDeliveryNotice />
      {invitationError ? <p className="error-message" role="alert">{invitationError}</p> : null}

      {!profile.active && canManage ? (
        <section className="k-notice employee-access-notice" aria-labelledby="employee-access-heading">
          <UiIcon name="pause" />
          <div>
            <h2 id="employee-access-heading">{t("Toegang tot de school", "Okula erişim")}</h2>
            <p>{t("Dit lid is inactief en heeft geen toegang tot de school.", "Bu üye etkin değil ve okula erişemez.")}</p>
            {profile.scheduledDeletionAt ? <p className="employee-retention-date">{t(`Wordt automatisch verwijderd op ${deletionDateLabel(profile.scheduledDeletionAt, language)}, tenzij je het lid heractiveert.`, `Yeniden etkinleştirmezseniz ${deletionDateLabel(profile.scheduledDeletionAt, language)} tarihinde otomatik olarak silinir.`)}</p> : null}
            {confirmingAccess === null && accessError ? <p className="error-message" role="alert">{accessError}</p> : null}
          </div>
          <div className="employee-access-actions">
            <button className="secondary-action" type="button" disabled={accessPending !== null} onClick={() => void changeAccess("reactivate")}>
              {accessPending === "reactivate" ? t("Heractiveren…", "Yeniden etkinleştiriliyor…") : t("Lid heractiveren", "Üyeyi yeniden etkinleştir")}
            </button>
            <button className="destructive-action" type="button" disabled={accessPending !== null} onClick={() => openAccessConfirmation("delete")}>{t("Lid verwijderen", "Üyeyi sil")}</button>
          </div>
        </section>
      ) : null}
      {profile.active && confirmingAccess === null && accessError ? <p className="error-message" role="alert">{accessError}</p> : null}

      <div className="person-columns">
        <section className="k-card person-card" aria-labelledby="employee-profile-details-heading">
          <div className="person-card-heading">
            <h2 id="employee-profile-details-heading">{t("Gegevens", "Bilgiler")}</h2>
            <KStatusText status={profile.active ? "done" : "info"} icon={profile.active ? undefined : "pause"}>{profile.active ? t("Actief", "Etkin") : t("Inactief", "Etkin değil")}</KStatusText>
          </div>
          <dl className="employee-profile-grid">
            <div><dt>{t("Rol", "Rol")}</dt><dd>{organizationRoleLabel(profile.role, language)}</dd></div>
            {summary ? <div><dt>{t("Klassen", "Sınıflar")}</dt><dd>{summary.classes.length > 0 ? summary.classes.map(({ name }) => name).join(", ") : "—"}</dd></div> : null}
            <div><dt>{t("Lidnummer", "Üye numarası")}</dt><dd>{profile.employeeNumber || "—"}</dd></div>
            {summary ? <div><dt>{t("Lid sinds", "Üyelik tarihi")}</dt><dd>{dateLabel(summary.memberSince, language)}</dd></div> : null}
            <div><dt>{t("E-mailadres", "E-posta")}</dt><dd>{profile.email}</dd></div>
            <div><dt>{t("Telefoon", "Telefon")}</dt><dd>{profile.phone || "—"}</dd></div>
            <div><dt>{t("Functie", "Görev")}</dt><dd>{profile.jobTitle || "—"}</dd></div>
            <div><dt>{t("Groep", "Grup")}</dt><dd>{profile.department || "—"}</dd></div>
          </dl>
        </section>

        <div className="person-side">
          {summary?.learner ? (
            <section className="k-card person-card" aria-labelledby="employee-courses-heading">
              <h2 id="employee-courses-heading">{t("Cursussen", "Kurslar")}</h2>
              {summary.courses.length === 0 ? <p className="k-muted">{t("Nog geen cursussen toegewezen of gestart.", "Henüz atanmış veya başlanmış kurs yok.")}</p> : (
                <ul className="person-courses">
                  {summary.courses.map((course) => (
                    <li key={course.id}>
                      <span className="person-course-title">{course.title}</span>
                      <KProgressBar language={language} done={course.completed} total={course.total} label={t(`Voortgang in ${course.title}`, `${course.title} ilerlemesi`)} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}
          {profile.active && canChangeEmployeeRole(actorRole, profile.role, platformAdmin) && (
            <section className="k-card person-card" aria-label={t("Rol wijzigen", "Rolü değiştir")}>
              <EmployeeRoleControl employee={profile} canAssignAdmin={actorRole === "OWNER"} platformAdmin={platformAdmin}
                onSave={(role) => setProfile((current) => current && { ...current, role })} />
            </section>
          )}
        </div>
      </div>

      <CourseBuilderDialog

        open={editing && draft !== null}
        title={t("Profiel bewerken", "Profili düzenle")}
        description={t("Deze gegevens gelden voor je school. E-mailadres, rol en status zijn alleen-lezen.", "Bu bilgiler okulunuz için geçerlidir. E-posta, rol ve durum salt okunurdur.")}
        dirty={dirty}
        pending={savePending}
        onClose={() => setEditing(false)}
      >
        {(requestClose) => draft ? (
          <form className="employee-form" onSubmit={submitProfile} noValidate>
            {saveError ? <p className="error-message" role="alert">{saveError}</p> : null}
            <div className="form-field">
              <label htmlFor="profile-employee-name">{t("Naam", "Ad")}</label>
              <input id="profile-employee-name" value={draft.employeeName} maxLength={120} aria-invalid={fieldErrors.employeeName ? "true" : undefined} aria-describedby={fieldErrors.employeeName ? "profile-employee-name-error" : undefined} onChange={(event) => setDraft({ ...draft, employeeName: event.currentTarget.value })} required={profile.employeeName !== null} />
              {fieldErrors.employeeName ? <p className="field-error" id="profile-employee-name-error" role="alert">{fieldErrors.employeeName}</p> : null}
            </div>
            {(["jobTitle", "department", "phone", ...(canManage ? ["employeeNumber"] as const : [])] as const).map((field) => {
              const label = field === "jobTitle" ? t("Functie", "Görev") : field === "employeeNumber" ? t("Lidnummer", "Üye numarası") : field === "phone" ? t("Telefoon", "Telefon") : t("Groep", "Grup");
              const errorId = `profile-${field}-error`;
              return (
                <div className="form-field" key={field}>
                  <label htmlFor={`profile-${field}`}>{label}</label>
                  <input id={`profile-${field}`} value={draft[field]} maxLength={120} aria-invalid={fieldErrors[field] ? "true" : undefined} aria-describedby={fieldErrors[field] ? errorId : undefined} onChange={(event) => setDraft({ ...draft, [field]: event.currentTarget.value })} />
                  {field === "employeeNumber" ? <p className="form-hint">{t("Laat dit leeg voor een nieuw automatisch nummer.", "Yeni bir otomatik numara için boş bırakın.")}</p> : null}
                  {fieldErrors[field] ? <p className="field-error" id={errorId} role="alert">{fieldErrors[field]}</p> : null}
                </div>
              );
            })}
            <div className="employee-readonly-fields" aria-label={t("Accountgegevens (alleen-lezen)", "Hesap bilgileri (salt okunur)")}>
              <span>{t("E-mailadres", "E-posta")} <strong>{profile.email}</strong></span><span>{t("Rol", "Rol")} <strong>{organizationRoleLabel(profile.role, language)}</strong></span><span>{t("Status", "Durum")} <StatusBadge tone={profile.active ? "positive" : "neutral"}>{profile.active ? t("Actief", "Etkin") : t("Inactief", "Etkin değil")}</StatusBadge></span>
            </div>
            <div className="form-actions">
              <button className="secondary-action" type="button" disabled={savePending} onClick={requestClose}>{t("Annuleren", "İptal")}</button>
              <button className="primary-action" type="submit" disabled={savePending}>{savePending ? t("Opslaan…", "Kaydediliyor…") : t("Profiel opslaan", "Profili kaydet")}</button>
            </div>
          </form>
        ) : null}
      </CourseBuilderDialog>

      <CourseBuilderDialog
        open={confirmingTwoFactor}
        title={t("Tweestapslogin terugzetten?", "İki adımlı giriş sıfırlansın mı?")}
        description={t(`Doe dit alleen als ${displayName} de telefoon en de reservecodes kwijt is. Controleer eerst of de vraag echt van deze persoon komt, bijvoorbeeld door te bellen. Alle toestellen worden afgemeld.`,
          `Bunu yalnızca ${displayName} telefonunu ve yedek kodlarını kaybettiyse yap. Önce isteğin gerçekten bu kişiden geldiğini kontrol et, örneğin arayarak. Tüm cihazlarda oturum kapanır.`)}
        size="confirmation"
        pending={twoFactorPending}
        onClose={() => setConfirmingTwoFactor(false)}
      >
        <div className="employee-confirmation">
          {twoFactorError ? <p className="error-message" role="alert">{twoFactorError}</p> : null}
          <div className="form-actions">
            <button className="secondary-action" type="button" disabled={twoFactorPending} onClick={() => setConfirmingTwoFactor(false)}>{t("Annuleren", "İptal")}</button>
            <button className="destructive-action" type="button" disabled={twoFactorPending} onClick={() => void resetTwoFactor()}>{twoFactorPending ? t("Terugzetten…", "Sıfırlanıyor…") : t("Terugzetten", "Sıfırla")}</button>
          </div>
        </div>
      </CourseBuilderDialog>

      <CourseBuilderDialog

        open={confirmingAccess !== null}
        title={confirmingDelete ? t("Lid definitief verwijderen?", "Üye kalıcı olarak silinsin mi?") : t("Lid deactiveren?", "Üye devre dışı bırakılsın mı?")}
        description={confirmingDelete
          ? t(`Hiermee verwijder je het profiel, de toewijzingen, de voortgang en de prestaties van ${displayName} definitief uit deze school. Het account en lidmaatschappen in andere scholen blijven bestaan.`, `Bu işlem ${displayName} adlı üyenin profilini, atamalarını, ilerlemesini ve başarılarını bu okuldan kalıcı olarak siler. Hesabı ve diğer okullardaki üyelikleri korunur.`)
          : t(`${displayName} verliest toegang tot deze school. Je kunt de toegang herstellen door het lid opnieuw te activeren. Na ${INACTIVE_MEMBER_RETENTION_MONTHS} maanden inactief worden de gegevens automatisch verwijderd.`, `${displayName} bu okula erişimini kaybeder. Üyeyi yeniden etkinleştirerek erişimini geri verebilirsiniz. ${INACTIVE_MEMBER_RETENTION_MONTHS} ay etkin olmazsa veriler otomatik olarak silinir.`)}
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
