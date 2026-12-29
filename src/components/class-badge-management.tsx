"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { useInterfaceLanguage } from "@/components/interface-language";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { KAvatar, KMedal, KStatusText, type MedalGrade } from "@/components/kademe-ui";
import { KMoreMenu } from "@/components/kademe-more-menu";
import {
  CLASS_BADGE_DEFAULT_VALIDITY, CLASS_BADGE_DESCRIPTION_MAX, CLASS_BADGE_NOTE_MAX, CLASS_BADGE_TITLE_MAX, CLASS_BADGE_VALIDITY_MAX,
  classBadgeDescription, classBadgeValidity, classBadgeGrades, classBadgeIconLabel, classBadgeIcons, classBadgeTitle, classBadgeXp,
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

const emptyInput: ClassBadgeInput = {
  titleNl: "", titleTr: null, descriptionNl: null, descriptionTr: null, icon: "BOOK", grade: "BRONZE", validityMonths: null,
};

function validityLabel(months: number | null, t: (nl: string, tr: string) => string) {
  if (months === null) return t("Altijd geldig", "Süresiz geçerli");
  return months === 12 ? t("Elk jaar controleren", "Her yıl kontrol") : t(`Elke ${months} maanden controleren`, `Her ${months} ayda bir kontrol`);
}

function useDateFormat(language: InterfaceLanguage) {
  return new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "medium", timeZone: "Europe/Brussels" });
}

