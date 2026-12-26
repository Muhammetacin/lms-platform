"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { CourseBuilderDialog } from "@/components/course-builder-dialog";
import { CourseBuilderToastRegion, announceCourseBuilderToast } from "@/components/course-builder-toast-region";
import { useInterfaceLanguage } from "@/components/interface-language";
import {
  ClassbookAttendanceCounts, ClassbookDayTile, ClassbookWeekNav, attendanceStatusIcon, classbookDay, classbookWeekday, initialsOf,
} from "@/components/classbook-ui";
import { KPageHeader, KStateCard, KStatusText } from "@/components/kademe-ui";
import { KMoreMenu } from "@/components/kademe-more-menu";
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

type SessionForm = { date: string; startTime: string; topic: string; summary: string; homework: string; homeworkModuleId: string };

function emptyForm(data: ClassbookTeamWeek, today: string): SessionForm {
  const inWeek = today >= data.week.start && today <= data.week.end;
  return { date: inWeek ? today : data.week.start, startTime: "", topic: "", summary: "", homework: "", homeworkModuleId: "" };
}

function formOf(session: ClassSessionView): SessionForm {
  return {
    date: session.date, startTime: session.startTime ?? "", topic: session.topic, summary: session.summary ?? "",
    homework: session.homework ?? "", homeworkModuleId: session.homeworkModule?.id ?? "",
  };
}

type Dialog =
  | { kind: "create" }
  | { kind: "edit"; session: ClassSessionView }
  | { kind: "delete"; session: ClassSessionView }
  | { kind: "attendance"; session: ClassSessionView };

