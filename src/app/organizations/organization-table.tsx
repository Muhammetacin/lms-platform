"use client";

import { KAvatar, KDataList, KPageHeader, KStatusText } from "@/components/kademe-ui";
import { KMoreMenu } from "@/components/kademe-more-menu";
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
  /** v2.0.35: tweestapslogin verplicht voor directeur en schoolbeheerder (alleen de platformbeheerder schakelt). */
  twoFactorRequired: boolean;
  /** v1.4.31 (#216): tellers en directeur in de lijst. */
  classCount: number;
  learnerCount: number;
  directorName: string | null;
  role?: OrganizationRole;
  canRename: boolean;
};

type DialogAction = { operation: "create" } | { operation: "rename" | "archive" | "restore" | "wipe" | "deactivate" | "reactivate" | "enable_classbook" | "disable_classbook" | "enable_two_factor" | "disable_two_factor"; row: Row };
type Result = Awaited<ReturnType<typeof saveOrganization>>;

/** Een actie in het meer-menu: icoon + zichtbare tekst; de toegankelijke naam noemt ook de school. */
function MenuAction({ label, text, icon, onClick }: { label: string; text: string; icon: UiIconName; onClick(): void }) {
  return <button type="button" aria-label={label} onClick={onClick}><UiIcon name={icon} />{text}</button>;
}

