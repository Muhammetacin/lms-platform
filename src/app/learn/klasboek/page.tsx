import Link from "next/link";
import { redirect } from "next/navigation";
import { LearnerShell } from "@/components/learner-shell";
import {
  ClassbookDayTile, ClassbookHomeworkLink, ClassbookWeekNav, attendanceStatusKind, classbookDay,
} from "@/components/classbook-ui";
import { KIconTile, KPageHeader, KStateCard, KStatusText } from "@/components/kademe-ui";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { UiIcon } from "@/components/ui-icon";
import {
  addDays, brusselsToday, classAttendanceStatusLabel, classAttendanceStatuses, hasHomework, parseIsoDate, weekRange,
  type LearnerClassSession, type LearnerClassbookWeek,
} from "@/lib/classbook-core";
import { getClassbookStore } from "@/lib/classbook-server";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import "../courses.css";
import "../../classbook-shared.css";
import "./klasboek.css";
import { logFailure } from "@/lib/log-failure";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Klasboek | Kademe", "Sınıf defteri | Kademe") };
}

export const dynamic = "force-dynamic";

/**
 * LMS-165 (#194): weekoverzicht van het klasboek voor de leerling en zijn ouders (via het leerlingaccount):
 * per klas de lessen van de week, ook geplande, met lesnotitie, huiswerk en alleen de eigen aanwezigheid.
 */
