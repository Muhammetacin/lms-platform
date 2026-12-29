import { interfaceText, interfaceNumber, interfaceLocale, type InterfaceLanguage } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { LearnerAvatar } from "@/components/learner-award-card";
import { KIconTile, KPageHeader, KStateCard } from "@/components/kademe-ui";
import { LearnerLevelBadge } from "@/components/learner-level";
import { getLearnerAwardProfileStore } from "@/lib/learner-award-profile-server";
import { emptyXpSources, xpSourceOrder, type XpSource, type XpSources } from "@/lib/learner-trophy-core";
import { leaderboardPeriodRange, parseLeaderboardPeriod, rankXpLeaderboard, type LeaderboardPeriod, type RankedXpMember } from "@/lib/learner-xp-core";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import "../courses.css";
import "./leaderboard.css";
import { logFailure } from "@/lib/log-failure";

export async function generateMetadata() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  return { title: t("Scorebord | Kademe", "Liderlik tablosu | Kademe") };
}
export const dynamic = "force-dynamic";

const periodSlug: Record<LeaderboardPeriod, string> = { week: "week", month: "maand", all: "all" };
const podiumGrade = ["gold", "silver", "bronze"] as const;

const sourceIcons: Record<XpSource, UiIconName> = {
  lesson: "book", quiz: "quiz", task: "pencil", attendance: "calendar", classBadge: "badge", award: "certificate", trophy: "trophy",
};