function OrganizationRows({ rows, caption, renderActions }: {
  rows: Row[];
  caption: string;
  renderActions(row: Row): ReactNode;
}) {
  const t = interfaceText(useInterfaceLanguage());
  return (
    <KDataList caption={caption} columns={[
      { key: "school", label: t("School", "Okul") },
      { key: "status", label: t("Status", "Durum") },
      { key: "classes", label: t("Klassen", "Sınıflar") },
      { key: "learners", label: t("Leerlingen", "Öğrenciler") },
      { key: "actions", label: t("Acties", "İşlemler"), hideLabelOnPhone: true },
    ]} rows={rows.map((row) => ({
      key: row.id,
      cells: {
        school: (
          <div className="organization-name">
            <KAvatar name={row.name} shape="tile" />
            <div>
              <span className="organization-title">{row.name}</span>
              <span className="organization-sub">
                {row.directorName ? t(`Directeur: ${row.directorName}`, `Müdür: ${row.directorName}`) : t("Nog geen directeur", "Henüz müdür yok")}
              </span>
              {(row.selected || row.classbookEnabled || row.twoFactorRequired) && (
                <span className="organization-chips">
                  {row.selected && <span className="k-chip">{t("Huidige school", "Mevcut okul")}</span>}
                  {row.classbookEnabled && <span className="k-chip"><UiIcon name="book" />{t("Klasboek", "Sınıf defteri")}</span>}
                  {row.twoFactorRequired && <span className="k-chip"><UiIcon name="lock" />{t("Tweestapslogin", "İki adımlı giriş")}</span>}
                </span>
              )}
            </div>
          </div>
        ),
        status: row.archived
          ? <KStatusText status="locked">{t("Verwijderd", "Kaldırıldı")}</KStatusText>
          : row.inactive
            ? <KStatusText status="waiting" icon="pause">{t("Inactief", "Etkin değil")}</KStatusText>
            : <KStatusText status="done">{t("Actief", "Etkin")}</KStatusText>,
        classes: row.classCount,
        learners: row.learnerCount,
        actions: <div className="organization-actions">{renderActions(row)}</div>,
      },
    }))} />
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
  const [search, setSearch] = useState("");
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
    wiped: t("School definitief gewist.", "Okul kalıcı olarak silindi."),
    classbook_enabled: t("Klasboek aangezet.", "Sınıf defteri açıldı."),
    classbook_disabled: t("Klasboek uitgezet.", "Sınıf defteri kapatıldı."),
    two_factor_enabled: t("Tweestapslogin is nu verplicht voor deze school.", "İki adımlı giriş artık bu okul için zorunlu."),
    two_factor_disabled: t("Tweestapslogin is niet meer verplicht voor deze school.", "İki adımlı giriş artık bu okul için zorunlu değil."),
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
    wipe: [t("School definitief wissen", "Okulu kalıcı olarak sil"), t("Definitief wissen", "Kalıcı olarak sil")],
    enable_classbook: [t("Klasboek aanzetten", "Sınıf defterini aç"), t("Aanzetten", "Aç")],
    disable_classbook: [t("Klasboek uitzetten", "Sınıf defterini kapat"), t("Uitzetten", "Kapat")],
    enable_two_factor: [t("Tweestapslogin verplichten", "İki adımlı girişi zorunlu yap"), t("Verplichten", "Zorunlu yap")],
    disable_two_factor: [t("Tweestapslogin niet verplichten", "İki adımlı girişi zorunlu olmaktan çıkar"), t("Niet meer verplichten", "Zorunluluğu kaldır")],
  };
  const confirmRow = dialog?.operation === "archive" || dialog?.operation === "wipe" ? dialog.row : null;
  const initialName = dialog?.operation === "rename" ? dialog.row.name : "";

  function openDialog(action: DialogAction) {
    setName(action.operation === "rename" ? action.row.name : "");
    setFormError(null);
    setNotice(null);
    setDialog(action);
  }

  function rowMenu(row: Row) {
    const statusAction = row.inactive ? "reactivate" : "deactivate";
    const classbookAction = row.classbookEnabled ? "disable_classbook" : "enable_classbook";
    const twoFactorAction = row.twoFactorRequired ? "disable_two_factor" : "enable_two_factor";
    if (!row.canRename && !platformAdmin) return null;
    return (
      <KMoreMenu label={t(`Meer acties voor ${row.name}`, `Diğer işlemler: ${row.name}`)} danger={platformAdmin ? (
        <MenuAction icon="trash" text={operations.archive[0]} label={`${operations.archive[0]}: ${row.name}`}
          onClick={() => openDialog({ operation: "archive", row })} />
      ) : undefined}>
        {row.canRename && <MenuAction icon="pencil" text={operations.rename[0]} label={`${operations.rename[0]}: ${row.name}`}
          onClick={() => openDialog({ operation: "rename", row })} />}
        {platformAdmin && <MenuAction icon={row.inactive ? "play" : "pause"} text={operations[statusAction][0]}
          label={`${operations[statusAction][0]}: ${row.name}`} onClick={() => openDialog({ operation: statusAction, row })} />}
        {platformAdmin && <MenuAction icon="book" text={operations[classbookAction][0]}
          label={`${operations[classbookAction][0]}: ${row.name}`} onClick={() => openDialog({ operation: classbookAction, row })} />}
        {platformAdmin && <MenuAction icon="lock" text={operations[twoFactorAction][0]}
          label={`${operations[twoFactorAction][0]}: ${row.name}`} onClick={() => openDialog({ operation: twoFactorAction, row })} />}
      </KMoreMenu>
    );
  }

  function openAndRowActions(row: Row) {
    const verb = row.role === "MEMBER" ? t("Selecteren", "Seç") : t("Beheren", "Yönet");
    const manageLabel = `${verb}: ${row.name}`;
    return (
      <>
        {row.role && (row.selected ? (
          <a className="secondary-action ui-action-with-icon" aria-label={manageLabel} href={row.role === "MEMBER" ? "/learn" : "/admin"}>
            {verb}<UiIcon name="arrow" />
          </a>
        ) : (
          <form action={selectOrganization}>
            <input type="hidden" name="organizationId" value={row.id} />
            <button className="secondary-action ui-action-with-icon" type="submit" aria-label={manageLabel}>{verb}<UiIcon name="arrow" /></button>
          </form>
        ))}
        {rowMenu(row)}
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
      if (result === "created" || result === "renamed" || result === "archived" || result === "restored" || result === "wiped" ||
          result === "deactivated" || result === "reactivated" || result === "classbook_enabled" || result === "classbook_disabled" ||
          result === "two_factor_enabled" || result === "two_factor_disabled") {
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

  const query = search.trim().toLocaleLowerCase("nl-BE");
  const matches = (row: Row) => query === "" || row.name.toLocaleLowerCase("nl-BE").includes(query)
    || (row.directorName ?? "").toLocaleLowerCase("nl-BE").includes(query);
  const shownActive = active.filter(matches);
  const shownInactive = inactive.filter(matches);
  const shownArchived = archived.filter(matches);
  const noMatches = query !== "" && shownActive.length + shownInactive.length + shownArchived.length === 0;

  return (
    <>
      <KPageHeader title={t("Scholen", "Okullar")} eyebrow={t("Platform", "Platform")}
        description={platformAdmin
          ? t("Alle scholen op het platform. Alleen jij kunt scholen aanmaken, inactief zetten en verwijderen.", "Platformdaki tüm okullar. Okul oluşturma, devre dışı bırakma ve kaldırma yalnızca sizdedir.")
          : undefined}
        actions={platformAdmin ? (
          <button className="primary-action ui-action-with-icon" type="button"
            aria-label={operations.create[0]} onClick={() => openDialog({ operation: "create" })}>
            <UiIcon name="plus" />{t("Nieuwe school", "Yeni okul")}
          </button>
        ) : undefined} />
      {notice ? <p role="status" className="k-inline-success"><UiIcon name="check" />{notices[notice]}</p> : selectionForbidden && <p role="alert" className="field-error">{notices.forbidden}</p>}
      {organizations.length > 1 && (
        <div className="organization-toolbar">
          <label className="k-search-field">
            <span className="k-visually-hidden">{t("Zoek een school", "Okul ara")}</span>
            <UiIcon name="search" />
            <input type="search" value={search} onChange={(event) => setSearch(event.currentTarget.value)}
              placeholder={t("Zoek op school of directeur", "Okul veya müdür ara")} />
          </label>
          <p className="organization-counts">
            {t(`${active.length} actief`, `${active.length} etkin`)}
            {platformAdmin && <> · {t(`${inactive.length} inactief`, `${inactive.length} etkin değil`)} · {t(`${archived.length} verwijderd`, `${archived.length} kaldırıldı`)}</>}
          </p>
        </div>
      )}
      {noMatches && <p className="organization-empty">{t("Geen school gevonden met deze naam.", "Bu adla okul bulunamadı.")}</p>}
      <section className="organization-section" aria-labelledby="active-organizations">
        <h2 id="active-organizations" tabIndex={-1} ref={activeHeading}>{t("Actieve scholen", "Etkin okullar")}</h2>
        {shownActive.length ? (
          <OrganizationRows rows={shownActive} caption={t("Actieve scholen", "Etkin okullar")} renderActions={openAndRowActions} />
        ) : !query && <p className="organization-empty">{t("Er zijn geen actieve scholen beschikbaar.", "Kullanılabilir etkin okul yok.")}</p>}
      </section>
      {platformAdmin && shownInactive.length > 0 && (
        <section className="organization-section" aria-labelledby="inactive-organizations">
          <h2 id="inactive-organizations">{t("Inactieve scholen", "Etkin olmayan okullar")}</h2>
          <OrganizationRows rows={shownInactive} caption={t("Inactieve scholen", "Etkin olmayan okullar")} renderActions={openAndRowActions} />
        </section>
      )}
      {platformAdmin && shownArchived.length > 0 && (
        <section className="organization-section" aria-labelledby="archived-organizations">
          <h2 id="archived-organizations">{t("Verwijderde scholen", "Kaldırılan okullar")}</h2>
          <OrganizationRows rows={shownArchived} caption={t("Verwijderde scholen", "Kaldırılan okullar")} renderActions={(row) => (
            <>
              <button className="secondary-action ui-action-with-icon" type="button" aria-label={`${operations.restore[0]}: ${row.name}`}
                onClick={() => openDialog({ operation: "restore", row })}><UiIcon name="refresh" />{t("Herstellen", "Geri yükle")}</button>
              <KMoreMenu label={t(`Meer acties voor ${row.name}`, `Diğer işlemler: ${row.name}`)} danger={
                <MenuAction icon="trash" text={operations.wipe[1]} label={`${operations.wipe[0]}: ${row.name}`}
                  onClick={() => openDialog({ operation: "wipe", row })} />
              } />
            </>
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
              {dialog.operation === "archive" && (
                <>
                  <p>{t(`Niemand kan deze school nog openen tot je haar herstelt. De gegevens van ${dialog.row.classCount} klassen en ${dialog.row.learnerCount} leerlingen blijven bewaard.`,
                    `Siz geri yükleyene kadar kimse bu okulu açamaz. ${dialog.row.classCount} sınıfın ve ${dialog.row.learnerCount} öğrencinin verileri saklanır.`)}</p>
                  {!dialog.row.inactive && (
                    <p className="k-note" data-tone="warning"><UiIcon name="alert" /><span>{t("Wil je alleen tijdelijk de toegang stoppen? Kies dan ", "Erişimi yalnızca geçici olarak mı durdurmak istiyorsunuz? O zaman ")}<strong>{operations.deactivate[0]}</strong>{t(".", " seçin.")}</span></p>
                  )}
                </>
              )}
              {dialog.operation === "wipe" && (
                <>
                  <p>{t("Alles van deze school verdwijnt: klassen, cursussen, resultaten, klasboek, foto's en auditlog. Ook de accounts van leerlingen en personeel die in geen andere school zitten, worden gewist.",
                    "Bu okula ait her şey silinir: sınıflar, kurslar, sonuçlar, sınıf defteri, fotoğraflar ve denetim kaydı. Başka bir okulda olmayan öğrenci ve personel hesapları da silinir.")}</p>
                  <p className="k-note" data-tone="warning"><UiIcon name="alert" /><span>{t("Je kunt dit niet ongedaan maken. Wil de school haar gegevens nog, herstel haar dan eerst en laat de directeur alles downloaden.",
                    "Bu işlem geri alınamaz. Okul verilerini hâlâ istiyorsa önce okulu geri yükleyin ve müdürün verileri indirmesini sağlayın.")}</span></p>
                </>
              )}
              {dialog.operation === "enable_classbook" && <p>{t("Leraren, schoolbeheerders en de directeur krijgen het menu Klasboek; leerlingen en ouders zien het weekoverzicht. Het klasboek is een aparte, betaalde module.", "Öğretmenler, okul yöneticileri ve müdür Sınıf defteri menüsünü görür; öğrenciler ve veliler haftalık özeti görür. Sınıf defteri ayrı, ücretli bir modüldür.")}</p>}
              {dialog.operation === "disable_classbook" && <p>{t("Het menu en het weekoverzicht verdwijnen. Lessen en aanwezigheid blijven bewaard en komen terug als je het klasboek weer aanzet.", "Menü ve haftalık özet kaybolur. Dersler ve yoklamalar saklanır; sınıf defterini yeniden açtığınızda geri gelir.")}</p>}
              {dialog.operation === "enable_two_factor" && <p>{t("De directeur en de schoolbeheerders loggen dan in met hun wachtwoord en een code op hun telefoon. Wie dat nog niet heeft ingesteld, doet dat meteen, ook als die nu ingelogd is. Leraren en leerlingen merken hier niets van.", "Müdür ve okul yöneticileri bundan sonra parolaları ve telefonlarındaki bir kodla giriş yapar. Henüz ayarlamamış olan, şu anda oturumu açık olsa bile hemen ayarlar. Öğretmenler ve öğrenciler için hiçbir şey değişmez.")}</p>}
              {dialog.operation === "disable_two_factor" && <p>{t("De directeur en de schoolbeheerders hoeven de code niet meer in te stellen. Wie hem al heeft, houdt hem en kan hem zelf uitzetten.", "Müdür ve okul yöneticileri kodu artık ayarlamak zorunda değildir. Zaten ayarlamış olanlarda kod kalır; isterlerse kendileri kapatabilir.")}</p>}
              {dialog.operation === "deactivate" && <p>{t("Leden verliezen tijdelijk toegang. Cursussen, leden en voortgang blijven bewaard.", "Üyeler geçici olarak erişimi kaybeder. Kurslar, üyeler ve ilerleme korunur.")}</p>}
              {(dialog.operation === "create" || dialog.operation === "rename" || dialog.operation === "archive" || dialog.operation === "wipe") && (
                <label className="form-field">
                  {confirmRow
                    ? t("Typ de schoolnaam ter bevestiging", "Onaylamak için okulun adını yazın")
                    : t("Schoolnaam", "Okul adı")}
                  <input name="name" value={name} onChange={(event) => setName(event.currentTarget.value)}
                    required minLength={confirmRow ? undefined : 2}
                    maxLength={240} autoComplete="off" disabled={pending}
                    aria-describedby={confirmRow ? "organization-confirm-hint" : undefined} />
                  {confirmRow && (
                    <span id="organization-confirm-hint" className="organization-confirm-hint">
                      {name === confirmRow.name
                        ? <KStatusText status="done">{t("Naam klopt", "Ad doğru")}</KStatusText>
                        : t(`Typ "${confirmRow.name}" precies over, met hoofdletters.`, `"${confirmRow.name}" adını büyük harflerle aynen yazın.`)}
                    </span>
                  )}
                </label>
              )}
              {formError && <p role="alert" className="field-error">{notices[formError]}</p>}
              <div className="form-actions">
                <button className="secondary-action" type="button" onClick={close} disabled={pending}>{t("Annuleren", "İptal")}</button>
                <button className={confirmRow ? "destructive-action ui-action-with-icon" : "primary-action ui-action-with-icon"} type="submit"
                  disabled={pending || (confirmRow !== null && name !== confirmRow.name)}>
                  {confirmRow && <UiIcon name="trash" />}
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