/** LMS-164 (#194), Kademe 2.0 (v1.4.18, #214): het klasboek van één klas in één week. */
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
  const todays = data.sessions.filter((session) => session.date === today);
  const learnerCount = data.learners.length === 1
    ? t("1 leerling", "1 öğrenci")
    : t(`${data.learners.length} leerlingen`, `${data.learners.length} öğrenci`);

  return (
    <>
      <CourseBuilderToastRegion />
      <div className="classbook-head">
        <KPageHeader title={t("Klasboek", "Sınıf defteri")} eyebrow={t("Lesgeven", "Ders verme")}
          description={`${data.team.name} · ${learnerCount}`}
          actions={(
            <button className="secondary-action ui-action-with-icon" type="button" onClick={() => setDialog({ kind: "create" })}>
              <UiIcon name="plus" />{t("Les toevoegen", "Ders ekle")}
            </button>
          )} />
        <ClassbookWeekNav start={data.week.start} end={data.week.end} language={language}
          previousHref={href(data.team.id, addDays(data.week.start, -7))} nextHref={href(data.team.id, addDays(data.week.start, 7))}
          thisWeekHref={isThisWeek ? null : href(data.team.id, today)} />
      </div>

      {teams.length > 1 && teams.length <= 5 ? (
        <nav className="classbook-tabs" aria-label={t("Klas kiezen", "Sınıf seç")}>
          {teams.map((team) => (
            <Link key={team.id} href={href(team.id, data.week.start)} aria-current={team.id === data.team.id ? "page" : undefined}>
              <UiIcon name="employees" />{team.name}
            </Link>
          ))}
        </nav>
      ) : teams.length > 5 ? (
        <div className="classbook-team-picker">
          <label htmlFor="classbook-team">{t("Klas", "Sınıf")}</label>
          <select id="classbook-team" value={data.team.id} onChange={(event) => router.push(href(event.currentTarget.value, data.week.start))}>
            {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
          </select>
        </div>
      ) : null}

      {todays.map((session) => (
        <section key={session.id} className="classbook-today" aria-labelledby={`vandaag-${session.id}`}>
          <ClassbookDayTile date={session.date} today={today} language={language} />
          <div className="classbook-today-text">
            <p className="classbook-today-eyebrow">{t("Vandaag", "Bugün")}{session.startTime ? ` · ${session.startTime}` : ""}</p>
            <h2 id={`vandaag-${session.id}`}>{session.topic}</h2>
            <p className="classbook-today-meta">
              <UiIcon name="employees" />
              <span>
                {data.team.name} · {learnerCount}
                {" · "}{session.attendanceTakenAt ? t("aanwezigheid opgenomen", "yoklama alındı") : t("aanwezigheid nog niet opgenomen", "yoklama henüz alınmadı")}
              </span>
            </p>
          </div>
          {data.learners.length > 0 || session.attendance.length > 0 ? (
            <button className="primary-action ui-action-with-icon" type="button" onClick={() => setDialog({ kind: "attendance", session })}>
              <UiIcon name={session.attendanceTakenAt ? "pencil" : "checkCircle"} />
              {session.attendanceTakenAt ? t("Aanwezigheid aanpassen", "Yoklamayı düzenle") : t("Aanwezigheid opnemen", "Yoklama al")}
            </button>
          ) : null}
        </section>
      ))}

      <section className="classbook-week-card" aria-labelledby="classbook-week-title">
        <h2 id="classbook-week-title">{t("Lessen deze week", "Bu haftanın dersleri")}</h2>
        {data.sessions.length === 0 ? (
          <KStateCard illustration="empty" headingLevel={3} title={t("Geen lessen deze week", "Bu hafta ders yok")}
            text={t("Voeg een les toe, ook vooruit: leerlingen en ouders zien geplande lessen al in hun weekoverzicht.", "Ders ekleyin, önceden de olabilir: öğrenciler ve veliler planlanan dersleri haftalık özetlerinde görür.")}
            action={(
              <button className="primary-action ui-action-with-icon" type="button" onClick={() => setDialog({ kind: "create" })}>
                <UiIcon name="plus" />{t("Les toevoegen", "Ders ekle")}
              </button>
            )} />
        ) : (
          <ol className="classbook-rows">
            {data.sessions.map((session) => (
              <li key={session.id}>
                <SessionRow session={session} learners={data.learners.length} today={today}
                  onAttendance={() => setDialog({ kind: "attendance", session })}
                  onEdit={() => setDialog({ kind: "edit", session })}
                  onDelete={() => setDialog({ kind: "delete", session })} />
              </li>
            ))}
          </ol>
        )}
      </section>

      {dialog && (dialog.kind === "create" || dialog.kind === "edit") && (
        <SessionDialog key={dialog.kind === "edit" ? dialog.session.id : "new"} teamId={data.team.id} modules={data.modules}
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
        <AttendanceDialog session={dialog.session} team={data.team} learners={data.learners} today={today} onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            announceCourseBuilderToast({ title: t("Aanwezigheid opgeslagen", "Yoklama kaydedildi"), message: dialog.session.topic });
            router.refresh();
          }} />
      )}
    </>
  );
}

