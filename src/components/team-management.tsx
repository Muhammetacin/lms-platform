"use client";

import { PageHeader } from "@/components/page-header";
import { UiIcon } from "./ui-icon.ts";
import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceNumber, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { CourseBuilderDialog } from "@/components/course-builder-dialog";
import { announceCourseBuilderToast, CourseBuilderToastRegion } from "@/components/course-builder-toast-region";
import {
  filterAddableEmployees,
  filterTeams,
  teamApiErrorMessage,
  validateTeamDraft,
  type TeamDraftErrors,
  type TeamEmployeeOption,
  type TeamListItem,
  type TeamMemberItem,
} from "@/lib/team-management-ui-core";

const teamsEndpoint = "/api/organizations/teams";
const employeesEndpoint = "/api/organizations/employees";

class ApiFailure extends Error {
  constructor(readonly status: number, readonly body: unknown) {
    super("Team API request failed.");
  }
}

async function responseBody(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function teamFromBody(body: unknown): TeamListItem | null {
  if (!isRecord(body) || !isRecord(body.team)) return null;
  const team = body.team;
  if (typeof team.id !== "string" || typeof team.name !== "string") return null;
  return {
    id: team.id,
    name: team.name,
    description: typeof team.description === "string" ? team.description : null,
  };
}

function teamsFromBody(body: unknown): TeamListItem[] | null {
  if (!isRecord(body) || !Array.isArray(body.teams)) return null;
  return body.teams.flatMap((team): TeamListItem[] => {
    if (!isRecord(team) || typeof team.id !== "string" || typeof team.name !== "string") return [];
    return [{
      id: team.id,
      name: team.name,
      description: typeof team.description === "string" ? team.description : null,
    }];
  }).slice(0, 100);
}

function membersFromBody(body: unknown): TeamMemberItem[] | null {
  if (!isRecord(body) || !Array.isArray(body.members)) return null;
  return body.members.flatMap((member): TeamMemberItem[] => {
    if (!isRecord(member) || typeof member.id !== "string" || typeof member.email !== "string") return [];
    return [{
      id: member.id,
      email: member.email,
      employeeName: typeof member.employeeName === "string" ? member.employeeName : null,
      ...(typeof member.jobTitle === "string" || member.jobTitle === null ? { jobTitle: member.jobTitle } : {}),
      ...(typeof member.department === "string" || member.department === null ? { department: member.department } : {}),
    }];
  }).slice(0, 100);
}

function employeesFromBody(body: unknown): TeamEmployeeOption[] | null {
  if (!isRecord(body) || !Array.isArray(body.employees)) return null;
  return body.employees.flatMap((employee): TeamEmployeeOption[] => {
    if (!isRecord(employee) || typeof employee.id !== "string" || typeof employee.email !== "string") return [];
    return [{
      id: employee.id,
      email: employee.email,
      name: typeof employee.name === "string" ? employee.name : null,
      active: employee.active === true,
    }];
  }).slice(0, 100);
}

function failureMessage(error: unknown, language: InterfaceLanguage): string {
  if (error instanceof ApiFailure) return teamApiErrorMessage(error.status, error.body, language);
  return teamApiErrorMessage(0, null, language);
}

function readName(name: string | null, email: string): string {
  return name?.trim() || email;
}

function TeamIcon({ className }: { className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="10" cy="7" r="4" />
      <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function TeamOverview() {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const [teams, setTeams] = useState<TeamListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [search, setSearch] = useState("");
  const [dialogMode, setDialogMode] = useState<"create" | "edit" | null>(null);
  const [editingTeam, setEditingTeam] = useState<TeamListItem | null>(null);
  const [teamName, setTeamName] = useState("");
  const [teamDescription, setTeamDescription] = useState("");
  const [teamErrors, setTeamErrors] = useState<TeamDraftErrors>({});
  const [teamError, setTeamError] = useState<string | null>(null);
  const [teamPending, setTeamPending] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TeamListItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletePending, setDeletePending] = useState(false);

  function retryTeams() {
    setLoading(true);
    setLoadError(null);
    setReloadVersion((value) => value + 1);
  }

  useEffect(() => {
    let cancelled = false;
    void tenantFetch(teamsEndpoint, { cache: "no-store" })
      .then(async (response) => {
        const body = await responseBody(response);
        if (!response.ok) throw new ApiFailure(response.status, body);
        const list = teamsFromBody(body);
        if (!list) throw new ApiFailure(503, null);
        if (!cancelled) setTeams(list);
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(failureMessage(error, language));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [reloadVersion, language]);

  const filteredTeams = useMemo(() => filterTeams(teams, search), [teams, search]);
  const teamDirty = dialogMode === "create"
    ? Boolean(teamName || teamDescription)
    : dialogMode === "edit" && editingTeam !== null
      ? teamName !== editingTeam.name || teamDescription !== (editingTeam.description ?? "")
      : false;

  function openCreate() {
    setEditingTeam(null);
    setTeamName("");
    setTeamDescription("");
    setTeamErrors({});
    setTeamError(null);
    setDialogMode("create");
  }

  function openEdit(team: TeamListItem) {
    setEditingTeam(team);
    setTeamName(team.name);
    setTeamDescription(team.description ?? "");
    setTeamErrors({});
    setTeamError(null);
    setDialogMode("edit");
  }

  function closeTeamDialog() {
    if (teamPending) return;
    setDialogMode(null);
    setEditingTeam(null);
    setTeamName("");
    setTeamDescription("");
    setTeamErrors({});
    setTeamError(null);
  }

  async function submitTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (teamPending || !dialogMode) return;
    const validation = validateTeamDraft(teamName, teamDescription, language);
    setTeamErrors(validation);
    setTeamError(null);
    if (Object.keys(validation).length > 0) return;
    setTeamPending(true);
    try {
      const isEditing = dialogMode === "edit" && editingTeam !== null;
      const url = isEditing ? teamsEndpoint + "/" + encodeURIComponent(editingTeam.id) : teamsEndpoint;
      const response = await tenantFetch(url, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: teamName.trim(),
          description: teamDescription.trim() || null,
        }),
      });
      const body = await responseBody(response);
      if (!response.ok) throw new ApiFailure(response.status, body);
      const savedTeam = teamFromBody(body);
      if (!savedTeam) throw new ApiFailure(503, null);
      setTeams((current) => isEditing
        ? current.map((team) => team.id === savedTeam.id ? savedTeam : team)
        : [...current, savedTeam].sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id)).slice(0, 100));
      closeTeamDialog();
      announceCourseBuilderToast({
        title: isEditing ? t("Team bijgewerkt", "Ekip güncellendi") : t("Team aangemaakt", "Ekip oluşturuldu"),
        message: t(`Je kunt “${savedTeam.name}” nu beheren.`, `“${savedTeam.name}” ekibini artık yönetebilirsiniz.`),
      });
    } catch (error) {
      setTeamError(failureMessage(error, language));
    } finally {
      setTeamPending(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deletePending) return;
    setDeleteError(null);
    setDeletePending(true);
    try {
      const response = await tenantFetch(teamsEndpoint + "/" + encodeURIComponent(deleteTarget.id), {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      const body = await responseBody(response);
      if (!response.ok) throw new ApiFailure(response.status, body);
      setTeams((current) => current.filter((team) => team.id !== deleteTarget.id));
      announceCourseBuilderToast({
        title: t("Team verwijderd", "Ekip silindi"),
        message: t(`“${deleteTarget.name}” en de teamlidmaatschappen zijn verwijderd.`, `“${deleteTarget.name}” ekibi ve üyelikleri silindi.`),
      });
      setDeleteTarget(null);
    } catch (error) {
      setDeleteError(failureMessage(error, language));
    } finally {
      setDeletePending(false);
    }
  }

  return (
    <div className="admin-page team-page">
      <PageHeader title={t("Teams", "Ekipler")} eyebrow={t("Organisatie", "Kuruluş")}
        description={t("Groepeer medewerkers in teams. Een medewerker kan bij meerdere teams horen.", "Çalışanları ekiplerine göre gruplandırın. Bir çalışan birden fazla ekibe üye olabilir.")} />
      <div className="organization-table-heading">
        <h2 id="team-list-heading">{t("Teams van de organisatie", "Kuruluş ekipleri")}</h2>
        <button className="organization-action organization-action--create" type="button" onClick={openCreate}
          title={t("Team aanmaken", "Ekip oluştur")} aria-label={t("Team aanmaken", "Ekip oluştur")}><UiIcon name="plus" /></button>
      </div>


      {loading ? <p className="team-state" role="status">{t("Teams laden…", "Ekipler yükleniyor…")}</p> : null}
      {!loading && loadError ? (
        <section className="team-error-panel" role="alert">
          <h2>{t("Teams niet beschikbaar", "Ekipler kullanılamıyor")}</h2>
          <p>{loadError}</p>
          <button className="secondary-action" type="button" onClick={retryTeams}>{t("Probeer opnieuw", "Tekrar dene")}</button>
        </section>
      ) : null}

      {!loading && !loadError && teams.length === 0 ? (
        <section className="admin-empty-state team-empty-state" aria-labelledby="empty-teams-title">
          <div className="employee-empty-icon"><TeamIcon className="team-overview-icon" /></div>
          <h2 id="empty-teams-title">{t("Er zijn nog geen teams", "Henüz ekip yok")}</h2>
          <p>{t("Maak een team aan om medewerkers te groeperen.", "Çalışanları gruplandırmak için bir ekip oluşturun.")}</p>
          <button className="primary-action ui-action-with-icon" type="button" onClick={openCreate}><UiIcon name="plus" />{t("Maak je eerste team aan", "İlk ekibinizi oluşturun")}</button>
        </section>
      ) : null}

      {!loading && !loadError && teams.length > 0 ? (
        <section className="employee-list-panel team-list-panel" aria-labelledby="team-list-heading">
          <div className="employee-list-panel__heading">
            <div>
              <p>{t("Er worden maximaal 100 teams geladen. Je zoekt binnen deze lijst.", "En fazla 100 ekip yüklenir. Arama bu listeyle sınırlıdır.")}</p>
            </div>
            <span className="employee-count">{t(`${interfaceNumber(language).format(teams.length)} geladen`, `${interfaceNumber(language).format(teams.length)} ekip yüklendi`)}</span>
          </div>
          <div className="employee-filters team-filters">
            <div className="form-field">
              <label htmlFor="team-search">{t("Zoek in geladen teams", "Yüklenen ekiplerde ara")}</label>
              <input id="team-search" type="search" value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder={t("Naam of beschrijving", "Ad veya açıklama")} />
            </div>
          </div>
          {filteredTeams.length === 0 ? <p className="employee-state" role="status">{t("Geen teams gevonden in de geladen lijst.", "Yüklenen listede eşleşen ekip bulunamadı.")}</p> : (
            <ul className="employee-list team-list" aria-label={t("Teams", "Ekipler")}>
              {filteredTeams.map((team) => (
                <li key={team.id}>
                  <article className="employee-card team-card">
                    <div className="team-card__identity">
                      <span className="team-card__mark"><TeamIcon className="team-card__icon" /></span>
                      <div className="employee-card__name">
                        <h3>{team.name}</h3>
                        <p>{team.description || t("Geen beschrijving", "Açıklama yok")}</p>
                      </div>
                    </div>
                    <div className="team-card__actions">
                      <Link className="secondary-action" href={"/admin/teams/" + encodeURIComponent(team.id)}>{t("Team beheren", "Ekibi yönet")}</Link>
                      <button className="secondary-action ui-action-with-icon" type="button" onClick={() => openEdit(team)}><UiIcon name="pencil" />{t("Bewerken", "Düzenle")}</button>
                      <button className="employee-inline-danger" type="button" onClick={() => { setDeleteError(null); setDeleteTarget(team); }}>{t("Verwijderen", "Sil")}</button>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <CourseBuilderDialog

        open={dialogMode !== null}
        title={dialogMode === "edit" ? t("Team bewerken", "Ekibi düzenle") : t("Team aanmaken", "Ekip oluştur")}
        description={dialogMode === "edit" ? t("Werk de teamnaam en beschrijving bij.", "Ekip adını ve açıklamasını güncelleyin.") : t("Maak een team aan voor medewerkers in je organisatie.", "Kuruluşunuzdaki çalışanlar için ekip oluşturun.")}
        dirty={teamDirty}
        pending={teamPending}
        onClose={closeTeamDialog}
      >
        {(requestClose) => <form className="employee-form team-form" onSubmit={submitTeam} noValidate>
          <div className="form-field">
            <label htmlFor="team-name">{t("Teamnaam", "Ekip adı")}</label>
            <input id="team-name" name="name" autoFocus value={teamName} maxLength={120} aria-invalid={teamErrors.name ? "true" : undefined} aria-describedby={teamErrors.name ? "team-name-error" : undefined} onChange={(event) => setTeamName(event.currentTarget.value)} required />
            {teamErrors.name ? <p className="field-error" id="team-name-error" role="alert">{teamErrors.name}</p> : null}
          </div>
          <div className="form-field">
            <label htmlFor="team-description">{t("Beschrijving", "Açıklama")} <span>{t("(optioneel)", "(isteğe bağlı)")}</span></label>
            <textarea id="team-description" name="description" rows={4} maxLength={500} aria-invalid={teamErrors.description ? "true" : undefined} aria-describedby={teamErrors.description ? "team-description-error" : "team-description-hint"} onChange={(event) => setTeamDescription(event.currentTarget.value)} value={teamDescription} />
            {teamErrors.description ? <p className="field-error" id="team-description-error" role="alert">{teamErrors.description}</p> : <p className="field-hint" id="team-description-hint">{t("Maximaal 500 tekens.", "En fazla 500 karakter.")}</p>}
          </div>
          {teamError ? <p className="team-form-error" role="alert">{teamError}</p> : null}
          <div className="form-actions">
            <button className="secondary-action" type="button" disabled={teamPending} onClick={requestClose}>{t("Annuleren", "İptal")}</button>
            <button className="primary-action ui-action-with-icon" type="submit" disabled={teamPending}><UiIcon name={dialogMode === "edit" ? "pencil" : "plus"} />{teamPending ? t("Opslaan…", "Kaydediliyor…") : dialogMode === "edit" ? t("Wijzigingen opslaan", "Değişiklikleri kaydet") : t("Team aanmaken", "Ekip oluştur")}</button>
          </div>
        </form>}
      </CourseBuilderDialog>

      <CourseBuilderDialog

        open={deleteTarget !== null}
        title={t("Team verwijderen?", "Ekip silinsin mi?")}
        description={t("Hiermee verwijder je het team en de teamlidmaatschappen definitief. De medewerkersaccounts blijven bestaan.", "Ekip ve ekip üyelikleri kalıcı olarak silinir. Çalışan hesapları korunur.")}
        size="confirmation"
        pending={deletePending}
        onClose={() => { if (!deletePending) { setDeleteTarget(null); setDeleteError(null); } }}
      >
        <div className="team-confirmation">
          <p>{t(`Wil je “${deleteTarget?.name}” en de teamlidmaatschappen verwijderen?`, `“${deleteTarget?.name}” ekibi ve üyelikleri silinsin mi?`)}</p>
          {deleteError ? <p className="team-form-error" role="alert">{deleteError}</p> : null}
          <div className="form-actions">
            <button className="secondary-action" type="button" disabled={deletePending} onClick={() => setDeleteTarget(null)}>{t("Annuleren", "İptal")}</button>
            <button className="destructive-action" type="button" disabled={deletePending} onClick={() => void confirmDelete()}>{deletePending ? t("Verwijderen…", "Siliniyor…") : t("Team verwijderen", "Ekibi sil")}</button>
          </div>
        </div>
      </CourseBuilderDialog>
      <CourseBuilderToastRegion />
    </div>
  );
}

export function TeamDetailPage({ teamId }: { teamId: string }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const [team, setTeam] = useState<TeamListItem | null>(null);
  const [members, setMembers] = useState<TeamMemberItem[]>([]);
  const [employees, setEmployees] = useState<TeamEmployeeOption[]>([]);
  const [teamLoading, setTeamLoading] = useState(true);
  const [membersLoading, setMembersLoading] = useState(true);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [teamError, setTeamError] = useState<string | null>(null);
  const [membersError, setMembersError] = useState<string | null>(null);
  const [employeesError, setEmployeesError] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [addPending, setAddPending] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<TeamMemberItem | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removePending, setRemovePending] = useState(false);

  function retryLoad() {
    setTeamLoading(true);
    setMembersLoading(true);
    setEmployeesLoading(true);
    setTeamError(null);
    setMembersError(null);
    setEmployeesError(null);
    setReloadVersion((value) => value + 1);
  }

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const results = await Promise.allSettled([
        tenantFetch(teamsEndpoint + "/" + encodeURIComponent(teamId), { cache: "no-store" }),
        tenantFetch(teamsEndpoint + "/" + encodeURIComponent(teamId) + "/members", { cache: "no-store" }),
        tenantFetch(employeesEndpoint, { cache: "no-store" }),
      ]);
      if (cancelled) return;
      const [teamResult, membersResult, employeesResult] = results;
      if (teamResult.status === "rejected") {
        setTeamError(failureMessage(teamResult.reason, language));
        setTeam(null);
      } else {
        const body = await responseBody(teamResult.value);
        if (!teamResult.value.ok) {
          setTeamError(teamApiErrorMessage(teamResult.value.status, body, language));
          setTeam(null);
        } else {
          const loadedTeam = teamFromBody(body);
          if (loadedTeam) setTeam(loadedTeam);
          else { setTeamError(t("Dit team is niet meer beschikbaar in je organisatie.", "Bu ekip artık kuruluşunuzda kullanılamıyor.")); setTeam(null); }
        }
      }
      setTeamLoading(false);

      if (membersResult.status === "rejected") {
        setMembersError(failureMessage(membersResult.reason, language));
      } else {
        const body = await responseBody(membersResult.value);
        if (!membersResult.value.ok) setMembersError(membersResult.value.status >= 500
          ? t("Teamlidmaatschappen zijn tijdelijk niet beschikbaar. Probeer opnieuw.", "Ekip üyelikleri geçici olarak kullanılamıyor. Tekrar deneyin.")
          : teamApiErrorMessage(membersResult.value.status, body, language));
        else {
          const loadedMembers = membersFromBody(body);
          if (loadedMembers) setMembers(loadedMembers);
          else setMembersError(t("Teamleden zijn tijdelijk niet beschikbaar. Probeer opnieuw.", "Ekip üyeleri geçici olarak kullanılamıyor. Tekrar deneyin."));
        }
      }
      setMembersLoading(false);

      if (employeesResult.status === "rejected") {
        setEmployeesError(t("De medewerkerslijst is onbereikbaar. Probeer het zo opnieuw.", "Çalışan listesine ulaşılamadı. Biraz sonra tekrar deneyin."));
      } else {
        const body = await responseBody(employeesResult.value);
        if (!employeesResult.value.ok) {
          setEmployeesError(employeesResult.value.status === 403
            ? t("Je mag de medewerkers van deze organisatie niet meer bekijken.", "Artık bu kuruluşun çalışanlarını görüntüleme izniniz yok.")
            : t("De medewerkerslijst is tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Çalışan listesi geçici olarak kullanılamıyor. Biraz sonra tekrar deneyin."));
        } else {
          const loadedEmployees = employeesFromBody(body);
          if (loadedEmployees) setEmployees(loadedEmployees);
          else setEmployeesError(t("De medewerkerslijst is tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Çalışan listesi geçici olarak kullanılamıyor. Biraz sonra tekrar deneyin."));
        }
      }
      setEmployeesLoading(false);
    };
    void load().catch(() => {
      if (cancelled) return;
      setTeamError(t("Dit team kon niet worden geladen. Probeer het zo opnieuw.", "Bu ekip yüklenemedi. Biraz sonra tekrar deneyin."));
      setMembersError(t("De teamleden zijn tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Ekip üyeleri geçici olarak kullanılamıyor. Biraz sonra tekrar deneyin."));
      setEmployeesError(t("De medewerkerslijst is tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Çalışan listesi geçici olarak kullanılamıyor. Biraz sonra tekrar deneyin."));
      setTeamLoading(false);
      setMembersLoading(false);
      setEmployeesLoading(false);
    });
    return () => { cancelled = true; };
  }, [teamId, reloadVersion, language, t]);

  const addableEmployees = useMemo(
    () => filterAddableEmployees(employees, members, employeeSearch),
    [employees, members, employeeSearch],
  );
  const selectedEmployee = employees.find((employee) => employee.id === employeeId);

  function openAdd() {
    setEmployeeSearch("");
    setEmployeeId("");
    setAddError(null);
    setAddOpen(true);
  }

  function closeAdd() {
    if (addPending) return;
    setAddOpen(false);
    setEmployeeSearch("");
    setEmployeeId("");
    setAddError(null);
  }

  async function submitAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (addPending) return;
    if (!selectedEmployee || !selectedEmployee.active || !addableEmployees.some((item) => item.id === employeeId)) {
      setAddError(t("Kies een actieve medewerker die nog geen lid is van dit team.", "Henüz bu ekipte yer almayan etkin bir çalışan seçin."));
      return;
    }
    setAddPending(true);
    setAddError(null);
    try {
      const response = await tenantFetch(teamsEndpoint + "/" + encodeURIComponent(teamId) + "/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId }),
      });
      const body = await responseBody(response);
      if (!response.ok) throw new ApiFailure(response.status, body);
      if (!isRecord(body) || !isRecord(body.member)) throw new ApiFailure(503, null);
      const added = membersFromBody({ members: [body.member] })?.[0];
      if (!added) throw new ApiFailure(503, null);
      setMembers((current) => [...current, added].sort((left, right) => readName(left.employeeName, left.email).localeCompare(readName(right.employeeName, right.email)) || left.id.localeCompare(right.id)).slice(0, 100));
      closeAdd();
      announceCourseBuilderToast({ title: t("Medewerker toegevoegd aan team", "Çalışan ekibe eklendi"), message: t(`${readName(added.employeeName, added.email)} is nu lid van dit team.`, `${readName(added.employeeName, added.email)} artık bu ekibin üyesi.`) });
    } catch (error) {
      setAddError(failureMessage(error, language));
    } finally {
      setAddPending(false);
    }
  }

  async function confirmRemove() {
    if (!removeTarget || removePending) return;
    setRemovePending(true);
    setRemoveError(null);
    try {
      const response = await tenantFetch(
        teamsEndpoint + "/" + encodeURIComponent(teamId) + "/members/" + encodeURIComponent(removeTarget.id),
        { method: "DELETE", headers: { "Content-Type": "application/json" } },
      );
      const body = await responseBody(response);
      if (!response.ok) throw new ApiFailure(response.status, body);
      setMembers((current) => current.filter((member) => member.id !== removeTarget.id));
      announceCourseBuilderToast({ title: t("Medewerker verwijderd uit team", "Çalışan ekipten kaldırıldı"), message: t(`${readName(removeTarget.employeeName, removeTarget.email)} blijft lid van je organisatie en eventuele andere teams.`, `${readName(removeTarget.employeeName, removeTarget.email)} kuruluşunuzda ve varsa diğer ekiplerde üye olarak kalır.`) });
      setRemoveTarget(null);
    } catch (error) {
      setRemoveError(failureMessage(error, language));
    } finally {
      setRemovePending(false);
    }
  }

  if (teamLoading) return <div className="admin-page team-detail-page"><p className="team-state" role="status">{t("Team laden…", "Ekip yükleniyor…")}</p></div>;
  if (teamError || !team) {
    return (
      <div className="admin-page team-detail-page">
        <Link className="back-link" href="/admin/teams">{t("← Terug naar teams", "← Ekiplere dön")}</Link>
        <section className="team-error-panel" role="alert">
          <h1>{t("Team niet beschikbaar", "Ekip kullanılamıyor")}</h1>
          <p>{teamError ?? t("Dit team is niet meer beschikbaar in je organisatie.", "Bu ekip artık kuruluşunuzda kullanılamıyor.")}</p>
          <button className="secondary-action" type="button" onClick={retryLoad}>{t("Probeer opnieuw", "Tekrar dene")}</button>
        </section>
      </div>
    );
  }

  return (
    <div className="admin-page team-detail-page">
      <Link className="back-link" href="/admin/teams">{t("← Terug naar teams", "← Ekiplere dön")}</Link>
      <header className="team-detail-header">
        <div className="team-detail-heading">
          <p className="admin-eyebrow">{t("Team", "Ekip")}</p>
          <h1>{team.name}</h1>
          <p>{team.description || t("Geen beschrijving", "Açıklama yok")}</p>
        </div>
      </header>

      <section className="employee-profile-panel team-members-panel" aria-labelledby="team-members-heading">
        <div className="employee-panel-heading">
          <div>
            <p className="admin-eyebrow">{t("Lidmaatschap", "Üyelik")}</p>
            <h2 id="team-members-heading">{t("Huidige actieve leden", "Etkin üyeler")}</h2>
            <p className="team-section-note">{t("Er worden maximaal 100 actieve leden getoond.", "En fazla 100 etkin üye gösterilir.")}</p>
          </div>
          <button className="primary-action ui-action-with-icon" type="button" onClick={openAdd} disabled={membersLoading || Boolean(membersError) || employeesLoading || Boolean(employeesError)}><UiIcon name="plus" />{t("Medewerker toevoegen", "Çalışan ekle")}</button>
        </div>

        {membersLoading ? <p className="team-state" role="status">{t("Teamleden laden…", "Ekip üyeleri yükleniyor…")}</p> : null}
        {!membersLoading && membersError ? (
          <section className="team-error-panel" role="alert">
            <p>{membersError}</p>
            <button className="secondary-action" type="button" onClick={retryLoad}>{t("Probeer opnieuw", "Tekrar dene")}</button>
          </section>
        ) : null}
        {!membersLoading && !membersError && members.length === 0 ? <p className="employee-state" role="status">{t("Dit team heeft nog geen actieve leden.", "Bu ekibin henüz etkin üyesi yok.")}</p> : null}
        {!membersLoading && !membersError && members.length > 0 ? (
          <ul className="employee-list team-member-list" aria-label={t("Actieve teamleden", "Etkin ekip üyeleri")}>
            {members.map((member) => (
              <li key={member.id}>
                <article className="employee-card team-member-card">
                  <div className="employee-card__identity">
                    <span className="employee-avatar" aria-hidden="true">{readName(member.employeeName, member.email).slice(0, 1).toLocaleUpperCase()}</span>
                    <div className="employee-card__name">
                      <h3>{readName(member.employeeName, member.email)}</h3>
                      <p>{member.email}</p>
                    </div>
                  </div>
                  <dl className="team-member-meta">
                    <div><dt>{t("Functietitel", "Görev unvanı")}</dt><dd>{member.jobTitle || "—"}</dd></div>
                    <div><dt>{t("Afdeling", "Departman")}</dt><dd>{member.department || "—"}</dd></div>
                  </dl>
                  <div className="team-member-actions">
                    <button className="employee-inline-danger" type="button" onClick={() => { setRemoveError(null); setRemoveTarget(member); }}>{t("Verwijderen", "Kaldır")}</button>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        ) : null}
        {employeesError ? (
          <div className="team-inline-warning" role="status">
            <span>{employeesError}</span>
            <button className="secondary-action" type="button" onClick={retryLoad}>{t("Medewerkerslijst opnieuw laden", "Çalışan listesini yeniden yükle")}</button>
          </div>
        ) : null}
      </section>

      <CourseBuilderDialog

        open={addOpen}
        title={t("Medewerker aan team toevoegen", "Ekibe çalışan ekle")}
        description={t("Kies een actieve medewerker. Een medewerker kan lid zijn van meerdere teams.", "Etkin bir çalışan seçin. Çalışanlar birden fazla ekibe üye olabilir.")}
        dirty={Boolean(employeeId)}
        pending={addPending}
        onClose={closeAdd}
      >
        {(requestClose) => <form className="employee-form team-form" onSubmit={submitAdd} noValidate>
          <p className="team-picker-limit">{t("Er worden maximaal 100 medewerkers geladen. Je zoekt binnen deze lijst.", "En fazla 100 çalışan yüklenir. Arama bu listeyle sınırlıdır.")}</p>
          {employeesError ? <p className="team-form-error" role="alert">{employeesError}</p> : null}
          <div className="form-field">
            <label htmlFor="team-employee-search">{t("Zoek in geladen actieve medewerkers", "Yüklenen etkin çalışanlarda ara")}</label>
            <input id="team-employee-search" type="search" value={employeeSearch} onChange={(event) => { setEmployeeSearch(event.currentTarget.value); setEmployeeId(""); }} placeholder={t("Naam of e-mailadres", "Ad veya e-posta")} />
          </div>
          <div className="form-field">
            <label id="team-employee-select-label" htmlFor="team-employee-select">{t("Actieve medewerker", "Etkin çalışan")}</label>
            <CourseBuilderSelect id="team-employee-select" labelId="team-employee-select-label"
              name="employee" value={employeeId} disabled={addPending || employeesLoading || Boolean(employeesError)}
              options={[
                { value: "", label: t("Kies een medewerker", "Çalışan seçin") },
                ...addableEmployees.map((employee) => {
                  const name = readName(employee.name, employee.email);
                  return { value: employee.id, label: name === employee.email ? name : `${name} — ${employee.email}` };
                }),
              ]} onValueChange={setEmployeeId} />
            {!employeesLoading && !employeesError && addableEmployees.length === 0 ? <p className="field-hint">{t("Er zijn geen actieve medewerkers in deze lijst die je kunt toevoegen.", "Bu listede ekleyebileceğiniz etkin çalışan yok.")}</p> : null}
          </div>
          {addError ? <p className="team-form-error" role="alert">{addError}</p> : null}
          <div className="form-actions">
            <button className="secondary-action" type="button" disabled={addPending} onClick={requestClose}>{t("Annuleren", "İptal")}</button>
            <button className="primary-action ui-action-with-icon" type="submit" disabled={addPending || employeesLoading || Boolean(employeesError)}><UiIcon name="plus" />{addPending ? t("Toevoegen…", "Ekleniyor…") : t("Aan team toevoegen", "Ekibe ekle")}</button>
          </div>
        </form>}
      </CourseBuilderDialog>

      <CourseBuilderDialog

        open={removeTarget !== null}
        title={t("Medewerker uit team verwijderen?", "Çalışan ekipten kaldırılsın mı?")}
        description={t("Het medewerkersaccount blijft bestaan. Alleen het lidmaatschap van dit team wordt verwijderd.", "Çalışan hesabı korunur. Yalnızca bu ekibin üyeliği kaldırılır.")}
        size="confirmation"
        pending={removePending}
        onClose={() => { if (!removePending) { setRemoveTarget(null); setRemoveError(null); } }}
      >
        <div className="team-confirmation">
          {removeTarget ? <p>{t(`Wil je ${readName(removeTarget.employeeName, removeTarget.email)} uit “${team.name}” verwijderen?`, `${readName(removeTarget.employeeName, removeTarget.email)} “${team.name}” ekibinden kaldırılsın mı?`)}</p> : null}
          {removeError ? <p className="team-form-error" role="alert">{removeError}</p> : null}
          <div className="form-actions">
            <button className="secondary-action" type="button" disabled={removePending} onClick={() => setRemoveTarget(null)}>{t("Annuleren", "İptal")}</button>
            <button className="destructive-action" type="button" disabled={removePending} onClick={() => void confirmRemove()}>{removePending ? t("Verwijderen…", "Kaldırılıyor…") : t("Uit team verwijderen", "Ekipten kaldır")}</button>
          </div>
        </div>
      </CourseBuilderDialog>
      <CourseBuilderToastRegion />
    </div>
  );
}
