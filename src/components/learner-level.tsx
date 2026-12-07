import { interfaceNumber, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { levelProgress, levelRank, levelRankName } from "@/lib/learner-xp-core";
import "@/app/learn/learner-level.css";

export function LearnerLevelBadge({ level, language }: { level: number; language: InterfaceLanguage }) {
  const { format } = interfaceNumber(language);
  return (
    <span className="learner-level-badge" data-rank={levelRank(level)} title={levelRankName(level, language)}>
      {format(level)}
    </span>
  );
}

export function LearnerLevelCard({ xp, language, headingId }: { xp: number; language: InterfaceLanguage; headingId: string }) {
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const progress = levelProgress(xp);
  const rankName = levelRankName(progress.level, language);
  const toNext = progress.nextLevelXp === null ? null : progress.nextLevelXp - progress.xp;
  const percent = Math.floor(progress.progress * 100);
  return (
    <section className="learner-level" data-rank={progress.rank} aria-labelledby={headingId}>
      <span className="learner-level-number" aria-hidden="true">{format(progress.level)}</span>
      <div className="learner-level-body">
        <h2 id={headingId}>{t(`Level ${format(progress.level)}`, `Seviye ${format(progress.level)}`)} · {rankName}</h2>
        <p className="learner-level-xp">{format(progress.xp)} XP</p>
        {toNext === null ? (
          <p>{t("Je hebt het hoogste level bereikt.", "En yüksek seviyeye ulaştınız.")}</p>
        ) : (
          <>
            <div className="learner-level-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
              aria-label={t("Voortgang naar het volgende level", "Sonraki seviyeye ilerleme")}>
              <span style={{ width: `${percent}%` }} />
            </div>
            <p>{t(
              `Nog ${format(toNext)} XP tot level ${format(progress.level + 1)}.`,
              `Seviye ${format(progress.level + 1)} için ${format(toNext)} XP kaldı.`,
            )}</p>
          </>
        )}
      </div>
    </section>
  );
}
