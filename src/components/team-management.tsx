"use client";

import { KAvatar, KCrumbs, KDataList, KFilterBar, KPageHeader, KStateCard, KStatusText } from "@/components/kademe-ui";
import { KMoreMenu } from "@/components/kademe-more-menu";
import { TeamInviteDialog } from "@/components/team-invite-dialog";
import { TEAM_MEMBER_LIST_LIMIT } from "@/lib/team-membership-core";
import { UiIcon } from "./ui-icon.ts";
import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceNumber, interfaceText, organizationRoleLabel, type InterfaceLanguage } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { CourseBuilderDialog } from "@/components/course-builder-dialog";
import { announceCourseBuilderToast, CourseBuilderToastRegion } from "@/components/course-builder-toast-region";
import {
  filterAddableEmployees,
  filterTeams,
  teamApiErrorMessage,
  teamListItemFrom,
  validateTeamDraft,
  type TeamDraftErrors,
  type TeamEmployeeOption,
  type TeamListItem,
  type TeamMemberItem,
} from "@/lib/team-management-ui-core";

const teamsEndpoint = "/api/organizations/teams";
const employeesEndpoint = "/api/organizations/employees";
/** LMS-190 (#269): the picker shows this many at once; the search covers every active member of the school. */
const pickerLimit = 50;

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
  if (!isRecord(body)) return null;
  return teamListItemFrom(body.team);
}

function teamsFromBody(body: unknown): TeamListItem[] | null {
  if (!isRecord(body) || !Array.isArray(body.teams)) return null;
  return body.teams.flatMap((team): TeamListItem[] => {
    const item = teamListItemFrom(team);
    return item ? [item] : [];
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
      ...(["OWNER", "ADMIN", "COACH", "MEMBER"].includes(String(member.role)) ? { role: member.role as TeamMemberItem["role"] } : {}),
      ...(typeof member.jobTitle === "string" || member.jobTitle === null ? { jobTitle: member.jobTitle } : {}),
      ...(typeof member.department === "string" || member.department === null ? { department: member.department } : {}),
    }];
  });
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
  });
}

function failureMessage(error: unknown, language: InterfaceLanguage): string {
  if (error instanceof ApiFailure) return teamApiErrorMessage(error.status, error.body, language);
  return teamApiErrorMessage(0, null, language);
}

function readName(name: string | null, email: string): string {
  return name?.trim() || email;
}

