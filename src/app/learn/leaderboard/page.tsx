import { PageHeader } from "@/components/page-header";
import { interfaceText, interfaceNumber } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LearnerAvatar } from "@/components/learner-award-card";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import type { CourseAwardKind } from "@/generated/prisma/enums";
import type { createLearnerAwardProfileStore } from "@/lib/learner-award-profile-prisma-store";
import { getLearnerAwardProfileStore } from "@/lib/learner-award-profile-server";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import "./leaderboard.css";

export async function generateMetadata() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  return { title: t("Scorebord | LMS Platform", "Liderlik tablosu | LMS Platform") };
}
export const dynamic = "force-dynamic";

type Leaderboard = NonNullable<Awaited<ReturnType<ReturnType<typeof createLearnerAwardProfileStore>["getLeaderboard"]>>>;

function rankMembers(members: Leaderboard["members"], kind: CourseAwardKind) {
  const entries = members
    .map(({ awards, ...member }) => ({
      ...member,
      courses: awards.filter((award) => award.kind === kind).map((award) => award.courseTitle),
    }))
    .filter(({ courses }) => courses.length > 0)
    .sort((a, b) => b.courses.length - a.courses.length
      || a.name.localeCompare(b.name, "nl-BE") || a.id.localeCompare(b.id));
  let rank = 0;
  return entries.map((entry, index) => {
    if (entry.courses.length !== entries[index - 1]?.courses.length) rank = index + 1;
    return { ...entry, rank };
  });
}

async function Ranking({ id, title, kind, board }: { id: string; title: string; kind: CourseAwardKind; board: Leaderboard }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const entries = rankMembers(board.members, kind);
  return (
    <section className="learner-ranking" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {entries.length === 0 ? <p>{kind === "BADGE" ? t("Er zijn nog geen badges gedeeld.", "Henüz rozet paylaşılmadı.") : t("Er zijn nog geen certificaten gedeeld.", "Henüz sertifika paylaşılmadı.")}</p> : (
        <table className="tile-table" role="table" aria-labelledby={id}>
          <thead>
            <tr role="row"><th scope="col">{t("Plaats", "Sıra")}</th><th scope="col">{t("Medewerker en cursussen", "Çalışan ve kurslar")}</th><th scope="col">{t("Aantal", "Adet")}</th></tr>
          </thead>
          <tbody role="rowgroup">
            {entries.map((entry) => {
              const own = entry.id === board.viewerId;
              return (
                <tr key={entry.id} role="row">
                  <td role="cell" className="ranking-place" data-rank={entry.rank}><span>{format(entry.rank)}</span></td>
                  <td role="cell" className="ranking-identity">
                    <div className="ranking-person">
                      <LearnerAvatar name={entry.name} photoUrl={entry.photoUrl} />
                      <div>
                        <Link className="learner-text-link" href={own ? "/learn/profile" : `/learn/profiles/${entry.id}`} prefetch={false}>{entry.name}</Link>
                        {own ? <span className="ranking-own">{t(" (jij)", " (siz)")}</span> : null}
                      </div>
                    </div>
                    <ul>{entry.courses.map((course, index) => <li key={index}>{course}</li>)}</ul>
                  </td>
                  <td role="cell" className="ranking-count"><span className="tile-label" aria-hidden="true">{t("Aantal", "Adet")}</span><span className="ranking-total">{format(entry.courses.length)}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default async function LearnerLeaderboardPage() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const access = await resolvePortalAccess(getTenantContext);
  if (access.destination === "forbidden" || access.destination === "unavailable") {
    return <PortalAccessNotice reason={access.destination} />;
  }
  if (access.destination !== "/learn") redirect(access.destination);

  let board;
  try {
    board = await (await getLearnerAwardProfileStore()).getLeaderboard(access.tenant);
  } catch {
    return <PortalAccessNotice reason="unavailable" />;
  }
  if (!board) return <PortalAccessNotice reason="forbidden" />;

  return (
    <LearnerShell leaderboard>
      <div className="ranking-header">
        <PageHeader title={t("Scorebord", "Liderlik tablosu")} eyebrow={t("Prestaties", "Başarılar")} />
        <p>{t("Bekijk de gedeelde badges en certificaten in jouw organisatie.", "Kuruluşunuzdaki paylaşılan rozetleri ve sertifikaları görüntüleyin.")}</p>
        <nav className="course-section-nav" aria-label={t("Ranglijsten", "Sıralamalar")}>
          <a href="#badges">{t("Badges", "Rozetler")}</a>
          <a href="#certificaten">{t("Certificaten", "Sertifikalar")}</a>
        </nav>
      </div>
      <Ranking id="badges" title={t("Badges", "Rozetler")} kind="BADGE" board={board} />
      <Ranking id="certificaten" title={t("Certificaten", "Sertifikalar")} kind="CERTIFICATE" board={board} />
    </LearnerShell>
  );
}
