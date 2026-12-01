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
  role?: OrganizationRole;
  canRename: boolean;
};

type DialogAction = { operation: "create" } | { operation: "rename" | "archive" | "restore" | "deactivate" | "reactivate"; row: Row };
type Result = Awaited<ReturnType<typeof saveOrganization>>;

const iconPaths = {
  manage: "M13 5h6v6m0-6-9 9m7-1v6H5V7h6",
  archive: "M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5",
  restore: "M5 11a7 7 0 1 1 2 6m-2-6V6m0 5h5m2-3v4l2 2",
};

const sharedIcons = { rename: "pencil", deactivate: "pause", reactivate: "play" } satisfies Record<string, UiIconName>;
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
  const pictogram = icon === "rename" || icon === "deactivate" || icon === "reactivate"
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
            <th scope="col">{t("Organisatie", "Kuruluş")}</th>
            <th scope="col">{t("Status", "Durum")}</th>
            <th scope="col">{t("Acties", "İşlemler")}</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => {
            const tone = row.archived ? "negative" : row.inactive ? "neutral" : "positive";
            const status = row.archived ? t("Verwijderd", "Kaldırıldı")
              : row.inactive ? t("Inactief", "Etkin değil") : row.selected
              ? t("Huidige organisatie", "Mevcut kuruluş") : t("Actief", "Etkin");
            return (
              <tr key={row.id} role="row">
                <th scope="row" role="rowheader">
                  <span>{row.name}</span>
                  <div className="organization-status--compact"><StatusBadge tone={tone}>{status}</StatusBadge></div>
                </th>
                <td role="cell"><StatusBadge tone={tone}>{status}</StatusBadge></td>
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
    created: t("Organisatie aangemaakt.", "Kuruluş oluşturuldu."),
    renamed: t("Organisatienaam opgeslagen.", "Kuruluş adı kaydedildi."),
    archived: t("Organisatie verwijderd. Je kunt ze herstellen.", "Kuruluş kaldırıldı. Geri yükleyebilirsiniz."),
    deactivated: t("Organisatie inactief gezet.", "Kuruluş devre dışı bırakıldı."),
    reactivated: t("Organisatie opnieuw actief.", "Kuruluş yeniden etkinleştirildi."),
    restored: t("Organisatie hersteld.", "Kuruluş geri yüklendi."),
    invalid: t("Gebruik een naam van 2 tot 120 tekens.", "2 ile 120 karakter arasında bir ad kullanın."),
    invalid_confirmation: t("Typ de huidige organisatienaam exact over.", "Kuruluşun mevcut adını aynen yazın."),
    forbidden: t("Je hebt geen toegang tot deze actie.", "Bu işlemi yapma yetkiniz yok."),
    unavailable: t("De wijziging kon niet worden opgeslagen. Probeer opnieuw.", "Değişiklik kaydedilemedi. Tekrar deneyin."),
    unauthenticated: t("Meld opnieuw aan om verder te gaan.", "Devam etmek için yeniden oturum açın."),
  };
  const operations = {
    create: [t("Organisatie aanmaken", "Kuruluş oluştur"), t("Aanmaken", "Oluştur")],
    rename: [t("Naam wijzigen", "Adı değiştir"), t("Naam opslaan", "Adı kaydet")],
    archive: [t("Organisatie verwijderen", "Kuruluşu kaldır"), t("Verwijderen bevestigen", "Kaldırmayı onayla")],
    deactivate: [t("Organisatie inactief zetten", "Kuruluşu devre dışı bırak"), t("Inactief zetten", "Devre dışı bırak")],
    reactivate: [t("Organisatie heractiveren", "Kuruluşu yeniden etkinleştir"), t("Heractiveren", "Yeniden etkinleştir")],
    restore: [t("Organisatie herstellen", "Kuruluşu geri yükle"), t("Herstellen", "Geri yükle")],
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
        {platformAdmin && <OrganizationAction icon="archive" label={`${operations.archive[0]}: ${row.name}`}
          onClick={() => openDialog({ operation: "archive", row })} />}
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
          result === "deactivated" || result === "reactivated") {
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
      <PageHeader title={t("Organisaties", "Kuruluşlar")} eyebrow={t("Werkruimtes", "Çalışma alanları")} />
      {notice ? <p role="status">{notices[notice]}</p> : selectionForbidden && <p role="alert" className="field-error">{notices.forbidden}</p>}
      <section aria-labelledby="active-organizations">
        <div className="organization-table-heading">
          <h2 id="active-organizations" tabIndex={-1} ref={activeHeading}>{t("Actieve organisaties", "Etkin kuruluşlar")}</h2>
          {platformAdmin && <button className="primary-action ui-action-with-icon" type="button"
            aria-label={operations.create[0]} onClick={() => openDialog({ operation: "create" })}>
            <UiIcon name="plus" />{operations.create[1]}
          </button>}
        </div>
        {active.length ? (
          <OrganizationRows rows={active} headingId="active-organizations" renderActions={(row) => {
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
          }} />
        ) : <p>{t("Er zijn geen actieve organisaties beschikbaar.", "Kullanılabilir etkin kuruluş yok.")}</p>}
      </section>
      {platformAdmin && inactive.length > 0 && (
        <section aria-labelledby="inactive-organizations">
          <h2 id="inactive-organizations">{t("Inactieve organisaties", "Etkin olmayan kuruluşlar")}</h2>
          <OrganizationRows rows={inactive} headingId="inactive-organizations" renderActions={rowActions} />
        </section>
      )}
      {platformAdmin && archived.length > 0 && (
        <section aria-labelledby="archived-organizations">
          <h2 id="archived-organizations">{t("Verwijderde organisaties", "Kaldırılan kuruluşlar")}</h2>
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
              {dialog.operation === "archive" && <p>{t("Leden verliezen toegang totdat je de organisatie herstelt.", "Kuruluş geri yüklenene kadar üyeler erişimi kaybeder.")}</p>}
              {dialog.operation === "deactivate" && <p>{t("Leden verliezen tijdelijk toegang. Cursussen, leden en voortgang blijven bewaard.", "Üyeler geçici olarak erişimi kaybeder. Kurslar, üyeler ve ilerleme korunur.")}</p>}
              {(dialog.operation === "create" || dialog.operation === "rename" || dialog.operation === "archive") && (
                <label className="form-field">
                  {dialog.operation === "archive"
                    ? t("Typ de organisatienaam ter bevestiging", "Onaylamak için kuruluşun adını yazın")
                    : t("Organisatienaam", "Kuruluş adı")}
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
