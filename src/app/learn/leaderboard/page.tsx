import { PageHeader } from "@/components/page-header";
import { interfaceText, interfaceNumber, interfaceLocale } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { getLearnerAwardProfileStore } from "@/lib/learner-award-profile-server";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import "../courses.css";
import "./leaderboard.css";

export async function generateMetadata() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  return { title: t("Scorebord | LMS Platform", "Liderlik tablosu | LMS Platform") };
}
export const dynamic = "force-dynamic";

type LeaderboardMembers = NonNullable<Awaited<ReturnType<Awaited<ReturnType<typeof getLearnerAwardProfileStore>>["getLeaderboard"]>>>["members"];

function rankMembers(members: LeaderboardMembers, locale: string) {
  const entries = members.map(({ awards, ...member }) => {
    const badges = awards.filter(({ kind }) => kind === "BADGE").length;
    return { ...member, badges, certificates: awards.length - badges, total: awards.length };
  }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, locale) || a.id.localeCompare(b.id));

  let rank = 0;
  return entries.map((entry, index) => {
    if (entry.total !== entries[index - 1]?.total) rank = index + 1;
    return { ...entry, rank };
  });
}

function ColumnIcon({ name, label }: { name: UiIconName; label: string }) {
  return <span className="ranking-column-icon" title={label}>
    <UiIcon name={name} />
    <span className="visually-hidden">{label}</span>
  </span>;
}

export default async function LearnerLeaderboardPage() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const locale = interfaceLocale(language);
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

  const entries = rankMembers(board.members, locale);
  const title = t("Scorebord", "Liderlik tablosu");
  return (
    <LearnerShell leaderboard>
      <PageHeader title={title} eyebrow={t("Prestaties", "Başarılar")}
        description={t("Deelnemers gerangschikt op hun totaal aantal badges en certificaten.", "Katılımcılar rozet ve sertifika toplamına göre sıralanır.")} />
      {entries.length === 0 ? (
        <p>{t("Er zijn nog geen badges of certificaten behaald.", "Henüz rozet veya sertifika kazanılmadı.")}</p>
      ) : (
        <div className="learner-ranking">
          <table aria-label={title}>
            <thead>
              <tr>
                <th scope="col" className="ranking-place"><span aria-hidden="true">#</span><span className="visually-hidden">{t("Plaats", "Sıra")}</span></th>
                <th scope="col" className="ranking-identity"><ColumnIcon name="person" label={t("Naam", "Ad soyad")} /></th>
                <th scope="col" className="ranking-count"><ColumnIcon name="badge" label={t("Badges", "Rozetler")} /></th>
                <th scope="col" className="ranking-count"><ColumnIcon name="certificate" label={t("Certificaten", "Sertifikalar")} /></th>
                <th scope="col" className="ranking-count ranking-combined" aria-sort="descending"><ColumnIcon name="trophy" label={t("Totaal", "Toplam")} /></th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const own = entry.id === board.viewerId;
                return (
                  <tr key={entry.id} data-own={own || undefined}>
                    <td className="ranking-place"><span data-rank={entry.rank}>{format(entry.rank)}</span></td>
                    <th scope="row" className="ranking-identity">
                      <Link className="learner-text-link" href={own ? "/learn/profile" : `/learn/profiles/${entry.id}`} prefetch={false}>{entry.name}</Link>
                      {own ? <span className="ranking-own">{t(" (jij)", " (siz)")}</span> : null}
                    </th>
                    <td className="ranking-count">{format(entry.badges)}</td>
                    <td className="ranking-count">{format(entry.certificates)}</td>
                    <td className="ranking-count ranking-combined">{format(entry.total)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </LearnerShell>
  );
}
