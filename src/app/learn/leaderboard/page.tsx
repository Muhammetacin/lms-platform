import { PageHeader } from "@/components/page-header";
import { interfaceText, interfaceNumber, interfaceLocale } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { LearnerLevelBadge } from "@/components/learner-level";
import { KStateCard } from "@/components/kademe-ui";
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
  const query = await searchParams;
  const period = parseLeaderboardPeriod(query.periode);
  const requestedClass = typeof query.klas === "string" ? query.klas : undefined;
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

  const title = t("Scorebord", "Liderlik tablosu");
  // v1.4.10 (keuze 4): de school kan het scorebord uitzetten; anders zie je alleen je eigen klas.
  if (!board.enabled || board.classes.length === 0) {
    return (
      <LearnerShell leaderboard>
        <PageHeader title={title} eyebrow={t("Prestaties", "Başarılar")} />
        <KStateCard illustration="off" titleId="leaderboard-state" headingLevel={2}
          title={board.enabled ? t("Je zit nog niet in een klas", "Henüz bir sınıfta değilsin") : t("Het scorebord staat uit", "Liderlik tablosu kapalı")}
          text={board.enabled
            ? t("Het scorebord vergelijkt je met je klasgenoten. Zodra je in een klas zit, zie je het hier.", "Liderlik tablosu seni sınıf arkadaşlarınla karşılaştırır. Bir sınıfa girince burada görürsün.")
            : t("Je school heeft het scorebord uitgezet. Je XP, level en trofeeën zie je wel op je profiel.", "Okulun liderlik tablosunu kapattı. XP, seviye ve kupalarını profilinde görebilirsin.")}
          action={<Link className="primary-action" href="/learn/profile" prefetch={false}>{t("Naar mijn profiel", "Profilime git")}</Link>} />
      </LearnerShell>
    );
  }
  const activeClass = board.classes.find(({ id }) => id === requestedClass) ?? board.classes[0]!;
  const classQuery = board.classes.length > 1 ? `&klas=${activeClass.id}` : "";

  const { top, own } = rankXpLeaderboard(activeClass.members, period, board.viewerId, locale);
  const viewerRanked = Boolean(own) || top.some((entry) => entry.id === board.viewerId);
  const periods = [
    ["week", t("Deze week", "Bu hafta")],
    ["maand", t("Deze maand", "Bu ay")],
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
          "Leerlingen verdienen XP met lessen, quizzen, opdrachten, badges, certificaten en aanwezigheid in het klasboek. Je ziet de top 10 van je klas en je eigen plaats.",
          "Öğrenciler dersler, testler, ödevler, rozetler, sertifikalar ve sınıf defterindeki devamla XP kazanır. Sınıfının ilk 10'unu ve kendi sıranızı görürsünüz.",
        )} />
      {board.classes.length > 1 ? (
        <nav className="ranking-periods" aria-label={t("Klas", "Sınıf")}>
          {board.classes.map((klas) => (
            <Link key={klas.id} href={`/learn/leaderboard?periode=${period === "month" ? "maand" : period}&klas=${klas.id}`} prefetch={false}
              aria-current={klas.id === activeClass.id ? "page" : undefined}>{klas.name}</Link>
          ))}
        </nav>
      ) : <p className="ranking-class">{activeClass.name}</p>}
      <nav className="ranking-periods" aria-label={t("Periode", "Dönem")}>
        {periods.map(([value, label]) => (
          <Link key={value} href={`/learn/leaderboard?periode=${value}${classQuery}`} prefetch={false}
            aria-current={(period === "month" ? "maand" : period) === value ? "page" : undefined}>{label}</Link>
        ))}
      </nav>
      {top.length === 0 ? (
        <p>{period === "week"
          ? t("Deze week is er nog geen XP verdiend.", "Bu hafta henüz XP kazanılmadı.")
          : period === "month"
            ? t("Deze maand is er nog geen XP verdiend.", "Bu ay henüz XP kazanılmadı.")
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
          : period === "month"
            ? t("Je hebt deze maand nog geen XP verdiend.", "Bu ay henüz XP kazanmadınız.")
            : t("Je hebt nog geen XP verdiend.", "Henüz XP kazanmadınız.")}</p>
      ) : null}
    </LearnerShell>
  );
}