export default async function LearnerClassbookPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const params = await searchParams;
  const access = await resolvePortalAccess(getTenantContext);
  if (access.destination === "forbidden" || access.destination === "unavailable") return <PortalAccessNotice reason={access.destination} />;
  if (access.destination !== "/learn") redirect(access.destination);

  const today = brusselsToday(new Date());
  const range = weekRange((typeof params.week === "string" && parseIsoDate(params.week)) || today);
  let week: LearnerClassbookWeek | null = null;
  let enabled = false;
  try {
    const store = await getClassbookStore(access.tenant);
    enabled = await store.isEnabled(access.tenant.organizationId);
    if (enabled) week = await store.learnerWeek(access.tenant.organizationId, access.tenant.userId, range.start, range.end, today);
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/learn/klasboek" });
    return <PortalAccessNotice reason="unavailable" />;
  }
  // Without the module the page does not exist for the school.
  if (!enabled) redirect("/learn");
  if (!week) return <PortalAccessNotice reason="forbidden" />;

  const isThisWeek = today >= week.week.start && today <= week.week.end;
  const chosen = week.teams.find((team) => team.id === params.klas) ?? week.teams[0] ?? null;
  const sessions = chosen
    ? week.sessions.filter((session) => session.team.id === chosen.id)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? "").localeCompare(b.startTime ?? ""))
    : [];
  const klas = (id: string | undefined) => id && week.teams.length > 1 ? `&klas=${encodeURIComponent(id)}` : "";
  const href = (date: string) => `/learn/klasboek?week=${date}${klas(chosen?.id)}`;
  // Geen link naar een week buiten het geldige datumbereik (2000-2100), anders valt de pagina stil terug.
  const previousWeek = parseIsoDate(addDays(week.week.start, -7)) ?? parseIsoDate(addDays(week.week.start, -1));
  const nextWeek = parseIsoDate(addDays(week.week.start, 7));
  const upcoming = sessions.find((session) => session.date >= today) ?? null;
  const withHomework = [...sessions].reverse().find((session) => hasHomework(session) && session.date <= today) ?? sessions.find(hasHomework) ?? null;
  const dueSession = withHomework ? sessions.find((session) => session.date > withHomework.date) ?? null : null;

  return (
    <LearnerShell>
      <div className="learner-classbook">
        <div className="classbook-head">
          <KPageHeader title={t("Klasboek", "Sınıf defteri")} eyebrow={t("Mijn klas", "Sınıfım")}
            description={chosen ? chosen.name : t(
              "Wat er in de les gedaan is, het huiswerk en je aanwezigheid, per week. Ook je ouders kunnen hier meekijken.",
              "Derste neler yapıldığı, ödevler ve devam durumun, hafta hafta. Velilerin de buradan takip edebilir.",
            )} />
          <ClassbookWeekNav start={week.week.start} end={week.week.end} language={language}
            previousHref={previousWeek ? href(previousWeek) : null} nextHref={nextWeek ? href(nextWeek) : null}
            thisWeekHref={isThisWeek ? null : href(today)} />
        </div>

        {week.teams.length > 1 && (
          <nav className="classbook-tabs" aria-label={t("Klas kiezen", "Sınıf seç")}>
            {week.teams.map((team) => (
              <Link key={team.id} href={`/learn/klasboek?week=${week.week.start}&klas=${encodeURIComponent(team.id)}`}
                aria-current={team.id === chosen?.id ? "page" : undefined}>
                <UiIcon name="employees" />{team.name}
              </Link>
            ))}
          </nav>
        )}

        {!chosen ? (
          <KStateCard illustration="empty" title={t("Je zit nog in geen klas", "Henüz bir sınıfta değilsin")}
            text={t("Zodra je school je in een klas zet, zie je hier de lessen.", "Okulun seni bir sınıfa eklediğinde dersleri burada görürsün.")}
            help={t("Vraag het aan je leraar of schoolbeheerder.", "Öğretmenine veya okul yöneticisine sor.")} />
        ) : (
          <div className="classbook-layout">
            <section className="classbook-main" aria-label={chosen.name}>
              {withHomework && (
                <section className="classbook-homework-card" aria-labelledby="classbook-homework-title">
                  <KIconTile icon="pencil" tone="accent" size={40} />
                  <div className="classbook-homework-body">
                    <h2 id="classbook-homework-title">{t("Huiswerk", "Ödev")}</h2>
                    {dueSession && (
                      <p className="classbook-homework-due">
                        <UiIcon name="clock" />
                        {t(`Voor ${classbookDay(dueSession.date, language).toLocaleLowerCase("nl-BE")}`, `${classbookDay(dueSession.date, language)} gününe kadar`)}
                      </p>
                    )}
                    {withHomework.homework && <p className="classbook-homework-text">{withHomework.homework}</p>}
                    <ClassbookHomeworkLink module={withHomework.homeworkModule} language={language} />
                    <p className="classbook-homework-meta">
                      {t(`Bij de les van ${classbookDay(withHomework.date, language).toLocaleLowerCase("nl-BE")}`, `${classbookDay(withHomework.date, language)} dersinde verildi`)}
                    </p>
                  </div>
                </section>
              )}

              {upcoming && (
                <section className="classbook-next" aria-labelledby="classbook-next-title">
                  <KIconTile icon="calendar" size={40} />
                  <div>
                    <h2 id="classbook-next-title" className="classbook-next-label">
                      {upcoming.date === today ? t("Les van vandaag", "Bugünkü ders") : t("Volgende les", "Sonraki ders")}
                    </h2>
                    <p className="classbook-next-when">{classbookDay(upcoming.date, language)}{upcoming.startTime ? ` · ${upcoming.startTime}` : ""}</p>
                    <p className="classbook-next-topic">{upcoming.topic}</p>
                  </div>
                </section>
              )}

              <section className="classbook-week-card" aria-labelledby="classbook-week-title">
                <h2 id="classbook-week-title">{t("Lessen deze week", "Bu haftanın dersleri")}</h2>
                {sessions.length === 0 ? (
                  <div className="classbook-week-empty">
                    <p>{t("Geen lessen deze week.", "Bu hafta ders yok.")}</p>
                    {nextWeek && <Link className="secondary-action ui-action-with-icon" href={href(nextWeek)}>
                      {t("Naar volgende week", "Sonraki haftaya git")}<UiIcon name="next" />
                    </Link>}
                  </div>
                ) : (
                  <ol className="classbook-timeline">
                    {sessions.map((session) => <LearnerSession key={session.id} session={session} today={today} language={language} />)}
                  </ol>
                )}
              </section>
            </section>

            <section className="classbook-attendance-card" aria-labelledby="classbook-year">
              <h2 id="classbook-year">{t("Jouw aanwezigheid", "Derse katılımın")}</h2>
              <p className="classbook-muted">{t("Dit schooljaar, sinds 1 september", "Bu öğretim yılı, 1 Eylül'den beri")}</p>
              <ul className="classbook-tiles">
                {classAttendanceStatuses.map((status) => {
                  const count = week.schoolYear.counts[status];
                  return (
                    <li key={status} className="classbook-tile" data-zero={count === 0 ? "true" : undefined}>
                      <KStatusText status={count === 0 ? "info" : attendanceStatusKind[status]}>{classAttendanceStatusLabel(status, language)}</KStatusText>
                      <span className="classbook-tile-value">{count}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        )}
      </div>
    </LearnerShell>
  );
}

function LearnerSession({ session, today, language }: { session: LearnerClassSession; today: string; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const planned = session.date > today;
  return (
    <li className="classbook-timeline-item">
      <ClassbookDayTile date={session.date} today={today} language={language} />
      <article className="classbook-lesson" aria-labelledby={`les-${session.id}`}>
        <header className="classbook-lesson-head">
          <div>
            <h3 id={`les-${session.id}`}>{session.topic}</h3>
            <p className="classbook-lesson-when">{classbookDay(session.date, language)}{session.startTime ? ` · ${session.startTime}` : ""}</p>
          </div>
          {session.attendance ? (
            <KStatusText status={attendanceStatusKind[session.attendance.status]}>{classAttendanceStatusLabel(session.attendance.status, language)}</KStatusText>
          ) : planned ? (
            <span className="classbook-planned"><UiIcon name="calendar" />{t("Gepland", "Planlandı")}</span>
          ) : null}
        </header>
        {session.summary && (
          <div className="classbook-lesson-block">
            <h4>{t("Wat we deden", "Neler yaptık")}</h4>
            <p>{session.summary}</p>
          </div>
        )}
        {hasHomework(session) && (
          <div className="classbook-lesson-block">
            <h4>{t("Huiswerk", "Ödev")}</h4>
            {session.homework && <p>{session.homework}</p>}
            <ClassbookHomeworkLink module={session.homeworkModule} language={language} />
          </div>
        )}
        {session.attendance?.note && (
          <div className="classbook-teacher-note">
            <span className="classbook-avatar" aria-hidden="true"><UiIcon name="person" /></span>
            <div>
              <p className="classbook-teacher-note-label">{t("Notitie van de leraar", "Öğretmenin notu")}</p>
              <p>{session.attendance.note}</p>
            </div>
          </div>
        )}
      </article>
    </li>
  );
}