/** v1.4.16 (#213): kaart "Jouw week": XP van deze week per bron, nul blijft neutraal, één knop om verder te leren. */
function YourWeek({ xp, boardXp, sources, language }: { xp: number; boardXp: number; sources: XpSources; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const n = (count: number) => format(count);
  const names: Record<XpSource, [string, (count: number) => string]> = {
    lesson: [t("Lessen afgerond", "Tamamlanan dersler"), (c) => t(`${n(c)} ${c === 1 ? "les" : "lessen"} × 10 XP`, `${n(c)} ders × 10 XP`)],
    quiz: [t("Quizzen", "Testler"), (c) => t(`${n(c)} goede ${c === 1 ? "antwoord" : "antwoorden"} × 2 XP`, `${n(c)} doğru cevap × 2 XP`)],
    task: [t("Opdrachten", "Ödevler"), (c) => t(`${n(c)} goedgekeurd × 20 XP`, `${n(c)} onaylandı × 20 XP`)],
    attendance: [t("Klasboek", "Sınıf defteri"), (c) => t(`${n(c)} keer aanwezig`, `${n(c)} kez derste`)],
    classBadge: [t("Klasbadges", "Sınıf rozetleri"), (c) => t(`${n(c)} van je leraar`, `öğretmeninden ${n(c)}`)],
    award: [t("Badges en certificaten", "Rozet ve sertifikalar"), (c) => t(`${n(c)} behaald`, `${n(c)} kazanıldı`)],
    trophy: [t("Trofeeën", "Kupalar"), (c) => t(`${n(c)} behaald`, `${n(c)} kazanıldı`)],
  };
  const empty: Partial<Record<XpSource, string>> = {
    lesson: t("Nog geen les afgerond", "Henüz ders bitmedi"),
    quiz: t("Nog geen quiz gemaakt", "Henüz test çözülmedi"),
    task: t("Nog geen goedgekeurde opdracht", "Henüz onaylanmış ödev yok"),
  };
  // Lessen, quizzen en opdrachten staan er altijd (ook op nul); de andere bronnen alleen als ze iets opleverden.
  const shown = xpSourceOrder.filter((source) => sources[source].xp > 0 || source in empty);
  return (
    <section className="ranking-week" aria-labelledby="ranking-week-title">
      <h2 id="ranking-week-title">{t("Jouw week", "Senin haftan")}</h2>
      <p className="ranking-week-total"><strong>{format(xp)}</strong> {t("XP deze week", "XP bu hafta")}</p>
      <p className="ranking-week-hint">{t("Waar je XP deze week vandaan komt.", "Bu haftaki XP'nin nereden geldiği.")}</p>
      {boardXp !== xp ? (
        <p className="ranking-week-hint">{t(
          `${format(boardXp)} XP telt voor het scorebord. XP voor aanwezigheid telt alleen voor je level.`,
          `${format(boardXp)} XP liderlik tablosunda sayılır. Derse katılım XP'si yalnızca seviyen için sayılır.`,
        )}</p>
      ) : null}
      <ul className="ranking-week-list">
        {shown.map((source) => {
          const { xp: sourceXp, count } = sources[source];
          const [name, detail] = names[source];
          const share = xp > 0 ? Math.round((sourceXp / xp) * 100) : 0;
          return (
            <li key={source} data-empty={sourceXp === 0 || undefined}>
              <KIconTile icon={sourceIcons[source]} tone="neutral" size={40} />
              <div className="ranking-week-body">
                <p className="ranking-week-name"><span>{name}</span><span className="ranking-week-xp">{sourceXp > 0 ? "+" : ""}{format(sourceXp)} XP</span></p>
                <p className="ranking-week-detail">{sourceXp > 0 ? detail(count) : empty[source]}</p>
                {sourceXp > 0 ? <span className="ranking-week-bar" aria-hidden="true"><span style={{ width: `${share}%` }} /></span> : null}
              </div>
            </li>
          );
        })}
      </ul>
      <Link className="primary-action ui-action-with-icon ranking-week-action" href="/learn" prefetch={false}>
        <UiIcon name="arrow" />{t("Verder leren", "Öğrenmeye devam et")}
      </Link>
    </section>
  );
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
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/learn/leaderboard" });
    return <PortalAccessNotice reason="unavailable" />;
  }
  if (!board) return <PortalAccessNotice reason="forbidden" />;

  const title = t("Scorebord", "Liderlik tablosu");
  // v1.4.10 (keuze 4): de school kan het scorebord uitzetten; anders zie je alleen je eigen klas.
  if (!board.enabled || board.classes.length === 0) {
    return (
      <LearnerShell leaderboard>
        <div className="learner-ranking-page">
          <KPageHeader title={title} eyebrow={t("Prestaties", "Başarılar")} />
          <KStateCard illustration="off" titleId="leaderboard-state" headingLevel={2}
            title={board.enabled ? t("Je zit nog niet in een klas", "Henüz bir sınıfta değilsin") : t("Het scorebord staat uit", "Liderlik tablosu kapalı")}
            text={board.enabled
              ? t("Het scorebord vergelijkt je met je klasgenoten. Zodra je in een klas zit, zie je het hier.", "Liderlik tablosu seni sınıf arkadaşlarınla karşılaştırır. Bir sınıfa girince burada görürsün.")
              : t("Je school heeft het scorebord uitgezet. Je XP, level en trofeeën zie je wel op je profiel.", "Okulun liderlik tablosunu kapattı. XP, seviye ve kupalarını profilinde görebilirsin.")}
            action={<Link className="primary-action" href="/learn/profile" prefetch={false}>{t("Naar mijn profiel", "Profilime git")}</Link>} />
        </div>
      </LearnerShell>
    );
  }
  const viewerId = board.viewerId;
  const activeClass = board.classes.find(({ id }) => id === requestedClass) ?? board.classes[0]!;
  const classQuery = board.classes.length > 1 ? `&klas=${activeClass.id}` : "";

  const { top, own, ahead } = rankXpLeaderboard(activeClass.members, period, viewerId, locale);
  const viewerRanked = Boolean(own) || top.some((entry) => entry.id === viewerId);
  // Een gedeelde plaats op het podium kan; het podium toont de eerste drie rijen, de tabel de rest van de top 10.
  const podium = top.slice(0, 3);
  const rows = top.slice(3);
  const periods = [
    ["week", t("Deze week", "Bu hafta")],
    ["month", t("Deze maand", "Bu ay")],
    ["all", t("Altijd", "Tüm zamanlar")],
  ] as const;
  const pointsLabel = period === "week" ? t("XP deze week", "Bu hafta XP") : period === "month" ? t("XP deze maand", "Bu ay XP") : "XP";
  const range = leaderboardPeriodRange(period, new Date(), locale);
  const rangeText = period === "week"
    ? t(`${range} · telt van maandag tot en met zondag`, `${range} · pazartesiden pazara kadar sayılır`)
    : period === "month" ? range : t("Alle XP sinds je begon", "Başladığından beri tüm XP");

  const placeText = (rank: number) => t(`${format(rank)}e`, `${format(rank)}.`);
  const aheadText = ahead
    ? t(`nog ${format(ahead.xp)} XP tot plaats ${format(ahead.rank)}`, `${format(ahead.rank)}. sıraya ${format(ahead.xp)} XP kaldı`)
    : null;
  const nameLink = (entry: RankedXpMember) => (
    <Link className="learner-text-link" href={entry.id === viewerId ? "/learn/profile" : `/learn/profiles/${entry.id}`} prefetch={false}>{entry.name}</Link>
  );
  const ownChip = <span className="ranking-you">{t("Jij", "Sen")}</span>;

  function row(entry: RankedXpMember) {
    const isOwn = entry.id === viewerId;
    return (
      <tr key={entry.id} data-own={isOwn || undefined}>
        <td className="ranking-place">{format(entry.rank)}</td>
        <th scope="row" className="ranking-identity">
          <span className="ranking-person">
            <LearnerAvatar name={entry.name} />
            <span className="ranking-person-text">
              <span className="ranking-person-name">{nameLink(entry)}{isOwn ? ownChip : null}</span>
              {isOwn && aheadText ? <span className="ranking-ahead">{aheadText}</span> : null}
            </span>
          </span>
        </th>
        <td className="ranking-count ranking-level">
          <LearnerLevelBadge level={entry.level} language={language} />
        </td>
        <td className="ranking-count ranking-combined">{format(entry.points)}</td>
      </tr>
    );
  }

  return (
    <LearnerShell leaderboard>
      <div className="learner-ranking-page">
        <KPageHeader title={title} eyebrow={t("Prestaties", "Başarılar")} description={activeClass.name}
          actions={
            <nav className="ranking-segment" aria-label={t("Periode", "Dönem")}>
              {periods.map(([value, label]) => (
                <Link key={value} href={`/learn/leaderboard?periode=${periodSlug[value]}${classQuery}`} prefetch={false}
                  aria-current={period === value ? "page" : undefined}>
                  {period === value ? <UiIcon name="check" /> : null}{label}
                </Link>
              ))}
            </nav>
          } />
        <p className="ranking-range">{rangeText}{board.classbookEnabled ? t(" · zonder XP voor aanwezigheid", " · derse katılım XP'si hariç") : null}</p>
        {board.classes.length > 1 ? (
          <nav className="ranking-classes" aria-label={t("Klas", "Sınıf")}>
            {board.classes.map((klas) => (
              <Link key={klas.id} href={`/learn/leaderboard?periode=${periodSlug[period]}&klas=${klas.id}`} prefetch={false}
                aria-current={klas.id === activeClass.id ? "page" : undefined}>{klas.name}</Link>
            ))}
          </nav>
        ) : null}

        <div className="ranking-layout">
          <div className="ranking-main">
            {top.length === 0 ? (
              <KStateCard illustration="empty" titleId="ranking-empty" headingLevel={2}
                title={period === "week" ? t("Deze week nog geen XP", "Bu hafta henüz XP yok")
                  : period === "month" ? t("Deze maand nog geen XP", "Bu ay henüz XP yok") : t("Nog geen XP", "Henüz XP yok")}
                text={t("Rond een les af of maak een quiz: dan sta jij als eerste op het scorebord.", "Bir ders bitir veya test çöz: liderlik tablosunda ilk sen ol.")} />
            ) : (
              <>
                <ol className="ranking-podium" aria-label={t("Podium", "Kürsü")}>
                  {podium.map((entry, index) => {
                    const isOwn = entry.id === viewerId;
                    return (
                      <li key={entry.id} data-place={index + 1} data-own={isOwn || undefined}>
                        <LearnerAvatar name={entry.name} />
                        <span className="ranking-podium-name">{nameLink(entry)}{isOwn ? ownChip : null}</span>
                        <span className="ranking-podium-xp">{format(entry.points)} XP</span>
                        <span className="ranking-podium-block" data-grade={podiumGrade[Math.min(entry.rank, 3) - 1]}>
                          <strong>{placeText(entry.rank)}</strong>
                          <span>{[t("Goud", "Altın"), t("Zilver", "Gümüş"), t("Brons", "Bronz")][Math.min(entry.rank, 3) - 1]}</span>
                        </span>
                      </li>
                    );
                  })}
                </ol>
                {rows.length > 0 || own ? (
                  <div className="learner-ranking">
                    <table aria-label={title}>
                      <thead>
                        <tr>
                          <th scope="col" className="ranking-place">{t("Plaats", "Sıra")}</th>
                          <th scope="col" className="ranking-identity">{t("Leerling", "Öğrenci")}</th>
                          <th scope="col" className="ranking-count ranking-level">{t("Level", "Seviye")}</th>
                          <th scope="col" className="ranking-count ranking-combined" aria-sort="descending">{pointsLabel}</th>
                        </tr>
                      </thead>
                      <tbody>{rows.map(row)}</tbody>
                      {own ? (
                        <tbody className="ranking-own-section">
                          <tr className="ranking-own-heading"><th colSpan={4} scope="rowgroup">{t("Jouw plaats", "Senin sıran")}</th></tr>
                          {row(own)}
                        </tbody>
                      ) : null}
                    </table>
                  </div>
                ) : null}
                {!viewerRanked ? (
                  <p className="ranking-own-note">{period === "week"
                    ? t("Je hebt deze week nog geen XP verdiend.", "Bu hafta henüz XP kazanmadınız.")
                    : period === "month"
                      ? t("Je hebt deze maand nog geen XP verdiend.", "Bu ay henüz XP kazanmadınız.")
                      : t("Je hebt nog geen XP verdiend.", "Henüz XP kazanmadınız.")}</p>
                ) : null}
              </>
            )}
          </div>
          <YourWeek xp={board.viewerWeek?.xp ?? 0} boardXp={board.viewerWeek?.boardXp ?? 0} sources={board.viewerWeek?.sources ?? emptyXpSources()} language={language} />
        </div>
      </div>
    </LearnerShell>
  );
}
