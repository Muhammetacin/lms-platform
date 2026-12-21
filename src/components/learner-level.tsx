import { interfaceNumber, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { levelProgress, levelRank, levelRankName } from "@/lib/learner-xp-core";
import { KLevelRing } from "@/components/kademe-ui";
import "@/app/learn/learner-level.css";

export function LearnerLevelBadge({ level, language }: { level: number; language: InterfaceLanguage }) {
  const { format } = interfaceNumber(language);
  return (
    <span className="learner-level-badge" data-rank={levelRank(level)} title={levelRankName(level, language)}>
      {format(level)}
    </span>
  );
}

/**
 * v1.4.15 (#212): levelkaart in de kop van het profiel: levelring, "Level 12 · rang", XP-balk naar het volgende level
 * en één regel "800 XP · nog 28 XP tot level 13".
 */
export function LearnerLevelCard({ xp, language, headingId }: { xp: number; language: InterfaceLanguage; headingId: string }) {
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const progress = levelProgress(xp);
  const rankName = levelRankName(progress.level, language);
  const toNext = progress.nextLevelXp === null ? null : progress.nextLevelXp - progress.xp;
  const percent = Math.floor(progress.progress * 100);
  return (
    <section className="profile-level" data-rank={progress.rank} aria-labelledby={headingId}>
      <KLevelRing level={progress.level} progress={toNext === null ? 1 : progress.progress} size={56} language={language} />
      <div className="profile-level-body">
        <h2 id={headingId}>{t(`Level ${format(progress.level)}`, `Seviye ${format(progress.level)}`)} · {rankName}</h2>
        {toNext === null ? null : (
          <div className="profile-level-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
            aria-label={t("Voortgang naar het volgende level", "Sonraki seviyeye ilerleme")}>
            <span style={{ width: `${percent}%` }} />
          </div>
        )}
        <p className="profile-level-meta">
          {format(progress.xp)} XP · {toNext === null
            ? t("hoogste level bereikt", "en yüksek seviye")
            : t(`nog ${format(toNext)} XP tot level ${format(progress.level + 1)}`, `seviye ${format(progress.level + 1)} için ${format(toNext)} XP kaldı`)}
        </p>
      </div>
    </section>
  );
}