/** Create or edit form; `badge` set means edit. */
export function ClassBadgeForm({ badge, onDone }: { badge?: ClassBadge; onDone?(): void }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [values, setValues] = useState<ClassBadgeInput>(badge ? {
    titleNl: badge.titleNl, titleTr: badge.titleTr, descriptionNl: badge.descriptionNl, descriptionTr: badge.descriptionTr,
    icon: badge.icon, grade: badge.grade, validityMonths: badge.validityMonths,
  } : emptyInput);
  const [months, setMonths] = useState(String(badge?.validityMonths ?? CLASS_BADGE_DEFAULT_VALIDITY));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const set = <Key extends keyof ClassBadgeInput>(key: Key, value: ClassBadgeInput[Key]) => setValues((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const validityMonths = values.validityMonths === null ? null : Number(months);
      const response = await send(badge ? `/api/organizations/class-badges/${badge.id}` : "/api/organizations/class-badges", badge ? "PUT" : "POST", { ...values, validityMonths });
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
      <fieldset className="class-badge-validity" disabled={pending}>
        <legend>{t("Geldigheid", "Geçerlilik")}</legend>
        <label className="class-badge-learner">
          <input type="checkbox" checked={values.validityMonths !== null}
            onChange={(event) => set("validityMonths", event.currentTarget.checked ? Number(months) || CLASS_BADGE_DEFAULT_VALIDITY : null)} />
          {t("De leraar moet deze badge regelmatig opnieuw goedkeuren", "Öğretmen bu rozeti düzenli olarak yeniden onaylamalı")}
        </label>
        {values.validityMonths !== null ? (
          <div className="form-field class-badge-months">
            <label htmlFor="class-badge-months">{t("Geldig (maanden na goedkeuring)", "Geçerlilik (onaydan sonra ay)")}</label>
            <input id="class-badge-months" type="number" inputMode="numeric" min={1} max={CLASS_BADGE_VALIDITY_MAX} step={1} required
              value={months} onChange={(event) => setMonths(event.currentTarget.value)} />
          </div>
        ) : null}
        <p className="form-hint">{values.validityMonths !== null
          ? t(
            "Een maand voor het einde staat de leerling bij Te controleren. Zonder nieuwe goedkeuring vervalt de badge; de verdiende XP blijft. Een wijziging geldt vanaf de volgende goedkeuring.",
            "Süre bitmeden bir ay önce öğrenci Kontrol edilecekler listesinde görünür. Yeniden onaylanmazsa rozetin süresi dolar; kazanılan XP kalır. Değişiklik bir sonraki onaydan itibaren geçerlidir.",
          )
          : t("Zonder geldigheid blijft de badge voor altijd.", "Geçerlilik süresi olmadan rozet süresiz kalır.")}</p>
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

export type ClassBadgeReviewEntry = {
  awardId: string; badgeId: string; titleNl: string; titleTr: string | null; icon: ClassBadgeIcon; grade: ClassBadgeGrade;
  membershipId: string; name: string; approvedAt: string; expiresAt: string;
};

/** Renew or decline one grant, then refresh the page. */
function useRenewal() {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  async function change(badgeId: string, awardId: string, renew: boolean) {
    if (pending) return;
    setPending(awardId);
    setError("");
    try {
      const response = await send(`/api/organizations/class-badges/${badgeId}/awards/${awardId}/renewal`, renew ? "POST" : "DELETE");
      if (response.status === 401) return router.replace("/login");
      if (!response.ok) {
        setError(t("Dat lukte niet. Vernieuw de pagina.", "Bu işlem yapılamadı. Sayfayı yenileyin."));
        return;
      }
      router.refresh();
    } catch {
      setError(t("Dat lukte niet. Probeer het opnieuw.", "Bu işlem yapılamadı. Tekrar deneyin."));
    } finally {
      setPending(null);
    }
  }
  return { pending, error, change };
}

/** LMS-140 part 2: grants that expire within a month or have expired. */
export function ClassBadgeReviewList({ items, now }: { items: ClassBadgeReviewEntry[]; now: string }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const date = useDateFormat(language);
  const { pending, error, change } = useRenewal();
  return (
    <section className="class-badge-panel class-badge-review" aria-labelledby="class-badge-review">
      <h2 id="class-badge-review">{t(`Te controleren (${items.length})`, `Kontrol edilecekler (${items.length})`)}</h2>
      {items.length === 0 ? (
        <p className="form-hint">{t("Er zijn geen badges die binnenkort vervallen.", "Yakında süresi dolacak rozet yok.")}</p>
      ) : (
        <>
          <p className="form-hint">{t(
            "Heeft de leerling het nog altijd onder de knie? Keur de badge opnieuw goed of verleng hem niet.",
            "Öğrenci hâlâ biliyor mu? Rozeti yeniden onaylayın veya uzatmayın.",
          )}</p>
          {error ? <p className="error-message" role="alert">{error}</p> : null}
          <ul className="class-badge-holders">
            {items.map((item) => {
              const expiresAt = new Date(item.expiresAt);
              const expired = classBadgeValidity(expiresAt, new Date(now)) === "expired";
              return (
                <li key={item.awardId}>
                  <span className="class-badge-holder">
                    <ClassBadgeMark icon={item.icon} grade={item.grade} language={language} />
                    <span>
                      <strong>{item.name}</strong>
                      <span className="class-badge-card-meta">
                        <Link href={`/admin/badges/${item.badgeId}`}>{classBadgeTitle(item, language)}</Link>
                        {" · "}
                        <span className="class-badge-state" data-state={expired ? "expired" : "review"}>
                          {expired
                            ? t(`Verlopen op ${date.format(expiresAt)}`, `${date.format(expiresAt)} tarihinde süresi doldu`)
                            : t(`Vervalt op ${date.format(expiresAt)}`, `${date.format(expiresAt)} tarihinde süresi doluyor`)}
                        </span>
                      </span>
                    </span>
                  </span>
                  <span className="class-badge-actions">
                    <button type="button" className="primary-action" disabled={pending !== null}
                      aria-label={t(`Opnieuw goedkeuren voor ${item.name}`, `${item.name} için yeniden onayla`)}
                      onClick={() => void change(item.badgeId, item.awardId, true)}>
                      {t("Opnieuw goedkeuren", "Yeniden onayla")}
                    </button>
                    <button type="button" className="secondary-action" disabled={pending !== null}
                      aria-label={t(`Niet verlengen voor ${item.name}`, `${item.name} için uzatma`)}
                      onClick={() => void change(item.badgeId, item.awardId, false)}>
                      {t("Niet verlengen", "Uzatma")}
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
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
                      {trophyGradeLabel(badge.grade, language)} · {validityLabel(badge.validityMonths, t)} · {t(`${badge.activeAwards} leerling(en)`, `${badge.activeAwards} öğrenci`)}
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
  holders: Array<{
    awardId: string; membershipId: string; name: string; note: string | null; awardedAt: string; awardedByName: string | null;
    approvedAt: string; expiresAt: string | null; renewalDeclined: boolean;
  }>;
  now: string;
  learners: Array<{ membershipId: string; name: string; teamIds: string[] }>;
  teams: Array<{ id: string; name: string }>;
};

export function ClassBadgeDetail({ badge, holders, learners, teams, now }: ClassBadgeDetailProps) {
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
  const renewal = useRenewal();
  // Learners whose badge expired can receive it again; that approves it again.
  const holderIds = useMemo(() => new Set(holders
    .filter(({ expiresAt }) => classBadgeValidity(expiresAt ? new Date(expiresAt) : null, new Date(now)) !== "expired")
    .map(({ membershipId }) => membershipId)), [holders, now]);
  const date = useDateFormat(language);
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
  const medalGrade = badge.grade.toLowerCase() as MedalGrade;
  const title = classBadgeTitle(badge, language);

  return (
    <>
      {/* v1.4.25 (#215d): kopkaart met het schild, de graad als woord, XP en herhaling. */}
      <section className="k-card class-badge-hero" aria-labelledby="class-badge-title">
        <KMedal shape="shield" grade={medalGrade} icon={iconName[badge.icon]} size={88} />
        <div className="class-badge-hero-text">
          <p className="k-eyebrow">{t("Klasbadge", "Sınıf rozeti")}</p>
          <h1 id="class-badge-title">{title}</h1>
          <ul className="class-badge-facts">
            <li><UiIcon name="medal" />{trophyGradeLabel(badge.grade, language)}</li>
            <li><UiIcon name="star" />+{classBadgeXp[badge.grade]} XP</li>
            <li><UiIcon name="refresh" />{validityLabel(badge.validityMonths, t)}</li>
          </ul>
        </div>
        {!editing ? (
          <div className="class-badge-hero-actions">
            <a className="primary-action ui-action-with-icon" href="#class-badge-award"><UiIcon name="plus" />{t("Toekennen", "Rozet ver")}</a>
            <KMoreMenu label={t("Meer acties voor deze badge", "Bu rozet için diğer işlemler")}
              danger={badge.activeAwards === 0 ? (
                <button type="button" disabled={pending} onClick={() => void remove()}><UiIcon name="trash" />{t("Verwijderen", "Sil")}</button>
              ) : undefined}>
              <button type="button" onClick={() => setEditing(true)}><UiIcon name="pencil" />{t("Bewerken", "Düzenle")}</button>
            </KMoreMenu>
          </div>
        ) : null}
      </section>
      {editing ? (
        <section className="class-badge-panel" aria-labelledby="class-badge-edit">
          <h2 id="class-badge-edit">{t("Klasbadge bewerken", "Sınıf rozetini düzenle")}</h2>
          <ClassBadgeForm badge={badge} onDone={() => setEditing(false)} />
        </section>
      ) : null}
      {error || renewal.error ? <p className="error-message" role="alert">{error || renewal.error}</p> : null}
      {status ? <p role="status">{status}</p> : null}

      <div className="class-badge-columns">
        <section className="k-card class-badge-panel" aria-labelledby="class-badge-criteria">
          <h2 id="class-badge-criteria">{t("Wanneer verdient een leerling deze badge?", "Öğrenci bu rozeti ne zaman kazanır?")}</h2>
          <p className={description ? undefined : "k-muted"}>{description
            ?? t("Nog geen uitleg. Voeg die toe via Bewerken, zodat leerlingen en collega's weten wat er nodig is.", "Henüz açıklama yok. Öğrenciler ve meslektaşlar neyin gerektiğini bilsin diye Düzenle ile ekleyin.")}</p>
        </section>
        <section className="k-card class-badge-panel" aria-labelledby="class-badge-holders">
          <h2 id="class-badge-holders">{holders.length === 1 ? t("Behaald door 1 leerling", "1 öğrenci kazandı") : t(`Behaald door ${holders.length} leerlingen`, `${holders.length} öğrenci kazandı`)}<span className="k-visually-hidden">{t(" · Leerlingen met deze badge", " · Bu rozete sahip öğrenciler")}</span></h2>
          {holders.length === 0 ? <p className="k-muted">{t("Nog niemand heeft deze badge.", "Bu rozet henüz kimseye verilmedi.")}</p> : (
            <ul className="class-badge-holders class-badge-holders--detail">
              {holders.map((holder) => {
                const expiresAt = holder.expiresAt ? new Date(holder.expiresAt) : null;
                const state = classBadgeValidity(expiresAt, new Date(now));
                const busy = pending || renewal.pending !== null;
                const needsRenewal = expiresAt !== null && (state === "expired" || (state === "review" && !holder.renewalDeclined));
                const renew = (
                  <button type="button" className={needsRenewal ? "secondary-action ui-action-with-icon" : undefined} disabled={busy}
                    aria-label={t(`Opnieuw goedkeuren voor ${holder.name}`, `${holder.name} için yeniden onayla`)}
                    onClick={() => void renewal.change(badge.id, holder.awardId, true)}>
                    <UiIcon name="refresh" />{t("Opnieuw goedkeuren", "Yeniden onayla")}
                  </button>
                );
                return (
                  <li key={holder.awardId}>
                    <KAvatar name={holder.name} />
                    <span className="class-badge-holder-text">
                      <strong>{holder.name}</strong>
                      {expiresAt ? (
                        <span className="class-badge-state" data-state={state}>
                          {state === "expired"
                            ? <KStatusText status="info" icon="info">{t(`Verlopen op ${date.format(expiresAt)}`, `${date.format(expiresAt)} tarihinde süresi doldu`)}</KStatusText>
                            : holder.renewalDeclined
                              ? <KStatusText status="info" icon="pause">{t(`Niet verlengd, vervalt op ${date.format(expiresAt)}`, `Uzatılmadı, ${date.format(expiresAt)} tarihinde süresi doluyor`)}</KStatusText>
                              : state === "review"
                                ? <KStatusText status="warning" icon="clock">{t(`Herhaal dit voor ${date.format(expiresAt)}`, `${date.format(expiresAt)} tarihinden önce tekrarlayın`)}</KStatusText>
                                : <KStatusText status="done">{t(`Geldig tot ${date.format(expiresAt)}`, `${date.format(expiresAt)} tarihine kadar geçerli`)}</KStatusText>}
                        </span>
                      ) : <KStatusText status="done">{t(`Behaald op ${date.format(new Date(holder.awardedAt))}`, `${date.format(new Date(holder.awardedAt))} tarihinde kazandı`)}</KStatusText>}
                      <span className="class-badge-card-meta">
                        {date.format(new Date(holder.awardedAt))}
                        {holder.awardedByName ? ` · ${holder.awardedByName}` : ""}
                        {holder.note ? ` · ${holder.note}` : ""}
                      </span>
                    </span>
                    <span className="class-badge-actions">
                      {needsRenewal ? renew : null}
                      <KMoreMenu label={t(`Meer acties voor ${holder.name}`, `${holder.name} için diğer işlemler`)}
                        danger={<button type="button" disabled={busy}
                          aria-label={t(`Badge intrekken bij ${holder.name}`, `${holder.name} için rozeti geri al`)}
                          onClick={() => void revoke(holder.awardId)}><UiIcon name="close" />{t("Intrekken", "Geri al")}</button>}>
                        {expiresAt && !needsRenewal ? renew : null}
                        {expiresAt && state !== "expired" && !holder.renewalDeclined ? (
                          <button type="button" disabled={busy}
                            aria-label={t(`Niet verlengen voor ${holder.name}`, `${holder.name} için uzatma`)}
                            onClick={() => void renewal.change(badge.id, holder.awardId, false)}>
                            <UiIcon name="pause" />{t("Niet verlengen", "Uzatma")}
                          </button>
                        ) : null}
                      </KMoreMenu>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      <section className="k-card class-badge-panel" id="class-badge-award" aria-labelledby="class-badge-award-title">
        <h2 id="class-badge-award-title">{t("Toekennen", "Rozet ver")}</h2>
        <div className="class-badge-form-row">
          <div className="form-field">
            <label htmlFor="class-badge-team">{t("Klas", "Sınıf")}</label>
            <CourseBuilderSelect id="class-badge-team" value={teamId} onValueChange={setTeamId}
              options={[{ value: "", label: t("Alle leerlingen", "Tüm öğrenciler") }, ...teams.map((team) => ({ value: team.id, label: team.name }))]} />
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

    </>
  );
}
