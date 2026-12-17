"use client";

import { StatusBadge } from "@/components/status-badge";
import { PageHeader } from "@/components/page-header";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { CourseBuilderDialog } from "@/components/course-builder-dialog";
import { useInterfaceLanguage } from "@/components/interface-language";
import { interfaceText } from "@/lib/interface-language";
import type { OrganizationRole } from "@/generated/prisma/enums";
import { saveOrganization, selectOrganization } from "./actions";

type Row = {
  id: string;
  name: string;
  selected: boolean;
  archived: boolean;
  inactive: boolean;
  /** LMS-164 (#194): module Klasboek (alleen de platformbeheerder schakelt). */
  classbookEnabled: boolean;
  role?: OrganizationRole;
  canRename: boolean;
};

type DialogAction = { operation: "create" } | { operation: "rename" | "archive" | "restore" | "deactivate" | "reactivate" | "enable_classbook" | "disable_classbook"; row: Row };
type Result = Awaited<ReturnType<typeof saveOrganization>>;

const iconPaths = {
  manage: "M13 5h6v6m0-6-9 9m7-1v6H5V7h6",
  archive: "M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5",
  restore: "M5 11a7 7 0 1 1 2 6m-2-6V6m0 5h5m2-3v4l2 2",
};

const sharedIcons = { rename: "pencil", deactivate: "pause", reactivate: "play", classbook: "book" } satisfies Record<string, UiIconName>;
type ActionIcon = keyof typeof iconPaths | keyof typeof sharedIcons;

function OrganizationAction({ label, icon, onClick, href }: {
  label: string;
  icon: ActionIcon;
  onClick?(): void;
  href?: string;
}) {
  const attributes = {
    "aria-label": label,
    title: label,
    className: `organization-action organization-action--${icon}`,
  };
  const pictogram = icon === "rename" || icon === "deactivate" || icon === "reactivate" || icon === "classbook"
    ? <UiIcon name={sharedIcons[icon]} /> : (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={iconPaths[icon]} />
    </svg>
  );
  if (href) return <a {...attributes} href={href}>{pictogram}</a>;
  return <button {...attributes} type={onClick ? "button" : "submit"} onClick={onClick}>{pictogram}</button>;
}

