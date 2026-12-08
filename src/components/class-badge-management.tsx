"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { useInterfaceLanguage } from "@/components/interface-language";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import {
  CLASS_BADGE_DESCRIPTION_MAX, CLASS_BADGE_NOTE_MAX, CLASS_BADGE_TITLE_MAX,
  classBadgeDescription, classBadgeGrades, classBadgeIconLabel, classBadgeIcons, classBadgeTitle, classBadgeXp,
  type ClassBadge, type ClassBadgeGrade, type ClassBadgeIcon, type ClassBadgeInput,
} from "@/lib/class-badge-core";
import { interfaceLocale, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { trophyGradeLabel } from "@/lib/learner-trophy-core";
import { tenantFetch } from "@/lib/tenant-fetch";

const iconName: Record<ClassBadgeIcon, UiIconName> = {
  BOOK: "book", STAR: "star", MOON: "moon", HEART: "heart", MEDAL: "medal", LAMP: "lamp", PEN: "pen", HANDS: "hands",
};

export function ClassBadgeMark({ icon, grade, language }: { icon: ClassBadgeIcon; grade: ClassBadgeGrade; language: InterfaceLanguage }) {
  const label = trophyGradeLabel(grade, language);
  return (
    <span className="class-badge-mark" data-grade={grade} title={label}>
      <UiIcon name={iconName[icon]} />
      <span className="visually-hidden">{label}</span>
    </span>
  );
}

async function send(path: string, method: string, body?: unknown) {
  return tenantFetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const emptyInput: ClassBadgeInput = { titleNl: "", titleTr: null, descriptionNl: null, descriptionTr: null, icon: "BOOK", grade: "BRONZE" };

/** Create or edit form; `badge` set means edit. */
export function ClassBadgeForm({ badge, onDone }: { badge?: ClassBadge; onDone?(): void }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [values, setValues] = useState<ClassBadgeInput>(badge ? {
    titleNl: badge.titleNl, titleTr: badge.titleTr, descriptionNl: badge.descriptionNl, descriptionTr: badge.descriptionTr, icon: badge.icon, grade: badge.grade,
  } : emptyInput);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const set = <Key extends keyof ClassBadgeInput>(key: Key, value: ClassBadgeInput[Key]) => setValues((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const response = await send(badge ? `/api/organizations/class-badges/${badge.id}` : "/api/organizations/class-badges", badge ? "PUT" : "POST", values);
      if (response.status === 401) return router.replace("/login");
      if (response.status === 409) {
        setError(t("Er bestaat al een klasbadge met deze naam.", "Bu adda bir sınıf rozeti zaten var."));
        return;
      }
      if (!response.ok) {
        setError(t("De klasbadge kon niet worden opgeslagen. Controleer de velden.", "Sınıf rozeti kaydedilemedi. Alanları kontrol edin."));
        return;
      }
      const { badge: saved } = await response.json() as { badge: ClassBadge };
      if (badge) {
        onDone?.();
        router.refresh();
      } else {
        router.push(`/admin/badges/${saved.id}`);
      }
    } catch {
      setError(t("De klasbadge kon niet worden opgeslagen. Probeer het opnieuw.", "Sınıf rozeti kaydedilemedi. Tekrar deneyin."));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="class-badge-form" onSubmit={submit}>
      <div className="class-badge-form-row">
        <div className="form-field">
          <label>
            {t("Naam (Nederlands)", "Ad (Felemenkçe)")}
            <input value={values.titleNl} maxLength={CLASS_BADGE_TITLE_MAX} required disabled={pending}
              placeholder={t("bv. Surah Al-Fatiha uit het hoofd", "örn. Fatiha suresi ezber")}
              onChange={(event) => set("titleNl", event.currentTarget.value)} />
          </label>
        </div>
        <div className="form-field">
          <label>
            {t("Naam (Turks, optioneel)", "Ad (Türkçe, isteğe bağlı)")}
            <input value={values.titleTr ?? ""} maxLength={CLASS_BADGE_TITLE_MAX} disabled={pending}
              onChange={(event) => set("titleTr", event.currentTarget.value || null)} />
          </label>
        </div>
      </div>
      <div className="class-badge-form-row">
        <div className="form-field">
          <label>
            {t("Omschrijving (Nederlands, optioneel)", "Açıklama (Felemenkçe, isteğe bağlı)")}
            <textarea rows={2} value={values.descriptionNl ?? ""} maxLength={CLASS_BADGE_DESCRIPTION_MAX} disabled={pending}
              onChange={(event) => set("descriptionNl", event.currentTarget.value || null)} />
          </label>
        </div>
        <div className="form-field">
          <label>
            {t("Omschrijving (Turks, optioneel)", "Açıklama (Türkçe, isteğe bağlı)")}
            <textarea rows={2} value={values.descriptionTr ?? ""} maxLength={CLASS_BADGE_DESCRIPTION_MAX} disabled={pending}
              onChange={(event) => set("descriptionTr", event.currentTarget.value || null)} />
          </label>
        </div>
      </div>
      <fieldset className="class-badge-choice" disabled={pending}>
        <legend>{t("Icoon", "Simge")}</legend>
        {classBadgeIcons.map((icon) => (
          <label key={icon} title={classBadgeIconLabel(icon, language)}>
            <input type="radio" name="class-badge-icon" value={icon} checked={values.icon === icon} onChange={() => set("icon", icon)} />
            <ClassBadgeMark icon={icon} grade={values.grade} language={language} />
            <span className="visually-hidden">{classBadgeIconLabel(icon, language)}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="class-badge-choice" disabled={pending}>
        <legend>{t("Graad", "Derece")}</legend>
        {classBadgeGrades.map((grade) => (
          <label key={grade} className="class-badge-grade-option">
            <input type="radio" name="class-badge-grade" value={grade} checked={values.grade === grade} onChange={() => set("grade", grade)} />
            {trophyGradeLabel(grade, language)} (+{classBadgeXp[grade]} XP)
          </label>
        ))}
      </fieldset>
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      <div className="class-badge-actions">
        <button type="submit" className="primary-action" disabled={pending}>
          {pending ? t("Opslaan…", "Kaydediliyor…") : badge ? t("Wijzigingen opslaan", "Değişiklikleri kaydet") : t("Klasbadge maken", "Sınıf rozeti oluştur")}
        </button>
        {onDone ? <button type="button" className="secondary-action" disabled={pending} onClick={onDone}>{t("Annuleren", "İptal")}</button> : null}
      </div>
    </form>
  );
}

export function ClassBadgeOverview({ badges }: { badges: ClassBadge[] }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const [creating, setCreating] = useState(badges.length === 0);
  return (
    <>
      {creating ? (
        <section className="class-badge-panel" aria-labelledby="class-badge-new">
          <h2 id="class-badge-new">{t("Nieuwe klasbadge", "Yeni sınıf rozeti")}</h2>
          <ClassBadgeForm onDone={badges.length ? () => setCreating(false) : undefined} />
        </section>
      ) : (
        <p><button type="button" className="primary-action" onClick={() => setCreating(true)}>
          <UiIcon name="plus" /> {t("Nieuwe klasbadge", "Yeni sınıf rozeti")}
        </button></p>
      )}
      {badges.length ? (
        <ul className="class-badge-list" aria-label={t("Klasbadges", "Sınıf rozetleri")}>
          {badges.map((badge) => {
            const description = classBadgeDescription(badge, language);
            return (
              <li key={badge.id}>
                <Link className="class-badge-card" href={`/admin/badges/${badge.id}`}>
                  <ClassBadgeMark icon={badge.icon} grade={badge.grade} language={language} />
                  <span>
                    <strong>{classBadgeTitle(badge, language)}</strong>
                    {description ? <span className="class-badge-card-text">{description}</span> : null}
                    <span className="class-badge-card-meta">
                      {trophyGradeLabel(badge.grade, language)} · {t(`${badge.activeAwards} leerling(en)`, `${badge.activeAwards} öğrenci`)}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </>
  );
}

export type ClassBadgeDetailProps = {
  badge: ClassBadge;
  holders: Array<{ awardId: string; membershipId: string; name: string; note: string | null; awardedAt: string; awardedByName: string | null }>;
  learners: Array<{ membershipId: string; name: string; teamIds: string[] }>;
  teams: Array<{ id: string; name: string }>;
};

export function ClassBadgeDetail({ badge, holders, learners, teams }: ClassBadgeDetailProps) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [teamId, setTeamId] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const holderIds = useMemo(() => new Set(holders.map(({ membershipId }) => membershipId)), [holders]);
  const date = new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "medium", timeZone: "Europe/Brussels" });
  const normalize = (value: string) => value.toLocaleLowerCase(interfaceLocale(language)).normalize("NFD").replace(/\p{M}/gu, "");
  const visible = learners.filter((learner) => !holderIds.has(learner.membershipId)
    && (!teamId || learner.teamIds.includes(teamId))
    && normalize(learner.name).includes(normalize(query.trim())));
  const allVisibleSelected = visible.length > 0 && visible.every(({ membershipId }) => selected.includes(membershipId));

  async function run(action: () => Promise<Response>, done: (response: Response) => Promise<void> | void) {
    if (pending) return;
    setPending(true);
    setError("");
    setStatus("");
    try {
      const response = await action();
      if (response.status === 401) return router.replace("/login");
      await done(response);
    } catch {
      setError(t("Er ging iets mis. Probeer het opnieuw.", "Bir sorun oluştu. Tekrar deneyin."));
    } finally {
      setPending(false);
    }
  }

  const award = () => run(
    () => send(`/api/organizations/class-badges/${badge.id}/awards`, "POST", { membershipIds: selected, note: note || null }),
    async (response) => {
      if (!response.ok) {
        setError(t("De badge kon niet worden toegekend. Vernieuw de pagina.", "Rozet verilemedi. Sayfayı yenileyin."));
        return;
      }
      const { awarded } = await response.json() as { awarded: number };
      setSelected([]);
      setNote("");
      setStatus(t(`Toegekend aan ${awarded} leerling(en).`, `${awarded} öğrenciye verildi.`));
      router.refresh();
    },
  );

  const revoke = (awardId: string) => run(
    () => send(`/api/organizations/class-badges/${badge.id}/awards/${awardId}`, "DELETE"),
    (response) => {
      if (!response.ok) {
        setError(t("De badge kon niet worden ingetrokken. Vernieuw de pagina.", "Rozet geri alınamadı. Sayfayı yenileyin."));
        return;
      }
      router.refresh();
    },
  );

  const remove = () => run(
    () => send(`/api/organizations/class-badges/${badge.id}`, "DELETE"),
    (response) => {
      if (response.status === 409) {
        setError(t("Deze badge is al eens toegekend en kan daarom niet verwijderd worden.", "Bu rozet daha önce verildiği için silinemez."));
        return;
      }
      if (!response.ok) {
        setError(t("De badge kon niet worden verwijderd. Vernieuw de pagina.", "Rozet silinemedi. Sayfayı yenileyin."));
        return;
      }
      router.push("/admin/badges");
      router.refresh();
    },
  );

  const description = classBadgeDescription(badge, language);

  return (
    <>
      <section className="class-badge-panel class-badge-summary" aria-labelledby="class-badge-summary">
        <ClassBadgeMark icon={badge.icon} grade={badge.grade} language={language} />
        <div>
          <h2 id="class-badge-summary">{classBadgeTitle(badge, language)}</h2>
          {description ? <p>{description}</p> : null}
          <p className="class-badge-card-meta">{trophyGradeLabel(badge.grade, language)} · +{classBadgeXp[badge.grade]} XP</p>
        </div>
        {!editing ? (
          <div className="class-badge-actions">
            <button type="button" className="secondary-action" onClick={() => setEditing(true)}><UiIcon name="pencil" /> {t("Bewerken", "Düzenle")}</button>
            {badge.activeAwards === 0 ? (
              <button type="button" className="secondary-action" disabled={pending} onClick={() => void remove()}><UiIcon name="trash" /> {t("Verwijderen", "Sil")}</button>
            ) : null}
          </div>
        ) : null}
      </section>
      {editing ? (
        <section className="class-badge-panel" aria-labelledby="class-badge-edit">
          <h2 id="class-badge-edit">{t("Klasbadge bewerken", "Sınıf rozetini düzenle")}</h2>
          <ClassBadgeForm badge={badge} onDone={() => setEditing(false)} />
        </section>
      ) : null}
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      {status ? <p role="status">{status}</p> : null}

      <section className="class-badge-panel" aria-labelledby="class-badge-award">
        <h2 id="class-badge-award">{t("Toekennen", "Rozet ver")}</h2>
        <div className="class-badge-form-row">
          <div className="form-field">
            <label htmlFor="class-badge-team">{t("Klas", "Sınıf")}</label>
            <select id="class-badge-team" value={teamId} onChange={(event) => setTeamId(event.currentTarget.value)}>
              <option value="">{t("Alle leerlingen", "Tüm öğrenciler")}</option>
              {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="class-badge-search">{t("Zoeken", "Ara")}</label>
            <input id="class-badge-search" type="search" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
          </div>
        </div>
        {visible.length === 0 ? (
          <p className="form-hint">{t("Geen leerlingen zonder deze badge gevonden.", "Bu rozete sahip olmayan öğrenci bulunamadı.")}</p>
        ) : (
          <fieldset className="class-badge-learners" disabled={pending}>
            <legend className="visually-hidden">{t("Leerlingen", "Öğrenciler")}</legend>
            <label className="class-badge-learner class-badge-learner-all">
              <input type="checkbox" checked={allVisibleSelected} onChange={() => setSelected(allVisibleSelected
                ? selected.filter((id) => !visible.some(({ membershipId }) => membershipId === id))
                : [...new Set([...selected, ...visible.map(({ membershipId }) => membershipId)])])} />
              {t("Alles selecteren", "Tümünü seç")}
            </label>
            {visible.map((learner) => (
              <label key={learner.membershipId} className="class-badge-learner">
                <input type="checkbox" checked={selected.includes(learner.membershipId)} onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setSelected((current) => checked ? [...current, learner.membershipId] : current.filter((id) => id !== learner.membershipId));
                }} />
                {learner.name}
              </label>
            ))}
          </fieldset>
        )}
        <div className="form-field">
          <label>
            {t("Notitie (optioneel, zichtbaar voor de leerling)", "Not (isteğe bağlı, öğrenci görür)")}
            <input value={note} maxLength={CLASS_BADGE_NOTE_MAX} disabled={pending} onChange={(event) => setNote(event.currentTarget.value)}
              placeholder={t("bv. Surah Al-Mulk", "örn. Mülk suresi")} />
          </label>
        </div>
        <div className="class-badge-actions">
          <button type="button" className="primary-action" disabled={pending || selected.length === 0} onClick={() => void award()}>
            {selected.length
              ? t(`Toekennen aan ${selected.length} leerling(en)`, `${selected.length} öğrenciye ver`)
              : t("Kies eerst leerlingen", "Önce öğrenci seçin")}
          </button>
        </div>
      </section>

      <section className="class-badge-panel" aria-labelledby="class-badge-holders">
        <h2 id="class-badge-holders">{t(`Leerlingen met deze badge (${holders.length})`, `Bu rozete sahip öğrenciler (${holders.length})`)}</h2>
        {holders.length === 0 ? <p className="form-hint">{t("Nog niemand heeft deze badge.", "Bu rozet henüz kimseye verilmedi.")}</p> : (
          <ul className="class-badge-holders">
            {holders.map((holder) => (
              <li key={holder.awardId}>
                <span>
                  <strong>{holder.name}</strong>
                  <span className="class-badge-card-meta">
                    {date.format(new Date(holder.awardedAt))}
                    {holder.awardedByName ? ` · ${holder.awardedByName}` : ""}
                    {holder.note ? ` · ${holder.note}` : ""}
                  </span>
                </span>
                <button type="button" className="secondary-action" disabled={pending}
                  aria-label={t(`Badge intrekken bij ${holder.name}`, `${holder.name} için rozeti geri al`)}
                  onClick={() => void revoke(holder.awardId)}>
                  {t("Intrekken", "Geri al")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
