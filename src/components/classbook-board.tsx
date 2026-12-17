"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { CourseBuilderDialog } from "@/components/course-builder-dialog";
import { CourseBuilderToastRegion, announceCourseBuilderToast } from "@/components/course-builder-toast-region";
import { useInterfaceLanguage } from "@/components/interface-language";
import { StatusBadge } from "@/components/status-badge";
import { UiIcon } from "@/components/ui-icon";
import {
  CLASSBOOK_LIMITS,
  addDays,
  classAttendanceStatusLabel,
  classAttendanceStatuses,
  dateFromIso,
  type ClassSessionView,
  type ClassbookTeam,
  type ClassbookTeamWeek,
} from "@/lib/classbook-core";
import type { ClassAttendanceStatus } from "@/generated/prisma/enums";
import { interfaceLocale, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { tenantFetch } from "@/lib/tenant-fetch";

const tone: Record<ClassAttendanceStatus, "positive" | "warning" | "neutral" | "negative"> = {
  PRESENT: "positive", LATE: "warning", EXCUSED: "neutral", ABSENT: "negative",
};

async function send(path: string, method: string, body?: unknown) {
  return tenantFetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function errorCode(response: Response) {
  const body = await response.json().catch(() => null) as { error?: unknown } | null;
  return typeof body?.error === "string" ? body.error : "";
}

export function formatClassbookDay(date: string, language: InterfaceLanguage, style: "long" | "short" = "long") {
  return new Intl.DateTimeFormat(interfaceLocale(language), style === "long"
    ? { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }
    : { day: "numeric", month: "short", timeZone: "UTC" }).format(dateFromIso(date));
}

export function formatClassbookWeek(start: string, end: string, language: InterfaceLanguage) {
  const format = new Intl.DateTimeFormat(interfaceLocale(language), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return format.formatRange(dateFromIso(start), dateFromIso(end));
}

type SessionForm = { date: string; startTime: string; topic: string; summary: string; homework: string };

function emptyForm(data: ClassbookTeamWeek, today: string): SessionForm {
  const inWeek = today >= data.week.start && today <= data.week.end;
  return { date: inWeek ? today : data.week.start, startTime: "", topic: "", summary: "", homework: "" };
}

function formOf(session: ClassSessionView): SessionForm {
  return { date: session.date, startTime: session.startTime ?? "", topic: session.topic, summary: session.summary ?? "", homework: session.homework ?? "" };
}

type Dialog =
  | { kind: "create" }
  | { kind: "edit"; session: ClassSessionView }
  | { kind: "delete"; session: ClassSessionView }
  | { kind: "attendance"; session: ClassSessionView };

/** LMS-164 (#194): het klasboek van één klas in één week. */
export function ClassbookBoard({ teams, data, today, canDeleteRecorded }: {
  teams: ClassbookTeam[];
  data: ClassbookTeamWeek;
  today: string;
  canDeleteRecorded: boolean;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const href = (teamId: string, week: string) => `/admin/klasboek?klas=${encodeURIComponent(teamId)}&week=${week}`;
  const isThisWeek = today >= data.week.start && today <= data.week.end;

  return (
    <>
      <CourseBuilderToastRegion />
      <div className="classbook-toolbar">
        <div className="classbook-team-picker">
          <label htmlFor="classbook-team">{t("Klas", "Sınıf")}</label>
          <select id="classbook-team" value={data.team.id} onChange={(event) => router.push(href(event.currentTarget.value, data.week.start))}>
            {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
          </select>
        </div>
        <nav className="classbook-week-nav" aria-label={t("Week kiezen", "Hafta seç")}>
          <Link className="secondary-action ui-action-with-icon" href={href(data.team.id, addDays(data.week.start, -7))}>
            <UiIcon name="previous" />{t("Vorige week", "Önceki hafta")}
          </Link>
          <strong className="classbook-week-label" aria-live="polite">{formatClassbookWeek(data.week.start, data.week.end, language)}</strong>
          {!isThisWeek && <Link className="secondary-action" href={href(data.team.id, today)}>{t("Deze week", "Bu hafta")}</Link>}
          <Link className="secondary-action ui-action-with-icon" href={href(data.team.id, addDays(data.week.start, 7))}>
            {t("Volgende week", "Sonraki hafta")}<UiIcon name="next" />
          </Link>
        </nav>
        <button className="primary-action ui-action-with-icon" type="button" onClick={() => setDialog({ kind: "create" })}>
          <UiIcon name="plus" />{t("Les toevoegen", "Ders ekle")}
        </button>
      </div>

      <p className="classbook-learner-count">
        {data.learners.length === 1
          ? t("1 leerling in deze klas", "Bu sınıfta 1 öğrenci")
          : t(`${data.learners.length} leerlingen in deze klas`, `Bu sınıfta ${data.learners.length} öğrenci`)}
      </p>

      {data.sessions.length === 0 ? (
        <section className="classbook-empty" role="status">
          <h2>{t("Geen lessen deze week", "Bu hafta ders yok")}</h2>
          <p>{t("Voeg een les toe, ook vooruit: leerlingen en ouders zien geplande lessen al in hun weekoverzicht.", "Ders ekleyin, önceden de olabilir: öğrenciler ve veliler planlanan dersleri haftalık özetlerinde görür.")}</p>
        </section>
      ) : (
        <ol className="classbook-sessions">
          {data.sessions.map((session) => (
            <li key={session.id}>
              <SessionCard session={session} learners={data.learners.length} today={today}
                onAttendance={() => setDialog({ kind: "attendance", session })}
                onEdit={() => setDialog({ kind: "edit", session })}
                onDelete={() => setDialog({ kind: "delete", session })} />
            </li>
          ))}
        </ol>
      )}

      {dialog && (dialog.kind === "create" || dialog.kind === "edit") && (
        <SessionDialog key={dialog.kind === "edit" ? dialog.session.id : "new"} teamId={data.team.id}
          session={dialog.kind === "edit" ? dialog.session : null}
          initial={dialog.kind === "edit" ? formOf(dialog.session) : emptyForm(data, today)}
          onClose={() => setDialog(null)}
          onSaved={(date) => {
            setDialog(null);
            announceCourseBuilderToast({ title: t("Les opgeslagen", "Ders kaydedildi"), message: formatClassbookDay(date, language) });
            if (date < data.week.start || date > data.week.end) router.push(href(data.team.id, date));
            else router.refresh();
          }} />
      )}
      {dialog?.kind === "delete" && (
        <DeleteDialog session={dialog.session} canDeleteRecorded={canDeleteRecorded} onClose={() => setDialog(null)}
          onDeleted={() => {
            setDialog(null);
            announceCourseBuilderToast({ title: t("Les verwijderd", "Ders silindi"), message: dialog.session.topic });
            router.refresh();
          }} />
      )}
      {dialog?.kind === "attendance" && (
        <AttendanceDialog session={dialog.session} learners={data.learners} today={today} onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            announceCourseBuilderToast({ title: t("Aanwezigheid opgeslagen", "Yoklama kaydedildi"), message: dialog.session.topic });
            router.refresh();
          }} />
      )}
    </>
  );
}

function SessionCard({ session, learners, today, onAttendance, onEdit, onDelete }: {
  session: ClassSessionView;
  learners: number;
  today: string;
  onAttendance(): void;
  onEdit(): void;
  onDelete(): void;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const future = session.date > today;
  const counts = classAttendanceStatuses
    .map((status) => [status, session.attendance.filter((entry) => entry.status === status).length] as const)
    .filter(([, count]) => count > 0);
  return (
    <article className="classbook-session" aria-labelledby={`les-${session.id}`}>
      <header className="classbook-session__head">
        <p className="classbook-session__day">
          {formatClassbookDay(session.date, language)}{session.startTime ? ` · ${session.startTime}` : ""}
          {future && <StatusBadge tone="info">{t("Gepland", "Planlandı")}</StatusBadge>}
        </p>
        <h3 id={`les-${session.id}`}>{session.topic}</h3>
      </header>
      {session.summary && (
        <div className="classbook-session__block">
          <h4>{t("Wat we gedaan hebben", "Neler yaptık")}</h4>
          <p>{session.summary}</p>
        </div>
      )}
      {session.homework && (
        <div className="classbook-session__block">
          <h4>{t("Huiswerk", "Ödev")}</h4>
          <p>{session.homework}</p>
        </div>
      )}
      <div className="classbook-session__attendance">
        {session.attendanceTakenAt ? (
          <ul className="classbook-counts" aria-label={t("Aanwezigheid", "Yoklama")}>
            {counts.map(([status, count]) => (
              <li key={status}><StatusBadge tone={tone[status]}>{count} × {classAttendanceStatusLabel(status, language)}</StatusBadge></li>
            ))}
          </ul>
        ) : (
          <p className="classbook-muted">
            {future ? t("Aanwezigheid kan vanaf de lesdag.", "Yoklama ders gününden itibaren alınabilir.")
              : learners === 0 ? t("Nog geen leerlingen in deze klas.", "Bu sınıfta henüz öğrenci yok.")
              : t("Aanwezigheid nog niet opgenomen.", "Yoklama henüz alınmadı.")}
          </p>
        )}
      </div>
      <div className="classbook-session__actions">
        <button className="primary-action ui-action-with-icon" type="button" onClick={onAttendance} disabled={future}
          aria-label={`${t("Aanwezigheid", "Yoklama")}: ${session.topic}`}>
          <UiIcon name="employees" />{t("Aanwezigheid", "Yoklama")}
        </button>
        <button className="secondary-action ui-action-with-icon" type="button" onClick={onEdit}
          aria-label={`${t("Bewerken", "Düzenle")}: ${session.topic}`}>
          <UiIcon name="pencil" />{t("Bewerken", "Düzenle")}
        </button>
        <button className="secondary-action ui-action-with-icon" type="button" onClick={onDelete}
          aria-label={`${t("Verwijderen", "Sil")}: ${session.topic}`}>
          <UiIcon name="trash" />{t("Verwijderen", "Sil")}
        </button>
      </div>
    </article>
  );
}

function SessionDialog({ teamId, session, initial, onClose, onSaved }: {
  teamId: string;
  session: ClassSessionView | null;
  initial: SessionForm;
  onClose(): void;
  onSaved(date: string): void;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);
  const set = (key: keyof SessionForm, value: string) => setValues((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const response = await send(
        session ? `/api/organizations/classbook/sessions/${session.id}` : `/api/organizations/classbook/teams/${teamId}/sessions`,
        session ? "PUT" : "POST",
        { ...values, startTime: values.startTime || null },
      );
      if (response.status === 401) return router.replace("/login");
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { error?: string; field?: string } | null;
        const code = body?.error ?? "";
        const fieldErrors: Record<string, string> = {
          date: t("Kies een geldige datum.", "Geçerli bir tarih seçin."),
          startTime: t("Gebruik een beginuur zoals 10:00.", "10:00 gibi bir başlangıç saati kullanın."),
          topic: t("Vul een onderwerp in van hoogstens 120 tekens, op één regel en zonder speciale tekens.", "En fazla 120 karakterlik, tek satırlık ve özel karakter içermeyen bir konu girin."),
          summary: t("De lesnotitie is te lang of bevat ongeldige tekens.", "Ders notu çok uzun veya geçersiz karakterler içeriyor."),
          homework: t("Het huiswerk is te lang of bevat ongeldige tekens.", "Ödev çok uzun veya geçersiz karakterler içeriyor."),
        };
        setError(code === "future_attendance"
          ? t("Deze les heeft al aanwezigheid en kan niet naar een dag in de toekomst.", "Bu dersin yoklaması var; gelecekteki bir güne taşınamaz.")
          : response.status === 400
            ? fieldErrors[body?.field ?? ""] ?? t("Controleer de velden: een datum en een onderwerp zijn verplicht.", "Alanları kontrol edin: tarih ve konu zorunludur.")
            : t("De les kon niet worden opgeslagen. Probeer het opnieuw.", "Ders kaydedilemedi. Tekrar deneyin."));
        return;
      }
      onSaved(values.date);
    } catch {
      setError(t("De les kon niet worden opgeslagen. Probeer het opnieuw.", "Ders kaydedilemedi. Tekrar deneyin."));
    } finally {
      setPending(false);
    }
  }

  return (
    <CourseBuilderDialog open title={session ? t("Les bewerken", "Dersi düzenle") : t("Les toevoegen", "Ders ekle")}
      pending={pending} dirty={dirty} onClose={onClose}>
      {(close) => (
        <form className="course-form classbook-form" onSubmit={submit}>
          <div className="classbook-form-row">
            <div className="form-field">
              <label>{t("Datum", "Tarih")}
                <input type="date" required value={values.date} disabled={pending} onChange={(event) => set("date", event.currentTarget.value)} />
              </label>
            </div>
            <div className="form-field">
              <label>{t("Beginuur (optioneel)", "Başlangıç saati (isteğe bağlı)")}
                <input type="time" value={values.startTime} disabled={pending} onChange={(event) => set("startTime", event.currentTarget.value)} />
              </label>
            </div>
          </div>
          <div className="form-field">
            <label>{t("Onderwerp", "Konu")}
              <input required maxLength={CLASSBOOK_LIMITS.topicMax} value={values.topic} disabled={pending}
                placeholder={t("bv. Sura Al-Fatiha", "örn. Fatiha suresi")} onChange={(event) => set("topic", event.currentTarget.value)} />
            </label>
          </div>
          <div className="form-field">
            <label>{t("Wat hebben jullie gedaan? (optioneel)", "Neler yaptınız? (isteğe bağlı)")}
              <textarea rows={4} maxLength={CLASSBOOK_LIMITS.summaryMax} value={values.summary} disabled={pending}
                onChange={(event) => set("summary", event.currentTarget.value)} />
            </label>
          </div>
          <div className="form-field">
            <label>{t("Huiswerk (optioneel)", "Ödev (isteğe bağlı)")}
              <textarea rows={2} maxLength={CLASSBOOK_LIMITS.homeworkMax} value={values.homework} disabled={pending}
                onChange={(event) => set("homework", event.currentTarget.value)} />
            </label>
          </div>
          <p className="classbook-muted">{t("Leerlingen en hun ouders zien het onderwerp, wat jullie gedaan hebben en het huiswerk.", "Öğrenciler ve velileri konuyu, yapılanları ve ödevi görür.")}</p>
          {error && <p role="alert" className="field-error">{error}</p>}
          <div className="form-actions">
            <button className="secondary-action" type="button" onClick={close} disabled={pending}>{t("Annuleren", "İptal")}</button>
            <button className="primary-action" type="submit" disabled={pending}>{t("Opslaan", "Kaydet")}</button>
          </div>
        </form>
      )}
    </CourseBuilderDialog>
  );
}

function DeleteDialog({ session, canDeleteRecorded, onClose, onDeleted }: {
  session: ClassSessionView;
  canDeleteRecorded: boolean;
  onClose(): void;
  onDeleted(): void;
}) {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const recorded = session.attendanceTakenAt !== null;
  const blocked = recorded && !canDeleteRecorded;

  async function confirm() {
    if (pending || blocked) return;
    setPending(true);
    setError("");
    try {
      const response = await send(`/api/organizations/classbook/sessions/${session.id}`, "DELETE");
      if (response.status === 401) return router.replace("/login");
      const code = response.ok ? "" : await errorCode(response);
      if (response.ok || code === "class_session_not_found") return onDeleted();
      setError(code === "recorded_session"
        ? t("Alleen een schoolbeheerder of de directeur kan een les met aanwezigheid verwijderen.", "Yoklaması olan bir dersi yalnızca okul yöneticisi veya müdür silebilir.")
        : t("De les kon niet worden verwijderd. Probeer het opnieuw.", "Ders silinemedi. Tekrar deneyin."));
    } catch {
      setError(t("De les kon niet worden verwijderd. Probeer het opnieuw.", "Ders silinemedi. Tekrar deneyin."));
    } finally {
      setPending(false);
    }
  }

  return (
    <CourseBuilderDialog open size="confirmation" title={t("Les verwijderen", "Dersi sil")} description={session.topic} pending={pending} onClose={onClose}>
      {(close) => (
        <div className="course-form">
          <p>{blocked
            ? t("Van deze les is de aanwezigheid al opgenomen. Alleen een schoolbeheerder of de directeur kan ze verwijderen.", "Bu dersin yoklaması alındı. Yalnızca okul yöneticisi veya müdür silebilir.")
            : recorded
              ? t("Van deze les is de aanwezigheid al opgenomen. Verwijderen wist ook de aanwezigheid en de XP die leerlingen ervoor kregen.", "Bu dersin yoklaması alındı. Silmek yoklamayı ve öğrencilerin bunun için aldığı XP'yi de siler.")
              : t("De les verdwijnt uit het klasboek en uit het weekoverzicht van de leerlingen.", "Ders, sınıf defterinden ve öğrencilerin haftalık özetinden kaldırılır.")}</p>
          {error && <p role="alert" className="field-error">{error}</p>}
          <div className="form-actions">
            <button className="secondary-action" type="button" onClick={close} disabled={pending}>{blocked ? t("Sluiten", "Kapat") : t("Annuleren", "İptal")}</button>
            {!blocked && <button className="destructive-action" type="button" onClick={confirm} disabled={pending}>{t("Verwijderen", "Sil")}</button>}
          </div>
        </div>
      )}
    </CourseBuilderDialog>
  );
}

type Row = { membershipId: string; name: string; status: ClassAttendanceStatus | null; note: string; inClass: boolean };

function AttendanceDialog({ session, learners, today, onClose, onSaved }: {
  session: ClassSessionView;
  learners: ClassbookTeamWeek["learners"];
  today: string;
  onClose(): void;
  onSaved(): void;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const initial = useMemo<Row[]>(() => {
    const recorded = new Map(session.attendance.map((entry) => [entry.membershipId, entry]));
    const inClass = new Set(learners.map((learner) => learner.membershipId));
    const rows: Row[] = learners.map((learner) => {
      const entry = recorded.get(learner.membershipId);
      return { membershipId: learner.membershipId, name: learner.name, status: entry?.status ?? null, note: entry?.note ?? "", inClass: true };
    });
    for (const entry of session.attendance) {
      if (!inClass.has(entry.membershipId)) rows.push({ membershipId: entry.membershipId, name: entry.name, status: entry.status, note: entry.note ?? "", inClass: false });
    }
    return rows.sort((a, b) => a.name.localeCompare(b.name, "nl"));
  }, [session, learners]);
  const [rows, setRows] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);
  const missing = rows.filter((row) => row.status === null).length;
  const update = (membershipId: string, change: Partial<Row>) =>
    setRows((current) => current.map((row) => row.membershipId === membershipId ? { ...row, ...change } : row));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const entries = rows.filter((row) => row.status !== null).map((row) => ({ membershipId: row.membershipId, status: row.status, note: row.note || null }));
    if (entries.length === 0) {
      setError(t("Kies voor minstens één leerling een stand.", "En az bir öğrenci için bir durum seçin."));
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await send(`/api/organizations/classbook/sessions/${session.id}/attendance`, "PUT", { entries });
      if (response.status === 401) return router.replace("/login");
      if (!response.ok) {
        const code = await errorCode(response);
        setError(code === "future_session"
          ? t("Aanwezigheid kan pas vanaf de lesdag.", "Yoklama ancak ders gününden itibaren alınabilir.")
          : code === "invalid_learners"
            ? t("Een leerling zit niet (meer) in deze klas. Vernieuw de pagina.", "Bir öğrenci artık bu sınıfta değil. Sayfayı yenileyin.")
            : t("De aanwezigheid kon niet worden opgeslagen. Probeer het opnieuw.", "Yoklama kaydedilemedi. Tekrar deneyin."));
        return;
      }
      onSaved();
    } catch {
      setError(t("De aanwezigheid kon niet worden opgeslagen. Probeer het opnieuw.", "Yoklama kaydedilemedi. Tekrar deneyin."));
    } finally {
      setPending(false);
    }
  }

  return (
    <CourseBuilderDialog open size="drawer" title={t("Aanwezigheid", "Yoklama")}
      description={`${session.topic} · ${formatClassbookDay(session.date, language)}`} pending={pending} dirty={dirty} onClose={onClose}>
      {(close) => (
        <form className="course-form classbook-attendance" onSubmit={submit}>
          {session.date > today ? (
            <p role="alert" className="field-error">{t("Aanwezigheid kan pas vanaf de lesdag.", "Yoklama ancak ders gününden itibaren alınabilir.")}</p>
          ) : rows.length === 0 ? (
            <p>{t("Er zitten nog geen leerlingen in deze klas.", "Bu sınıfta henüz öğrenci yok.")}</p>
          ) : (
            <>
              <div className="classbook-attendance__bar">
                <button className="secondary-action" type="button" disabled={pending || missing === 0}
                  onClick={() => setRows((current) => current.map((row) => row.status ? row : { ...row, status: "PRESENT" }))}>
                  {t("Iedereen zonder stand aanwezig", "Durumu olmayan herkes var")}
                </button>
                <span className="classbook-muted" aria-live="polite">
                  {missing === 0 ? t("Iedereen heeft een stand.", "Herkesin bir durumu var.") : t(`${missing} zonder stand`, `${missing} öğrencinin durumu yok`)}
                </span>
              </div>
              <ul className="classbook-attendance__list">
                {rows.map((row) => (
                  <li key={row.membershipId} className="classbook-attendance__row">
                    <fieldset disabled={pending}>
                      <legend>{row.name}{!row.inClass && <span className="classbook-muted"> · {t("niet meer in de klas", "artık sınıfta değil")}</span>}</legend>
                      <div className="classbook-status-choice">
                        {classAttendanceStatuses.map((status) => (
                          <label key={status} data-status={status}>
                            <input type="radio" name={`status-${row.membershipId}`} value={status} checked={row.status === status}
                              onChange={() => update(row.membershipId, { status })} />
                            <span>{classAttendanceStatusLabel(status, language)}</span>
                          </label>
                        ))}
                      </div>
                      <label className="classbook-note">
                        <span className="visually-hidden">{t(`Opmerking voor ${row.name}`, `${row.name} için not`)}</span>
                        <input value={row.note} maxLength={CLASSBOOK_LIMITS.noteMax} placeholder={t("Opmerking (optioneel, zichtbaar voor ouders)", "Not (isteğe bağlı, veliler görür)")}
                          onChange={(event) => update(row.membershipId, { note: event.currentTarget.value })} />
                      </label>
                    </fieldset>
                  </li>
                ))}
              </ul>
            </>
          )}
          {error && <p role="alert" className="field-error">{error}</p>}
          <div className="form-actions">
            <button className="secondary-action" type="button" onClick={close} disabled={pending}>{t("Annuleren", "İptal")}</button>
            <button className="primary-action" type="submit" disabled={pending || rows.length === 0 || session.date > today}>{t("Aanwezigheid opslaan", "Yoklamayı kaydet")}</button>
          </div>
        </form>
      )}
    </CourseBuilderDialog>
  );
}