export function TeamOverview({ canManage, settings }: { canManage: boolean; settings?: ReactNode }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const [view, setView] = useState<"active" | "archived">("active");
  const [archiveTarget, setArchiveTarget] = useState<TeamListItem | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [archivePending, setArchivePending] = useState(false);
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

  function changeView(next: "active" | "archived") {
    if (next === view) return;
    setView(next);
    setSearch("");
    setLoading(true);
    setLoadError(null);
  }

  /** v1.4.21: archiveren haalt de klas uit de lijst; terugzetten zet ze weer bij de actieve klassen. */
  async function changeArchived(team: TeamListItem, archived: boolean) {
    if (archivePending) return;
    setArchivePending(true);
    setArchiveError(null);
    try {
      const response = await tenantFetch(teamsEndpoint + "/" + encodeURIComponent(team.id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived }),
      });
      const body = await responseBody(response);
      if (!response.ok) throw new ApiFailure(response.status, body);
      setTeams((current) => current.filter((item) => item.id !== team.id));
      setArchiveTarget(null);
      announceCourseBuilderToast(archived
        ? { title: t("Klas gearchiveerd", "Sınıf arşivlendi"), message: t(`“${team.name}” staat nu onder Gearchiveerd.`, `“${team.name}” artık Arşivlenmiş altında.`) }
        : { title: t("Klas teruggezet", "Sınıf geri alındı"), message: t(`“${team.name}” staat weer bij de actieve klassen.`, `“${team.name}” yeniden etkin sınıflarda.`) });
    } catch (error) {
      const message = failureMessage(error, language);
      if (archived) setArchiveError(message);
      else announceCourseBuilderToast({ title: t("Terugzetten lukte niet", "Geri alınamadı"), message });
    } finally {
      setArchivePending(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    void tenantFetch(view === "archived" ? teamsEndpoint + "?status=archived" : teamsEndpoint, { cache: "no-store" })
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
  }, [reloadVersion, language, view]);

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
      if (!isEditing && view === "archived") changeView("active");
      announceCourseBuilderToast({
        title: isEditing ? t("Klas bijgewerkt", "Sınıf güncellendi") : t("Klas aangemaakt", "Sınıf oluşturuldu"),
        message: t(`Je kunt “${savedTeam.name}” nu beheren.`, `“${savedTeam.name}” sınıfını artık yönetebilirsiniz.`),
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
        title: t("Klas verwijderd", "Sınıf silindi"),
        message: t(`“${deleteTarget.name}” en de klaslidmaatschappen zijn verwijderd.`, `“${deleteTarget.name}” sınıfı ve üyelikleri silindi.`),
      });
      setDeleteTarget(null);
    } catch (error) {
      setDeleteError(failureMessage(error, language));
    } finally {
      setDeletePending(false);
    }
  }

  const archivedView = view === "archived";

  function teamRow(team: TeamListItem) {
    const festive = team.playfulness === "FESTIVE";
    const teachers = team.teacherNames ?? [];
    const menuLabel = t(`Meer acties voor ${team.name}`, `${team.name} için daha fazla işlem`);
    return {
      key: team.id,
      cells: {
        name: <span className="k-person-cell">
          <KAvatar name={team.name} shape="tile" />
          <span className="k-person-cell-text">
            <Link className="k-person-cell-name" href={"/admin/teams/" + encodeURIComponent(team.id)}>{team.name}</Link>
            {team.description ? <span className="k-person-cell-meta">{team.description}</span> : null}
          </span>
        </span>,
        learners: team.learnerCount === undefined ? "—" : interfaceNumber(language).format(team.learnerCount),
        teachers: <span className="team-teachers">{teachers.length > 0 ? teachers.join(", ") : <span className="k-muted">{t("Nog geen leraar", "Henüz öğretmen yok")}</span>}</span>,
        playfulness: <KStatusText status={festive ? "now" : "info"} icon={festive ? "star" : "moon"}>{festive ? t("Feest", "Şenlik") : t("Rustig", "Sakin")}</KStatusText>,
        leaderboard: team.leaderboardEnabled === false
          ? <KStatusText status="info" icon="trophy">{t("Uit", "Kapalı")}</KStatusText>
          : <KStatusText status="done" icon="trophy">{t("Aan", "Açık")}</KStatusText>,
        actions: <span className="k-row-actions">
          <Link className="secondary-action" href={"/admin/teams/" + encodeURIComponent(team.id)} aria-label={t(`${team.name} bekijken`, `${team.name} görüntüle`)}>{t("Bekijken", "Görüntüle")}</Link>
          {canManage ? <KMoreMenu label={menuLabel}
            danger={<button type="button" onClick={() => { setDeleteError(null); setDeleteTarget(team); }}><UiIcon name="trash" />{t("Verwijderen…", "Sil…")}</button>}>
            <button type="button" onClick={() => openEdit(team)}><UiIcon name="pencil" />{t("Bewerken", "Düzenle")}</button>
            {archivedView
              ? <button type="button" onClick={() => void changeArchived(team, false)}><UiIcon name="refresh" />{t("Terugzetten", "Geri al")}</button>
              : <button type="button" onClick={() => { setArchiveError(null); setArchiveTarget(team); }}><UiIcon name="archive" />{t("Archiveren…", "Arşivle…")}</button>}
          </KMoreMenu> : null}
        </span>,
      },
    };
  }

  return (
    <div className="admin-page team-page k-admin-page">
      <KPageHeader title={t("Klassen", "Sınıflar")} eyebrow={t("Mijn school", "Okulum")} titleId="team-list-heading"
        description={loading || loadError ? t("Groepeer leerlingen in klassen. Een leerling kan in meer klassen zitten.", "Öğrencileri sınıflarda gruplayın. Bir öğrenci birden fazla sınıfta olabilir.")
          : archivedView ? t(`${interfaceNumber(language).format(teams.length)} gearchiveerde klassen. Lessen, aanwezigheid en XP blijven bewaard.`, `${interfaceNumber(language).format(teams.length)} arşivlenmiş sınıf. Dersler, yoklama ve XP korunur.`)
            : t(`${interfaceNumber(language).format(teams.length)} ${teams.length === 1 ? "klas" : "klassen"}. Een leerling kan in meer klassen zitten.`, `${interfaceNumber(language).format(teams.length)} sınıf. Bir öğrenci birden fazla sınıfta olabilir.`)}
        actions={canManage ? <button className="primary-action ui-action-with-icon" type="button" onClick={openCreate}><UiIcon name="plus" />{t("Nieuwe klas", "Yeni sınıf")}</button> : undefined} />

      <div className="k-list-toolbar">
        {canManage ? <KFilterBar label={t("Toon klassen", "Sınıfları göster")} value={view} onChange={(value) => changeView(value === "archived" ? "archived" : "active")}
          options={[{ value: "active", label: t("Actief", "Etkin") }, { value: "archived", label: t("Gearchiveerd", "Arşivlenmiş") }]} /> : null}
        {!loading && !loadError && teams.length > 0 ? (
          <div className="k-search-field">
            <label htmlFor="team-search" className="k-visually-hidden">{t("Zoek in geladen klassen", "Yüklenen sınıflarda ara")}</label>
            <UiIcon name="search" />
            <input id="team-search" type="search" value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder={t("Zoek een klas", "Sınıf ara")} />
          </div>
        ) : null}
      </div>

      {loading ? <p className="team-state" role="status">{t("Klassen laden…", "Sınıflar yükleniyor…")}</p> : null}
      {!loading && loadError ? (
        <KStateCard illustration="error" title={t("Klassen niet beschikbaar", "Sınıflar kullanılamıyor")} text={loadError} className="team-error-panel" role="alert"
          action={<button className="secondary-action" type="button" onClick={retryTeams}>{t("Probeer opnieuw", "Tekrar dene")}</button>} />
      ) : null}

      {!loading && !loadError && teams.length === 0 ? (archivedView
        ? <KStateCard illustration="empty" title={t("Geen gearchiveerde klassen", "Arşivlenmiş sınıf yok")}
          text={t("Archiveer een klas aan het eind van het schooljaar. Ze verdwijnt dan uit de lijsten, maar lessen, aanwezigheid en XP blijven bewaard.", "Okul yılı sonunda bir sınıfı arşivleyin. Listelerden kalkar ama dersler, yoklama ve XP korunur.")} />
        : !canManage ? <KStateCard illustration="empty" title={t("Je zit nog in geen klas", "Henüz bir sınıfta değilsiniz")}
          text={t("Vraag de directeur of schoolbeheerder om je aan je klas toe te voegen. Daarna zie je hier je klas en je leerlingen.", "Müdürden veya okul yöneticisinden sizi sınıfınıza eklemesini isteyin. Sonra sınıfınızı ve öğrencilerinizi burada görürsünüz.")} />
        : <KStateCard illustration="empty" title={t("Er zijn nog geen klassen", "Henüz sınıf yok")}
          text={t("Maak een klas aan om leerlingen te groeperen. Daarna kies je de leraar, de viering en het scorebord van de klas.", "Öğrencileri gruplamak için bir sınıf oluşturun. Sonra sınıfın öğretmenini, kutlamasını ve liderlik tablosunu seçersiniz.")}
          action={<button className="primary-action ui-action-with-icon" type="button" onClick={openCreate}><UiIcon name="plus" />{t("Maak je eerste klas aan", "İlk sınıfınızı oluşturun")}</button>} />
      ) : null}

      {!loading && !loadError && teams.length > 0 ? (
        <section className="team-list-panel" aria-label={archivedView ? t("Gearchiveerde klassen", "Arşivlenmiş sınıflar") : t("Klassen", "Sınıflar")}>
          {filteredTeams.length === 0 ? <p className="employee-state" role="status">{t("Geen klassen gevonden in de geladen lijst.", "Yüklenen listede eşleşen sınıf bulunamadı.")}</p> : (
            <KDataList caption={archivedView ? t("Gearchiveerde klassen", "Arşivlenmiş sınıflar") : t("Klassen", "Sınıflar")}
              columns={[
                { key: "name", label: t("Klas", "Sınıf"), hideLabelOnPhone: true },
                { key: "learners", label: t("Leerlingen", "Öğrenciler") },
                { key: "teachers", label: t("Leraren", "Öğretmenler") },
                { key: "playfulness", label: t("Viering", "Kutlama") },
                { key: "leaderboard", label: t("Scorebord", "Liderlik tablosu") },
                { key: "actions", label: t("Acties", "İşlemler"), hideLabelOnPhone: true },
              ]}
              rows={filteredTeams.map(teamRow)} />
          )}
          {teams.length >= 100 ? <p className="k-list-note">{t("Er worden maximaal 100 klassen geladen. Je zoekt binnen deze lijst.", "En fazla 100 sınıf yüklenir. Arama bu listeyle sınırlıdır.")}</p> : null}
        </section>
      ) : null}

      <CourseBuilderDialog

        open={dialogMode !== null}
        title={dialogMode === "edit" ? t("Klas bewerken", "Sınıfı düzenle") : t("Klas aanmaken", "Sınıf oluştur")}
        description={dialogMode === "edit" ? t("Werk de klasnaam en beschrijving bij.", "Sınıf adını ve açıklamasını güncelleyin.") : t("Maak een klas aan voor leerlingen in je school.", "Okulunuzdaki öğrenciler için sınıf oluşturun.")}
        dirty={teamDirty}
        pending={teamPending}
        onClose={closeTeamDialog}
      >
        {(requestClose) => <form className="employee-form team-form" onSubmit={submitTeam} noValidate>
          <div className="form-field">
            <label htmlFor="team-name">{t("Klasnaam", "Sınıf adı")}</label>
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
            <button className="primary-action ui-action-with-icon" type="submit" disabled={teamPending}><UiIcon name={dialogMode === "edit" ? "pencil" : "plus"} />{teamPending ? t("Opslaan…", "Kaydediliyor…") : dialogMode === "edit" ? t("Wijzigingen opslaan", "Değişiklikleri kaydet") : t("Klas aanmaken", "Sınıf oluştur")}</button>
          </div>
        </form>}
      </CourseBuilderDialog>

      <CourseBuilderDialog
        open={archiveTarget !== null}
        title={t("Klas archiveren?", "Sınıf arşivlensin mi?")}
        description={t("De klas verdwijnt uit de lijsten, het klasboek en het scorebord. Lessen, aanwezigheid, de indeling en XP blijven bewaard en je kunt de klas altijd terugzetten.", "Sınıf listelerden, sınıf defterinden ve liderlik tablosundan kalkar. Dersler, yoklama, sınıf listesi ve XP korunur; sınıfı her zaman geri alabilirsiniz.")}
        size="confirmation"
        pending={archivePending}
        onClose={() => { if (!archivePending) { setArchiveTarget(null); setArchiveError(null); } }}
      >
        <div className="team-confirmation">
          <p>{t(`Wil je “${archiveTarget?.name}” archiveren?`, `“${archiveTarget?.name}” arşivlensin mi?`)}</p>
          {archiveError ? <p className="team-form-error" role="alert">{archiveError}</p> : null}
          <div className="form-actions">
            <button className="secondary-action" type="button" disabled={archivePending} onClick={() => setArchiveTarget(null)}>{t("Annuleren", "İptal")}</button>
            <button className="primary-action ui-action-with-icon" type="button" disabled={archivePending} onClick={() => archiveTarget && void changeArchived(archiveTarget, true)}><UiIcon name="archive" />{archivePending ? t("Archiveren…", "Arşivleniyor…") : t("Klas archiveren", "Sınıfı arşivle")}</button>
          </div>
        </div>
      </CourseBuilderDialog>

      <CourseBuilderDialog

        open={deleteTarget !== null}
        title={t("Klas verwijderen?", "Sınıf silinsin mi?")}
        description={t("Hiermee verwijder je de klas en de klaslidmaatschappen definitief. De accounts van de leden blijven bestaan.", "Sınıf ve sınıf üyelikleri kalıcı olarak silinir. Üyelerin hesapları korunur.")}
        size="confirmation"
        pending={deletePending}
        onClose={() => { if (!deletePending) { setDeleteTarget(null); setDeleteError(null); } }}
      >
        <div className="team-confirmation">
          <p>{t(`Wil je “${deleteTarget?.name}” en de klaslidmaatschappen verwijderen?`, `“${deleteTarget?.name}” sınıfı ve üyelikleri silinsin mi?`)}</p>
          {deleteError ? <p className="team-form-error" role="alert">{deleteError}</p> : null}
          <div className="form-actions">
            <button className="secondary-action" type="button" disabled={deletePending} onClick={() => setDeleteTarget(null)}>{t("Annuleren", "İptal")}</button>
            <button className="destructive-action" type="button" disabled={deletePending} onClick={() => void confirmDelete()}>{deletePending ? t("Verwijderen…", "Siliniyor…") : t("Klas verwijderen", "Sınıfı sil")}</button>
          </div>
        </div>
      </CourseBuilderDialog>
      <CourseBuilderToastRegion />
      {settings}
    </div>
  );
}

