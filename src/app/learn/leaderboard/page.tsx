import { PageHeader } from "@/components/page-header";
import { interfaceText, interfaceNumber, interfaceLocale } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { LearnerLevelBadge } from "@/components/learner-level";
import { getLearnerAwardProfileStore } from "@/lib/learner-award-profile-server";
import { parseLeaderboardPeriod, rankXpLeaderboard, type RankedXpMember } from "@/lib/learner-xp-core";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import "../courses.css";
import "./leaderboard.css";

export async function generateMetadata() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  return { title: t("Scorebord | Kademe", "Liderlik tablosu | Kademe") };
}
export const dynamic = "force-dynamic";

function ColumnIcon({ name, label }: { name: UiIconName; label: string }) {
  return <span className="ranking-column-heading">
    <span className="ranking-column-icon" aria-hidden="true"><UiIcon name={name} /></span>
    <span className="ranking-column-label">{label}</span>
  </span>;
}

export default async function LearnerLeaderboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const locale = interfaceLocale(language);
  const period = parseLeaderboardPeriod((await searchParams).periode);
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

  const { top, own } = rankXpLeaderboard(board.members, period, board.viewerId, locale);
  const viewerRanked = Boolean(own) || top.some((entry) => entry.id === board.viewerId);
  const title = t("Scorebord", "Liderlik tablosu");
  const periods = [
    ["week", t("Deze week", "Bu hafta")],
    ["all", t("Altijd", "Tüm zamanlar")],
  ] as const;

  function row(entry: RankedXpMember) {
    const isOwn = entry.id === board!.viewerId;
    return (
      <tr key={entry.id} data-own={isOwn || undefined}>
        <td className="ranking-place"><span data-rank={entry.rank}>{format(entry.rank)}</span></td>
        <th scope="row" className="ranking-identity">
          <Link className="learner-text-link" href={isOwn ? "/learn/profile" : `/learn/profiles/${entry.id}`} prefetch={false}>{entry.name}</Link>
          {isOwn ? <span className="ranking-own">{t(" (jij)", " (siz)")}</span> : null}
        </th>
        <td className="ranking-count"><LearnerLevelBadge level={entry.level} language={language} /></td>
        <td className="ranking-count ranking-combined">{format(entry.points)}</td>
      </tr>
    );
  }

  return (
    <LearnerShell leaderboard>
      <PageHeader title={title} eyebrow={t("Prestaties", "Başarılar")}
        description={t(
          "Leerlingen verdienen XP met lessen, quizzen, opdrachten, badges, certificaten en aanwezigheid in het klasboek. Je ziet de top 10 en je eigen plaats.",
          "Öğrenciler dersler, testler, ödevler, rozetler, sertifikalar ve sınıf defterindeki devamla XP kazanır. İlk 10'u ve kendi sıranızı görürsünüz.",
        )} />
      <nav className="ranking-periods" aria-label={t("Periode", "Dönem")}>
        {periods.map(([value, label]) => (
          <Link key={value} href={`/learn/leaderboard?periode=${value}`} prefetch={false}
            aria-current={period === value ? "page" : undefined}>{label}</Link>
        ))}
      </nav>
      {top.length === 0 ? (
        <p>{period === "week"
          ? t("Deze week is er nog geen XP verdiend.", "Bu hafta henüz XP kazanılmadı.")
          : t("Er is nog geen XP verdiend.", "Henüz XP kazanılmadı.")}</p>
      ) : (
        <div className="learner-ranking">
          <table aria-label={title}>
            <thead>
              <tr>
                <th scope="col" className="ranking-place"><span aria-hidden="true">#</span><span className="visually-hidden">{t("Plaats", "Sıra")}</span></th>
                <th scope="col" className="ranking-identity"><ColumnIcon name="person" label={t("Naam", "Ad soyad")} /></th>
                <th scope="col" className="ranking-count"><ColumnIcon name="badge" label={t("Level", "Seviye")} /></th>
                <th scope="col" className="ranking-count ranking-combined" aria-sort="descending"><ColumnIcon name="trophy" label="XP" /></th>
              </tr>
            </thead>
            <tbody>{top.map(row)}</tbody>
            {own ? <tbody className="ranking-own-section">{row(own)}</tbody> : null}
          </table>
        </div>
      )}
      {top.length > 0 && !viewerRanked ? (
        <p className="ranking-own-note">{period === "week"
          ? t("Je hebt deze week nog geen XP verdiend.", "Bu hafta henüz XP kazanmadınız.")
          : t("Je hebt nog geen XP verdiend.", "Henüz XP kazanmadınız.")}</p>
      ) : null}
    </LearnerShell>
  );
}
