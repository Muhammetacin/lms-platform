import Link from "next/link";
import { redirect } from "next/navigation";
import { LearnerShell } from "@/components/learner-shell";
import { PageHeader } from "@/components/page-header";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { StatusBadge } from "@/components/status-badge";
import { UiIcon } from "@/components/ui-icon";
import type { ClassAttendanceStatus } from "@/generated/prisma/enums";
import {
  addDays, brusselsToday, classAttendanceStatusLabel, classAttendanceStatuses, dateFromIso, parseIsoDate, weekRange,
  type LearnerClassSession, type LearnerClassbookWeek,
} from "@/lib/classbook-core";
import { getClassbookStore } from "@/lib/classbook-server";
import { interfaceLocale, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import "../courses.css";
import "./klasboek.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Klasboek | Kademe", "Sınıf defteri | Kademe") };
}

export const dynamic = "force-dynamic";

const tone: Record<ClassAttendanceStatus, "positive" | "warning" | "neutral" | "negative"> = {
  PRESENT: "positive", LATE: "warning", EXCUSED: "neutral", ABSENT: "negative",
};

function day(date: string, language: InterfaceLanguage) {
  const text = new Intl.DateTimeFormat(interfaceLocale(language), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(dateFromIso(date));
  return text.charAt(0).toLocaleUpperCase(interfaceLocale(language)) + text.slice(1);
}

function weekLabel(start: string, end: string, language: InterfaceLanguage) {
  return new Intl.DateTimeFormat(interfaceLocale(language), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .formatRange(dateFromIso(start), dateFromIso(end));
}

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
    const store = await getClassbookStore();
    enabled = await store.isEnabled(access.tenant.organizationId);
    if (enabled) week = await store.learnerWeek(access.tenant.organizationId, access.tenant.userId, range.start, range.end, today);
  } catch {
    return <PortalAccessNotice reason="unavailable" />;
  }
  // Without the module the page does not exist for the school.
  if (!enabled) redirect("/learn");
  if (!week) return <PortalAccessNotice reason="forbidden" />;

  const isThisWeek = today >= week.week.start && today <= week.week.end;
  const byTeam = new Map<string, { name: string; sessions: LearnerClassSession[] }>();
  for (const team of week.teams) byTeam.set(team.id, { name: team.name, sessions: [] });
  for (const session of week.sessions) {
    const entry = byTeam.get(session.team.id) ?? { name: session.team.name, sessions: [] };
    entry.sessions.push(session);
    byTeam.set(session.team.id, entry);
  }
  const groups = [...byTeam.entries()];
  const total = classAttendanceStatuses.reduce((sum, status) => sum + week.schoolYear.counts[status], 0);
  const href = (date: string) => `/learn/klasboek?week=${date}`;
  // Geen link naar een week buiten het geldige datumbereik (2000-2100), anders valt de pagina stil terug.
  const previousWeek = parseIsoDate(addDays(week.week.start, -7)) ?? parseIsoDate(addDays(week.week.start, -1));
  const nextWeek = parseIsoDate(addDays(week.week.start, 7));

  return (
    <LearnerShell>
      <div className="learner-classbook">
        <PageHeader title={t("Klasboek", "Sınıf defteri")} eyebrow={t("Weekoverzicht", "Haftalık özet")}
          description={t(
            "Wat er in de les gedaan is, het huiswerk en je aanwezigheid, per week. Ook je ouders kunnen hier meekijken.",
            "Derste neler yapıldığı, ödevler ve devam durumun, hafta hafta. Velilerin de buradan takip edebilir.",
          )} />

        <nav className="classbook-week-nav learner-classbook__nav" aria-label={t("Week kiezen", "Hafta seç")}>
          {previousWeek && <Link className="secondary-action ui-action-with-icon" href={href(previousWeek)}>
            <UiIcon name="previous" />{t("Vorige week", "Önceki hafta")}
          </Link>}
          <strong className="classbook-week-label">{weekLabel(week.week.start, week.week.end, language)}</strong>
          {!isThisWeek && <Link className="secondary-action" href={href(today)}>{t("Deze week", "Bu hafta")}</Link>}
          {nextWeek && <Link className="secondary-action ui-action-with-icon" href={href(nextWeek)}>
            {t("Volgende week", "Sonraki hafta")}<UiIcon name="next" />
          </Link>}
        </nav>

        <section className="learner-classbook__year" aria-labelledby="classbook-year">
          <h2 id="classbook-year">{t("Mijn aanwezigheid dit schooljaar", "Bu öğretim yılındaki devam durumum")}</h2>
          {total === 0 ? (
            <p className="classbook-muted">{t("Nog geen aanwezigheid opgenomen sinds 1 september.", "1 Eylül'den bu yana henüz yoklama alınmadı.")}</p>
          ) : (
            <ul className="classbook-counts">
              {classAttendanceStatuses.map((status) => (
                <li key={status}><StatusBadge tone={tone[status]}>{week.schoolYear.counts[status]} × {classAttendanceStatusLabel(status, language)}</StatusBadge></li>
              ))}
            </ul>
          )}
        </section>

        {groups.length === 0 ? (
          <section className="classbook-empty" role="status">
            <h2>{t("Je zit nog in geen klas", "Henüz bir sınıfta değilsin")}</h2>
            <p>{t("Zodra je school je in een klas zet, zie je hier de lessen.", "Okulun seni bir sınıfa eklediğinde dersleri burada görürsün.")}</p>
          </section>
        ) : groups.map(([teamId, group]) => (
          <section key={teamId} className="learner-classbook__team" aria-labelledby={`klas-${teamId}`}>
            <h2 id={`klas-${teamId}`}>{group.name}</h2>
            {group.sessions.length === 0 ? (
              <p className="classbook-muted">{t("Geen lessen deze week.", "Bu hafta ders yok.")}</p>
            ) : (
              <ol className="classbook-sessions">
                {group.sessions.map((session) => {
                  const planned = session.date > today;
                  return (
                    <li key={session.id}>
                      <article className="classbook-session" aria-labelledby={`les-${session.id}`}>
                        <header>
                          <p className="classbook-session__day">
                            {day(session.date, language)}{session.startTime ? ` · ${session.startTime}` : ""}
                            {planned && <StatusBadge tone="info">{t("Gepland", "Planlandı")}</StatusBadge>}
                            {session.attendance && <StatusBadge tone={tone[session.attendance.status]}>{classAttendanceStatusLabel(session.attendance.status, language)}</StatusBadge>}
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
                          <div className="classbook-session__block classbook-homework">
                            <h4>{t("Huiswerk", "Ödev")}</h4>
                            <p>{session.homework}</p>
                          </div>
                        )}
                        {session.attendance?.note && (
                          <p className="classbook-muted">{t("Opmerking van de leraar", "Öğretmenin notu")}: {session.attendance.note}</p>
                        )}
                      </article>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        ))}
      </div>
    </LearnerShell>
  );
}