function TeamSwitch({ id, label, hint, checked, disabled, onToggle }: { id: string; label: string; hint: string; checked: boolean; disabled: boolean; onToggle(): void }) {
  return (
    <div className="team-switch-row">
      <button id={id} type="button" role="switch" aria-checked={checked} aria-describedby={id + "-hint"} className="learning-settings-switch team-switch" disabled={disabled} onClick={onToggle}>
        <span aria-hidden="true" className="learning-settings-switch-track"><span /></span>
        <span>{label}</span>
      </button>
      <p className="k-muted" id={id + "-hint"}>{hint}</p>
    </div>
  );
}

export function TeamDetailPage({ teamId, canManage = false }: { teamId: string; canManage?: boolean }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const [memberTab, setMemberTab] = useState<"learners" | "staff">("learners");
  const [settingPending, setSettingPending] = useState(false);
  const [settingNotice, setSettingNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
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
  const [inviteOpen, setInviteOpen] = useState(false);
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
          else { setTeamError(t("Deze klas is niet meer beschikbaar in je school.", "Bu sınıf artık okulunuzda kullanılamıyor.")); setTeam(null); }
        }
      }
      setTeamLoading(false);

      if (membersResult.status === "rejected") {
        setMembersError(failureMessage(membersResult.reason, language));
      } else {
        const body = await responseBody(membersResult.value);
        if (!membersResult.value.ok) setMembersError(membersResult.value.status >= 500
          ? t("Klaslidmaatschappen zijn tijdelijk niet beschikbaar. Probeer opnieuw.", "Sınıf üyelikleri geçici olarak kullanılamıyor. Tekrar deneyin.")
          : teamApiErrorMessage(membersResult.value.status, body, language));
        else {
          const loadedMembers = membersFromBody(body);
          if (loadedMembers) setMembers(loadedMembers);
          else setMembersError(t("De leden van de klas zijn tijdelijk niet beschikbaar. Probeer opnieuw.", "Sınıftaki üyeler geçici olarak kullanılamıyor. Tekrar deneyin."));
        }
      }
      setMembersLoading(false);

      if (employeesResult.status === "rejected") {
        setEmployeesError(t("De ledenlijst is onbereikbaar. Probeer het zo opnieuw.", "Üye listesine ulaşılamadı. Biraz sonra tekrar deneyin."));
      } else {
        const body = await responseBody(employeesResult.value);
        if (!employeesResult.value.ok) {
          setEmployeesError(employeesResult.value.status === 403
            ? t("Je mag de leden van deze school niet meer bekijken.", "Artık bu okulun üyelerini görüntüleme izniniz yok.")
            : t("De ledenlijst is tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Üye listesi geçici olarak kullanılamıyor. Biraz sonra tekrar deneyin."));
        } else {
          const loadedEmployees = employeesFromBody(body);
          if (loadedEmployees) setEmployees(loadedEmployees);
          else setEmployeesError(t("De ledenlijst is tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Üye listesi geçici olarak kullanılamıyor. Biraz sonra tekrar deneyin."));
        }
      }
      setEmployeesLoading(false);
    };
    void load().catch(() => {
      if (cancelled) return;
      setTeamError(t("Deze klas kon niet worden geladen. Probeer het zo opnieuw.", "Bu sınıf yüklenemedi. Biraz sonra tekrar deneyin."));
      setMembersError(t("De leden van de klas zijn tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Sınıftaki üyeler geçici olarak kullanılamıyor. Biraz sonra tekrar deneyin."));
      setEmployeesError(t("De ledenlijst is tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Üye listesi geçici olarak kullanılamıyor. Biraz sonra tekrar deneyin."));
      setTeamLoading(false);
      setMembersLoading(false);
      setEmployeesLoading(false);
    });
    return () => { cancelled = true; };
  }, [teamId, reloadVersion, language, t]);

  /** v1.4.21: viering, scorebord en archiveren van de klas (PATCH); de server controleert de rechten. */
  async function saveSetting(change: { playfulness?: "CALM" | "FESTIVE"; leaderboardEnabled?: boolean; archived?: boolean }) {
    if (settingPending) return;
    setSettingPending(true);
    setSettingNotice(null);
    try {
      const response = await tenantFetch(teamsEndpoint + "/" + encodeURIComponent(teamId), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      });
      const body = await responseBody(response);
      if (!response.ok) throw new ApiFailure(response.status, body);
      const saved = teamFromBody(body);
      if (!saved) throw new ApiFailure(503, null);
      setTeam(saved);
      if (change.archived !== undefined) {
        announceCourseBuilderToast(change.archived
          ? { title: t("Klas gearchiveerd", "Sınıf arşivlendi"), message: t(`“${saved.name}” staat nu onder Gearchiveerd.`, `“${saved.name}” artık Arşivlenmiş altında.`) }
          : { title: t("Klas teruggezet", "Sınıf geri alındı"), message: t(`“${saved.name}” staat weer bij de actieve klassen.`, `“${saved.name}” yeniden etkin sınıflarda.`) });
      } else {
        setSettingNotice({ ok: true, text: t("Opgeslagen.", "Kaydedildi.") });
      }
    } catch (error) {
      setSettingNotice({ ok: false, text: failureMessage(error, language) });
    } finally {
      setSettingPending(false);
    }
  }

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
      setAddError(t("Kies een actief lid van je school dat nog niet in deze klas zit.", "Henüz bu sınıfta yer almayan etkin bir üye seçin."));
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
      setMembers((current) => [...current, added].sort((left, right) => readName(left.employeeName, left.email).localeCompare(readName(right.employeeName, right.email)) || left.id.localeCompare(right.id)));
      closeAdd();
      announceCourseBuilderToast({ title: t("Lid toegevoegd aan klas", "Üye sınıfa eklendi"), message: t(`${readName(added.employeeName, added.email)} zit nu in deze klas.`, `${readName(added.employeeName, added.email)} artık bu sınıfta.`) });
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
      announceCourseBuilderToast({ title: t("Lid verwijderd uit klas", "Üye sınıftan kaldırıldı"), message: t(`${readName(removeTarget.employeeName, removeTarget.email)} blijft lid van je school en eventuele andere klassen.`, `${readName(removeTarget.employeeName, removeTarget.email)} okulunuzda ve varsa diğer sınıflarda üye olarak kalır.`) });
      setRemoveTarget(null);
    } catch (error) {
      setRemoveError(failureMessage(error, language));
    } finally {
      setRemovePending(false);
    }
  }

  if (teamLoading) return <div className="admin-page team-detail-page k-admin-page"><p className="team-state" role="status">{t("Klas laden…", "Sınıf yükleniyor…")}</p></div>;
  if (teamError || !team) {
    return (
      <div className="admin-page team-detail-page k-admin-page">
        <KCrumbs label={t("Kruimelpad", "Gezinti yolu")} items={[{ href: "/admin/teams", label: t("Klassen", "Sınıflar") }]} />
        <KStateCard illustration="not-found" headingLevel={1} title={t("Klas niet beschikbaar", "Sınıf kullanılamıyor")} className="team-error-panel" role="alert"
          text={teamError ?? t("Deze klas is niet meer beschikbaar in je school.", "Bu sınıf artık okulunuzda kullanılamıyor.")}
          action={<button className="secondary-action" type="button" onClick={retryLoad}>{t("Probeer opnieuw", "Tekrar dene")}</button>} />
      </div>
    );
  }

  const learners = members.filter((member) => (member.role ?? "MEMBER") === "MEMBER");
  const staff = members.filter((member) => member.role !== undefined && member.role !== "MEMBER");
  const shown = memberTab === "learners" ? learners : staff;
  const addDisabled = team.archived === true || membersLoading || Boolean(membersError) || employeesLoading || Boolean(employeesError);
  const festive = team.playfulness === "FESTIVE";
  const leaderboardOn = team.leaderboardEnabled !== false;
  const subtitle = [
    t(`${interfaceNumber(language).format(learners.length)} ${learners.length === 1 ? "leerling" : "leerlingen"}`, `${interfaceNumber(language).format(learners.length)} öğrenci`),
    staff.length > 0 ? t(`leraar ${staff.map((member) => readName(member.employeeName, member.email)).join(", ")}`, `öğretmen ${staff.map((member) => readName(member.employeeName, member.email)).join(", ")}`) : null,
  ].filter(Boolean).join(" · ");

  return (
    <div className="admin-page team-detail-page k-admin-page">
      <KCrumbs label={t("Kruimelpad", "Gezinti yolu")} items={[{ href: "/admin/teams", label: t("Klassen", "Sınıflar") }, { label: team.name }]} />
      <KPageHeader title={team.name} eyebrow={t("Klas", "Sınıf")}
        description={membersLoading || membersError ? team.description : [team.description, subtitle].filter(Boolean).join(" · ")}
        actions={<>
          <button className="secondary-action ui-action-with-icon" type="button" onClick={() => setInviteOpen(true)} disabled={team.archived === true || membersLoading || learners.length === 0}><UiIcon name="mail" />{t("Klas uitnodigen", "Sınıfı davet et")}</button>
          {canManage ? <button className="secondary-action ui-action-with-icon" type="button" onClick={openAdd} disabled={addDisabled}><UiIcon name="plus" />{t("Lid toevoegen", "Üye ekle")}</button> : null}
        </>} />

      {team.archived ? (
        <div className="k-notice" role="status">
          <UiIcon name="archive" />
          <p>{t("Deze klas is gearchiveerd. Je kunt geen leerlingen of lessen meer toevoegen; alles wat er al was, blijft bewaard.", "Bu sınıf arşivlendi. Artık öğrenci veya ders ekleyemezsiniz; mevcut her şey korunur.")}</p>
          <button className="secondary-action" type="button" disabled={settingPending} onClick={() => void saveSetting({ archived: false })}>{t("Terugzetten", "Geri al")}</button>
        </div>
      ) : null}

      <div className="team-detail-grid">
        <section className="team-members-panel" aria-labelledby="team-members-heading">
          <h2 id="team-members-heading" className="k-visually-hidden">{t("Leerlingen en leraren", "Öğrenciler ve öğretmenler")}</h2>
          <KFilterBar label={t("Toon in de klas", "Sınıfta göster")} value={memberTab} onChange={(value) => setMemberTab(value === "staff" ? "staff" : "learners")}
            options={[
              { value: "learners", label: t("Leerlingen", "Öğrenciler"), count: membersLoading || membersError ? undefined : learners.length },
              { value: "staff", label: t("Leraren", "Öğretmenler"), count: membersLoading || membersError ? undefined : staff.length },
            ]} />

          {membersLoading ? <p className="team-state" role="status">{t("Leden van de klas laden…", "Sınıftaki üyeler yükleniyor…")}</p> : null}
          {!membersLoading && membersError ? (
            <section className="team-error-panel k-inline-error" role="alert">
              <p>{membersError}</p>
              <button className="secondary-action" type="button" onClick={retryLoad}>{t("Probeer opnieuw", "Tekrar dene")}</button>
            </section>
          ) : null}
          {!membersLoading && !membersError && members.length === 0 ? <p className="employee-state" role="status">{t("Deze klas heeft nog geen leerlingen of leraren.", "Bu sınıfta henüz öğrenci veya öğretmen yok.")}</p> : null}
          {!membersLoading && !membersError && members.length > 0 && shown.length === 0 ? (
            <p className="employee-state" role="status">{memberTab === "learners" ? t("Deze klas heeft nog geen leerlingen.", "Bu sınıfta henüz öğrenci yok.") : t("Deze klas heeft nog geen leraar. Voeg een leraar toe met Lid toevoegen.", "Bu sınıfta henüz öğretmen yok. Üye ekle ile bir öğretmen ekleyin.")}</p>
          ) : null}
          {!membersLoading && !membersError && shown.length > 0 ? (
            <ul className="team-member-list" aria-label={memberTab === "learners" ? t("Leerlingen van de klas", "Sınıfın öğrencileri") : t("Leraren van de klas", "Sınıfın öğretmenleri")}>
              {shown.map((member) => {
                const name = readName(member.employeeName, member.email);
                return (
                  <li key={member.id} className="team-member-card">
                    <KAvatar name={name} />
                    <span className="k-person-cell-text">
                      {canManage || (member.role ?? "MEMBER") === "MEMBER"
                        ? <Link className="k-person-cell-name" href={"/admin/employees/" + encodeURIComponent(member.id)}>{name}</Link>
                        : <span className="k-person-cell-name">{name}</span>}
                      <span className="k-person-cell-meta">{member.role && member.role !== "MEMBER" ? `${organizationRoleLabel(member.role, language)} · ${member.email}` : member.email}</span>
                    </span>
                    <KStatusText status="done">{t("Actief", "Etkin")}</KStatusText>
                    {canManage ? <KMoreMenu label={t(`Meer acties voor ${name}`, `${name} için daha fazla işlem`)}
                      danger={<button type="button" onClick={() => { setRemoveError(null); setRemoveTarget(member); }}><UiIcon name="close" />{t("Uit klas halen…", "Sınıftan çıkar…")}</button>}>
                      <Link href={"/admin/employees/" + encodeURIComponent(member.id)}><UiIcon name="person" />{t("Profiel bekijken", "Profili görüntüle")}</Link>
                    </KMoreMenu> : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {members.length >= TEAM_MEMBER_LIST_LIMIT ? <p className="k-list-note">{t(`Er worden maximaal ${TEAM_MEMBER_LIST_LIMIT} leerlingen en leraren getoond.`, `En fazla ${TEAM_MEMBER_LIST_LIMIT} öğrenci ve öğretmen gösterilir.`)}</p> : null}
          {canManage && employeesError ? (
            <div className="team-inline-warning" role="status">
              <span>{employeesError}</span>
              <button className="secondary-action" type="button" onClick={retryLoad}>{t("Ledenlijst opnieuw laden", "Üye listesini yeniden yükle")}</button>
            </div>
          ) : null}
        </section>

        <section className="k-card team-settings-card" aria-labelledby="team-settings-heading">
          <h2 id="team-settings-heading">{t("Instellingen van de klas", "Sınıf ayarları")}</h2>
          <TeamSwitch id="team-festive" label={t("Feest bij een beloning", "Ödülde şenlik")} checked={festive} disabled={settingPending || team.archived === true}
            hint={t("Standaard voor de klas. Een leerling kan zelf kiezen voor rustig.", "Sınıfın varsayılanı. Öğrenci kendisi sakin seçebilir.")}
            onToggle={() => void saveSetting({ playfulness: festive ? "CALM" : "FESTIVE" })} />
          <TeamSwitch id="team-leaderboard" label={t("Scorebord voor deze klas", "Bu sınıf için liderlik tablosu")} checked={leaderboardOn} disabled={settingPending || team.archived === true}
            hint={t("Leerlingen zien alleen hun eigen klas. De school kan het scorebord ook overal uitzetten.", "Öğrenciler yalnızca kendi sınıflarını görür. Okul liderlik tablosunu her yerde de kapatabilir.")}
            onToggle={() => void saveSetting({ leaderboardEnabled: !leaderboardOn })} />
          {settingNotice ? <p className={settingNotice.ok ? "learning-settings-notice" : "error-message"} role={settingNotice.ok ? "status" : "alert"}>{settingNotice.text}</p> : null}
          {canManage && !team.archived ? (
            <div className="team-settings-danger">
              <button className="destructive-action ui-action-with-icon" type="button" onClick={() => setArchiveOpen(true)}><UiIcon name="archive" />{t("Klas archiveren…", "Sınıfı arşivle…")}</button>
              <p className="k-muted">{t("Archiveren haalt de klas uit de lijsten. Lessen, aanwezigheid en XP blijven bewaard.", "Arşivlemek sınıfı listelerden kaldırır. Dersler, yoklama ve XP korunur.")}</p>
            </div>
          ) : null}
        </section>
      </div>

      <TeamInviteDialog open={inviteOpen} teamId={teamId} teamName={team.name} names={new Map(learners.map((member) => [member.id, readName(member.employeeName, member.email)]))} onClose={() => setInviteOpen(false)} />

      <CourseBuilderDialog
        open={archiveOpen}
        title={t("Klas archiveren?", "Sınıf arşivlensin mi?")}
        description={t("De klas verdwijnt uit de lijsten, het klasboek en het scorebord. Lessen, aanwezigheid, de indeling en XP blijven bewaard en je kunt de klas altijd terugzetten.", "Sınıf listelerden, sınıf defterinden ve liderlik tablosundan kalkar. Dersler, yoklama, sınıf listesi ve XP korunur; sınıfı her zaman geri alabilirsiniz.")}
        size="confirmation"
        pending={settingPending}
        onClose={() => { if (!settingPending) setArchiveOpen(false); }}
      >
        <div className="team-confirmation">
          <p>{t(`Wil je “${team.name}” archiveren?`, `“${team.name}” arşivlensin mi?`)}</p>
          <div className="form-actions">
            <button className="secondary-action" type="button" disabled={settingPending} onClick={() => setArchiveOpen(false)}>{t("Annuleren", "İptal")}</button>
            <button className="primary-action ui-action-with-icon" type="button" disabled={settingPending} onClick={() => void saveSetting({ archived: true }).then(() => setArchiveOpen(false))}><UiIcon name="archive" />{settingPending ? t("Archiveren…", "Arşivleniyor…") : t("Klas archiveren", "Sınıfı arşivle")}</button>
          </div>
        </div>
      </CourseBuilderDialog>

      <CourseBuilderDialog

        open={addOpen}
        title={t("Lid aan klas toevoegen", "Sınıfa üye ekle")}
        description={t("Kies een actief lid: een leerling of een leraar. Een lid kan in meer klassen zitten.", "Etkin bir üye seçin: öğrenci veya öğretmen. Bir üye birden fazla sınıfta olabilir.")}
        dirty={Boolean(employeeId)}
        pending={addPending}
        onClose={closeAdd}
      >
        {(requestClose) => <form className="employee-form team-form" onSubmit={submitAdd} noValidate>
          {employeesError ? <p className="team-form-error" role="alert">{employeesError}</p> : null}
          <div className="form-field">
            <label htmlFor="team-employee-search">{t("Zoek in de hele school", "Tüm okulda ara")}</label>
            <input id="team-employee-search" type="search" value={employeeSearch} onChange={(event) => { setEmployeeSearch(event.currentTarget.value); setEmployeeId(""); }} placeholder={t("Naam of e-mailadres", "Ad veya e-posta")} />
          </div>
          <div className="form-field">
            <label id="team-employee-select-label" htmlFor="team-employee-select">{t("Actief lid", "Etkin üye")}</label>
            <CourseBuilderSelect id="team-employee-select" labelId="team-employee-select-label"
              name="employee" value={employeeId} disabled={addPending || employeesLoading || Boolean(employeesError)}
              options={[
                { value: "", label: t("Kies een lid", "Üye seçin") },
                ...addableEmployees.slice(0, pickerLimit).map((employee) => {
                  const name = readName(employee.name, employee.email);
                  return { value: employee.id, label: name === employee.email ? name : `${name} — ${employee.email}` };
                }),
              ]} onValueChange={setEmployeeId} />
            {!employeesLoading && !employeesError && addableEmployees.length > pickerLimit ? <p className="field-hint">{t(`De keuzelijst toont de eerste ${pickerLimit} van ${interfaceNumber(language).format(addableEmployees.length)}. Typ een naam om verder te zoeken.`, `Listede ${interfaceNumber(language).format(addableEmployees.length)} kişiden ilk ${pickerLimit} gösteriliyor. Aramak için bir ad yaz.`)}</p> : null}
            {!employeesLoading && !employeesError && addableEmployees.length === 0 ? <p className="field-hint">{t("Er zijn geen actieve leden in deze lijst die je kunt toevoegen.", "Bu listede ekleyebileceğiniz etkin üye yok.")}</p> : null}
          </div>
          {addError ? <p className="team-form-error" role="alert">{addError}</p> : null}
          <div className="form-actions">
            <button className="secondary-action" type="button" disabled={addPending} onClick={requestClose}>{t("Annuleren", "İptal")}</button>
            <button className="primary-action ui-action-with-icon" type="submit" disabled={addPending || employeesLoading || Boolean(employeesError)}><UiIcon name="plus" />{addPending ? t("Toevoegen…", "Ekleniyor…") : t("Aan klas toevoegen", "Sınıfa ekle")}</button>
          </div>
        </form>}
      </CourseBuilderDialog>

      <CourseBuilderDialog

        open={removeTarget !== null}
        title={t("Lid uit klas verwijderen?", "Üye sınıftan kaldırılsın mı?")}
        description={t("Het lid blijft in je school. Alleen de plaats in deze klas vervalt.", "Üye okulunuzda kalır. Yalnızca bu sınıftaki yeri kaldırılır.")}
        size="confirmation"
        pending={removePending}
        onClose={() => { if (!removePending) { setRemoveTarget(null); setRemoveError(null); } }}
      >
        <div className="team-confirmation">
          {removeTarget ? <p>{t(`Wil je ${readName(removeTarget.employeeName, removeTarget.email)} uit “${team.name}” verwijderen?`, `${readName(removeTarget.employeeName, removeTarget.email)} “${team.name}” sınıfından kaldırılsın mı?`)}</p> : null}
          {removeError ? <p className="team-form-error" role="alert">{removeError}</p> : null}
          <div className="form-actions">
            <button className="secondary-action" type="button" disabled={removePending} onClick={() => setRemoveTarget(null)}>{t("Annuleren", "İptal")}</button>
            <button className="destructive-action" type="button" disabled={removePending} onClick={() => void confirmRemove()}>{removePending ? t("Verwijderen…", "Kaldırılıyor…") : t("Uit klas verwijderen", "Sınıftan kaldır")}</button>
          </div>
        </div>
      </CourseBuilderDialog>
      <CourseBuilderToastRegion />
    </div>
  );
}
