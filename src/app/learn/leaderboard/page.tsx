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

export const metadata = { title: "Scorebord | LMS Platform" };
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

function Ranking({ id, title, kind, board }: { id: string; title: string; kind: CourseAwardKind; board: Leaderboard }) {
  const entries = rankMembers(board.members, kind);
  return (
    <section className="learner-ranking" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {entries.length === 0 ? <p>{kind === "BADGE" ? "Er zijn nog geen badges gedeeld." : "Er zijn nog geen certificaten gedeeld."}</p> : (
        <table aria-labelledby={id}>
          <thead>
            <tr><th scope="col">Plaats</th><th scope="col">Medewerker en cursussen</th><th scope="col">Aantal</th></tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              const own = entry.id === board.viewerId;
              return (
                <tr key={entry.id}>
                  <td className="ranking-place" data-rank={entry.rank}><span>{entry.rank}</span></td>
                  <td>
                    <div className="ranking-person">
                      <LearnerAvatar name={entry.name} photoUrl={entry.photoUrl} />
                      <div>
                        <Link className="learner-text-link" href={own ? "/learn/profile" : `/learn/profiles/${entry.id}`} prefetch={false}>{entry.name}</Link>
                        {own ? <span className="ranking-own"> (jij)</span> : null}
                      </div>
                    </div>
                    <ul>{entry.courses.map((course, index) => <li key={index}>{course}</li>)}</ul>
                  </td>
                  <td className="ranking-count">{entry.courses.length}</td>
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
      <header className="ranking-header">
        <h1>Scorebord</h1>
        <p>Bekijk de gedeelde badges en certificaten in jouw organisatie.</p>
        <nav className="course-section-nav" aria-label="Ranglijsten">
          <a href="#badges">Badges</a>
          <a href="#certificaten">Certificaten</a>
        </nav>
      </header>
      <Ranking id="badges" title="Badges" kind="BADGE" board={board} />
      <Ranking id="certificaten" title="Certificaten" kind="CERTIFICATE" board={board} />
    </LearnerShell>
  );
}