function SessionRow({ session, learners, today, onAttendance, onEdit, onDelete }: {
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
  const counts = Object.fromEntries(classAttendanceStatuses.map((status) => [status, session.attendance.filter((entry) => entry.status === status).length])) as Record<ClassAttendanceStatus, number>;
  const canTake = !future && (learners > 0 || session.attendance.length > 0);
  return (
    <article className="classbook-row" aria-labelledby={`les-${session.id}`}>
      <ClassbookDayTile date={session.date} today={today} language={language} />
      <div className="classbook-row-text">
        <h3 id={`les-${session.id}`}>{session.topic}</h3>
        <p className="classbook-row-when">{classbookDay(session.date, language)}{session.startTime ? ` · ${session.startTime}` : ""}</p>
        <div className="classbook-row-status">
          {session.attendanceTakenAt ? (
            <ClassbookAttendanceCounts counts={counts} language={language} label={t("Aanwezigheid", "Yoklama")} />
          ) : future ? (
            <KStatusText status="info">
              {t(`Gepland · aanwezigheid kan vanaf ${classbookWeekday(session.date, language)}`, `Planlandı · yoklama ${classbookWeekday(session.date, language)} gününden itibaren`)}
            </KStatusText>
          ) : learners === 0 ? (
            <KStatusText status="info">{t("Nog geen leerlingen in deze klas.", "Bu sınıfta henüz öğrenci yok.")}</KStatusText>
          ) : (
            <KStatusText status="waiting">
              {session.date === today ? t("Vandaag · ", "Bugün · ") : ""}{t("Aanwezigheid nog niet opgenomen", "Yoklama henüz alınmadı")}
            </KStatusText>
          )}
        </div>
        {session.summary && (
          <div className="classbook-row-block">
            <h4>{t("Wat we deden", "Neler yaptık")}</h4>
            <p>{session.summary}</p>
          </div>
        )}
        {(session.homework || session.homeworkModule) && (
          <div className="classbook-row-block">
            <h4>{t("Huiswerk", "Ödev")}</h4>
            {session.homework && <p>{session.homework}</p>}
            {session.homeworkModule && <p>{t("Module", "Modül")}: {session.homeworkModule.title} ({session.homeworkModule.courseTitle})</p>}
          </div>
        )}
      </div>
      <div className="classbook-row-actions">
        {canTake ? (
          <button className="secondary-action ui-action-with-icon" type="button" onClick={onAttendance}
            aria-label={`${session.attendanceTakenAt ? t("Aanwezigheid aanpassen", "Yoklamayı düzenle") : t("Aanwezigheid opnemen", "Yoklama al")}: ${session.topic}`}>
            <UiIcon name={session.attendanceTakenAt ? "pencil" : "checkCircle"} />
            {session.attendanceTakenAt ? t("Aanwezigheid aanpassen", "Yoklamayı düzenle") : t("Aanwezigheid opnemen", "Yoklama al")}
          </button>
        ) : null}
        <KMoreMenu label={`${t("Meer acties", "Diğer işlemler")}: ${session.topic}`}
          danger={(
            <button type="button" onClick={onDelete}>
              <UiIcon name="trash" />{t("Les verwijderen…", "Dersi sil…")}
            </button>
          )}>
          <button type="button" onClick={onEdit}>
            <UiIcon name="pencil" />{t("Les bewerken", "Dersi düzenle")}
          </button>
        </KMoreMenu>
      </div>
    </article>
  );
}

function SessionDialog({ teamId, modules, session, initial, onClose, onSaved }: {
  teamId: string;
  modules: ClassbookTeamWeek["modules"];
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
  const linked = session?.homeworkModule;
  // The chosen module stays in the list when its course is no longer assigned to the klas.
  const options = linked && !modules.some(({ id }) => id === linked.id) ? [{ ...linked, published: true }, ...modules] : modules;
  const courseTitles = [...new Set(options.map(({ courseTitle }) => courseTitle))];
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
          homeworkModuleId: t("Deze module hoort niet (meer) bij een cursus van de klas. Kies een andere module.", "Bu modül artık sınıfın bir kursuna ait değil. Başka bir modül seçin."),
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
          {options.length > 0 && (
            <div className="form-field">
              <label>{t("Module bij het huiswerk (optioneel)", "Ödevin modülü (isteğe bağlı)")}
                <select value={values.homeworkModuleId} disabled={pending} onChange={(event) => set("homeworkModuleId", event.currentTarget.value)}>
                  <option value="">{t("Geen module", "Modül yok")}</option>
                  {courseTitles.map((courseTitle) => (
                    <optgroup key={courseTitle} label={courseTitle}>
                      {options.filter((module) => module.courseTitle === courseTitle).map((module) => (
                        <option key={module.id} value={module.id}>
                          {module.title}{module.published ? "" : t(" (cursus nog niet gepubliceerd)", " (kurs henüz yayımlanmadı)")}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              <p className="classbook-muted">{t("Leerlingen krijgen een knop die deze module opent.", "Öğrenciler bu modülü açan bir düğme görür.")}</p>
            </div>
          )}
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

function AttendanceDialog({ session, team, learners, today, onClose, onSaved }: {
  session: ClassSessionView;
  team: ClassbookTeam;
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
  const filled = rows.length - missing;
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
    <CourseBuilderDialog open size="drawer" title={t("Aanwezigheid opnemen", "Yoklama al")}
      description={`${team.name} · ${classbookDay(session.date, language)} · ${session.topic}`} pending={pending} dirty={dirty} onClose={onClose}>
      {(close) => (
        <form className="course-form classbook-attendance" onSubmit={submit}>
          {session.date > today ? (
            <p role="alert" className="field-error">{t("Aanwezigheid kan pas vanaf de lesdag.", "Yoklama ancak ders gününden itibaren alınabilir.")}</p>
          ) : rows.length === 0 ? (
            <p>{t("Er zitten nog geen leerlingen in deze klas.", "Bu sınıfta henüz öğrenci yok.")}</p>
          ) : (
            <>
              <div className="classbook-attendance-summary">
                <div>
                  <p className="classbook-attendance-filled" aria-live="polite">
                    {t(`${filled} van ${rows.length} ingevuld`, `${rows.length} öğrenciden ${filled} tanesi dolduruldu`)}
                  </p>
                  <p className="classbook-muted">{t("Vult alleen leerlingen zonder keuze in.", "Yalnızca seçimi olmayan öğrencileri doldurur.")}</p>
                </div>
                <button className="secondary-action ui-action-with-icon" type="button" disabled={pending || missing === 0}
                  onClick={() => setRows((current) => current.map((row) => row.status ? row : { ...row, status: "PRESENT" }))}>
                  <UiIcon name="checkCircle" />{t("Iedereen aanwezig", "Herkes derste")}
                </button>
              </div>
              <ul className="classbook-attendance-list">
                {rows.map((row) => {
                  const showNote = (row.status !== null && row.status !== "PRESENT") || row.note !== "";
                  return (
                    <li key={row.membershipId} className="classbook-attendance-row">
                      <fieldset disabled={pending}>
                        <legend>
                          <span className="classbook-avatar" aria-hidden="true">{initialsOf(row.name)}</span>
                          <span className="classbook-attendance-name">{row.name}</span>
                          {!row.inClass && <span className="classbook-muted"> · {t("niet meer in de klas", "artık sınıfta değil")}</span>}
                          {row.status === null && <span className="classbook-attendance-open"><UiIcon name="clock" />{t("Nog geen keuze", "Henüz seçim yok")}</span>}
                        </legend>
                        <div className="classbook-status-choice">
                          {classAttendanceStatuses.map((status) => (
                            <label key={status} data-status={status}>
                              <input type="radio" name={`status-${row.membershipId}`} value={status} checked={row.status === status}
                                onChange={() => update(row.membershipId, { status })} />
                              <UiIcon name={attendanceStatusIcon[status]} />
                              <span>{classAttendanceStatusLabel(status, language)}</span>
                            </label>
                          ))}
                        </div>
                        {showNote && (
                          <label className="classbook-note">
                            <span className="classbook-note-label">{t("Opmerking (zichtbaar voor ouders)", "Not (veliler görür)")}</span>
                            <input value={row.note} maxLength={CLASSBOOK_LIMITS.noteMax} aria-label={t(`Opmerking voor ${row.name}`, `${row.name} için not`)}
                              onChange={(event) => update(row.membershipId, { note: event.currentTarget.value })} />
                            <span className="classbook-note-count">
                              {t(`${row.note.length} van ${CLASSBOOK_LIMITS.noteMax} tekens`, `${CLASSBOOK_LIMITS.noteMax} karakterden ${row.note.length}`)}
                            </span>
                          </label>
                        )}
                      </fieldset>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {error && <p role="alert" className="field-error">{error}</p>}
          <div className="form-actions classbook-attendance-actions">
            <button className="secondary-action" type="button" onClick={close} disabled={pending}>{t("Annuleren", "İptal")}</button>
            <button className="primary-action ui-action-with-icon" type="submit" disabled={pending || rows.length === 0 || session.date > today}>
              <UiIcon name="check" />{t("Aanwezigheid opslaan", "Yoklamayı kaydet")}
            </button>
          </div>
        </form>
      )}
    </CourseBuilderDialog>
  );
}