function OrganizationRows({ rows, headingId, renderActions }: {
  rows: Row[];
  headingId: string;
  renderActions(row: Row): ReactNode;
}) {
  const t = interfaceText(useInterfaceLanguage());
  return (
    <div className="organization-table-frame">
      <table className="organization-table tile-table" role="table" aria-labelledby={headingId}>
        <thead>
          <tr role="row">
            <th scope="col">{t("School", "Okul")}</th>
            <th scope="col">{t("Status", "Durum")}</th>
            <th scope="col">{t("Acties", "İşlemler")}</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => {
            const tone = row.archived ? "negative" : row.inactive ? "neutral" : "positive";
            const status = row.archived ? t("Verwijderd", "Kaldırıldı")
              : row.inactive ? t("Inactief", "Etkin değil") : row.selected
              ? t("Huidige school", "Mevcut okul") : t("Actief", "Etkin");
            return (
              <tr key={row.id} role="row">
                <th scope="row" role="rowheader">
                  <span>{row.name}</span>
                  <div className="organization-status--compact"><StatusBadge tone={tone}>{status}</StatusBadge></div>
                </th>
                <td role="cell">
                  <StatusBadge tone={tone}>{status}</StatusBadge>
                  {row.classbookEnabled && <> <StatusBadge tone="info">{t("Klasboek", "Sınıf defteri")}</StatusBadge></>}
                </td>
                <td role="cell"><div className="organization-actions">{renderActions(row)}</div></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function OrganizationTable({ organizations, platformAdmin, selectionForbidden }: {
  organizations: Row[];
  platformAdmin: boolean;
  selectionForbidden: boolean;
}) {
  const t = interfaceText(useInterfaceLanguage());
  const activeHeading = useRef<HTMLHeadingElement>(null);
  const [dialog, setDialog] = useState<DialogAction | null>(null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Result | null>(null);
  const [formError, setFormError] = useState<Result | null>(null);
  const active = organizations.filter((row) => !row.archived && !row.inactive);
  const inactive = organizations.filter((row) => !row.archived && row.inactive);
  const archived = organizations.filter((row) => row.archived);
  const notices: Record<Result, string> = {
    created: t("School aangemaakt.", "Okul oluşturuldu."),
    renamed: t("Schoolnaam opgeslagen.", "Okul adı kaydedildi."),
    archived: t("School verwijderd. Je kunt ze herstellen.", "Okul kaldırıldı. Geri yükleyebilirsiniz."),
    deactivated: t("School inactief gezet.", "Okul devre dışı bırakıldı."),
    reactivated: t("School opnieuw actief.", "Okul yeniden etkinleştirildi."),
    restored: t("School hersteld.", "Okul geri yüklendi."),
    classbook_enabled: t("Klasboek aangezet.", "Sınıf defteri açıldı."),
    classbook_disabled: t("Klasboek uitgezet.", "Sınıf defteri kapatıldı."),
    invalid: t("Gebruik een naam van 2 tot 120 tekens.", "2 ile 120 karakter arasında bir ad kullanın."),
    invalid_confirmation: t("Typ de huidige schoolnaam exact over.", "Okulun mevcut adını aynen yazın."),
    forbidden: t("Je hebt geen toegang tot deze actie.", "Bu işlemi yapma yetkiniz yok."),
    unavailable: t("De wijziging kon niet worden opgeslagen. Probeer opnieuw.", "Değişiklik kaydedilemedi. Tekrar deneyin."),
    unauthenticated: t("Meld opnieuw aan om verder te gaan.", "Devam etmek için yeniden oturum açın."),
  };
  const operations = {
    create: [t("School aanmaken", "Okul oluştur"), t("Aanmaken", "Oluştur")],
    rename: [t("Naam wijzigen", "Adı değiştir"), t("Naam opslaan", "Adı kaydet")],
    archive: [t("School verwijderen", "Okulu kaldır"), t("Verwijderen bevestigen", "Kaldırmayı onayla")],
    deactivate: [t("School inactief zetten", "Okulu devre dışı bırak"), t("Inactief zetten", "Devre dışı bırak")],
    reactivate: [t("School heractiveren", "Okulu yeniden etkinleştir"), t("Heractiveren", "Yeniden etkinleştir")],
    restore: [t("School herstellen", "Okulu geri yükle"), t("Herstellen", "Geri yükle")],
    enable_classbook: [t("Klasboek aanzetten", "Sınıf defterini aç"), t("Aanzetten", "Aç")],
    disable_classbook: [t("Klasboek uitzetten", "Sınıf defterini kapat"), t("Uitzetten", "Kapat")],
  };
  const initialName = dialog?.operation === "rename" ? dialog.row.name : "";

  function openDialog(action: DialogAction) {
    setName(action.operation === "rename" ? action.row.name : "");
    setFormError(null);
    setNotice(null);
    setDialog(action);
  }

  function rowActions(row: Row) {
    const statusAction = row.inactive ? "reactivate" : "deactivate";
    return (
      <>
        {row.canRename && <OrganizationAction icon="rename" label={`${operations.rename[0]}: ${row.name}`}
          onClick={() => openDialog({ operation: "rename", row })} />}
        {platformAdmin && <OrganizationAction icon={statusAction} label={`${operations[statusAction][0]}: ${row.name}`}
          onClick={() => openDialog({ operation: statusAction, row })} />}
        {platformAdmin && <OrganizationAction icon="classbook"
          label={`${operations[row.classbookEnabled ? "disable_classbook" : "enable_classbook"][0]}: ${row.name}`}
          onClick={() => openDialog({ operation: row.classbookEnabled ? "disable_classbook" : "enable_classbook", row })} />}
        {platformAdmin && <OrganizationAction icon="archive" label={`${operations.archive[0]}: ${row.name}`}
          onClick={() => openDialog({ operation: "archive", row })} />}
      </>
    );
  }

  function openAndRowActions(row: Row) {
    const manageLabel = `${row.role === "MEMBER" ? t("Selecteren", "Seç") : t("Beheren", "Yönet")}: ${row.name}`;
    return (
      <>
        {row.role && (row.selected ? (
          <OrganizationAction icon="manage" label={manageLabel} href={row.role === "MEMBER" ? "/learn" : "/admin"} />
        ) : (
          <form action={selectOrganization}>
            <input type="hidden" name="organizationId" value={row.id} />
            <OrganizationAction icon="manage" label={manageLabel} />
          </form>
        ))}
        {rowActions(row)}
      </>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setFormError(null);
    try {
      const result = await saveOrganization(form);
      if (result === "created" || result === "renamed" || result === "archived" || result === "restored" ||
          result === "deactivated" || result === "reactivated" || result === "classbook_enabled" || result === "classbook_disabled") {
        setDialog(null);
        setNotice(result);
        if (result !== "created" && result !== "renamed") {
          requestAnimationFrame(() => activeHeading.current?.focus());
        }
      } else {
        setFormError(result);
      }
    } catch {
      setFormError("unavailable");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <PageHeader title={t("Scholen", "Okullar")} eyebrow={t("Platform", "Platform")} />
      {notice ? <p role="status">{notices[notice]}</p> : selectionForbidden && <p role="alert" className="field-error">{notices.forbidden}</p>}
      <section aria-labelledby="active-organizations">
        <div className="organization-table-heading">
          <h2 id="active-organizations" tabIndex={-1} ref={activeHeading}>{t("Actieve scholen", "Etkin okullar")}</h2>
          {platformAdmin && <button className="primary-action ui-action-with-icon" type="button"
            aria-label={operations.create[0]} onClick={() => openDialog({ operation: "create" })}>
            <UiIcon name="plus" />{operations.create[1]}
          </button>}
        </div>
        {active.length ? (
          <OrganizationRows rows={active} headingId="active-organizations" renderActions={openAndRowActions} />
        ) : <p>{t("Er zijn geen actieve scholen beschikbaar.", "Kullanılabilir etkin okul yok.")}</p>}
      </section>
      {platformAdmin && inactive.length > 0 && (
        <section aria-labelledby="inactive-organizations">
          <h2 id="inactive-organizations">{t("Inactieve scholen", "Etkin olmayan okullar")}</h2>
          <OrganizationRows rows={inactive} headingId="inactive-organizations" renderActions={openAndRowActions} />
        </section>
      )}
      {platformAdmin && archived.length > 0 && (
        <section aria-labelledby="archived-organizations">
          <h2 id="archived-organizations">{t("Verwijderde scholen", "Kaldırılan okullar")}</h2>
          <OrganizationRows rows={archived} headingId="archived-organizations" renderActions={(row) => (
            <OrganizationAction icon="restore" label={`${operations.restore[0]}: ${row.name}`}
              onClick={() => openDialog({ operation: "restore", row })} />
          )} />
        </section>
      )}
      {dialog && (
        <CourseBuilderDialog open title={operations[dialog.operation][0]} pending={pending}
          dirty={(dialog.operation === "create" || dialog.operation === "rename") && name !== initialName}
          size={dialog.operation === "create" || dialog.operation === "rename" ? "standard" : "confirmation"}
          description={"row" in dialog ? dialog.row.name : undefined}
          onClose={() => setDialog(null)}>
          {(close) => (
            <form className="course-form" onSubmit={submit}>
              <input type="hidden" name="operation" value={dialog.operation} />
              {"row" in dialog && <input type="hidden" name="organizationId" value={dialog.row.id} />}
              {dialog.operation === "archive" && <p>{t("Gebruikers verliezen toegang totdat je de school herstelt.", "Okul geri yüklenene kadar kullanıcılar erişimi kaybeder.")}</p>}
              {dialog.operation === "enable_classbook" && <p>{t("Leraren, schoolbeheerders en de directeur krijgen het menu Klasboek; leerlingen en ouders zien het weekoverzicht. Het klasboek is een aparte, betaalde module.", "Öğretmenler, okul yöneticileri ve müdür Sınıf defteri menüsünü görür; öğrenciler ve veliler haftalık özeti görür. Sınıf defteri ayrı, ücretli bir modüldür.")}</p>}
              {dialog.operation === "disable_classbook" && <p>{t("Het menu en het weekoverzicht verdwijnen. Lessen en aanwezigheid blijven bewaard en komen terug als je het klasboek weer aanzet.", "Menü ve haftalık özet kaybolur. Dersler ve yoklamalar saklanır; sınıf defterini yeniden açtığınızda geri gelir.")}</p>}
              {dialog.operation === "deactivate" && <p>{t("Leden verliezen tijdelijk toegang. Cursussen, leden en voortgang blijven bewaard.", "Üyeler geçici olarak erişimi kaybeder. Kurslar, üyeler ve ilerleme korunur.")}</p>}
              {(dialog.operation === "create" || dialog.operation === "rename" || dialog.operation === "archive") && (
                <label className="form-field">
                  {dialog.operation === "archive"
                    ? t("Typ de schoolnaam ter bevestiging", "Onaylamak için okulun adını yazın")
                    : t("Schoolnaam", "Okul adı")}
                  <input name="name" value={name} onChange={(event) => setName(event.currentTarget.value)}
                    required minLength={dialog.operation === "archive" ? undefined : 2}
                    maxLength={240} autoComplete="off" disabled={pending} />
                </label>
              )}
              {formError && <p role="alert" className="field-error">{notices[formError]}</p>}
              <div className="form-actions">
                <button className="secondary-action" type="button" onClick={close} disabled={pending}>{t("Annuleren", "İptal")}</button>
                <button className={dialog.operation === "archive" ? "destructive-action" : "primary-action ui-action-with-icon"} type="submit" disabled={pending}>
                  {dialog.operation === "create" && <UiIcon name="plus" />}
                  {dialog.operation === "rename" && <UiIcon name="pencil" />}
                  {operations[dialog.operation][1]}
                </button>
              </div>
            </form>
          )}
        </CourseBuilderDialog>
      )}
    </>
  );
}
