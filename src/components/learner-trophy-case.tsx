import { LearnerTrophyTile } from "@/components/learner-trophy-tile";
import type { MedalGrade } from "@/components/kademe-ui";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { interfaceLocale, interfaceNumber, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { trophyGradeLabel, trophyXp, type TrophyGrade, type TrophyStatus } from "@/lib/learner-trophy-core";
import "@/app/learn/learner-trophies.css";

const gradeOrder: TrophyGrade[] = ["BRONZE", "SILVER", "GOLD", "PLATINUM"];

/** Een eigen icoon per trofee, zodat de kast niet uit achttien gelijke bekers bestaat. */
const trophyIcons: Record<string, UiIconName> = {
  "eerste-stap": "flag", quizstarter: "quiz", "aan-de-slag": "pencil", "eerste-badge": "badge", "dat-ben-ik": "person",
  "op-dreef": "flame", leesrat: "book", foutloos: "target", herkansing: "refresh", gediplomeerd: "certificate",
  doorzetter: "trend", verzamelaar: "layers", boekenwurm: "book", perfectionist: "star", onstuitbaar: "flame",
  "gouden-standaard": "medal", "halverwege-de-top": "signal", present: "calendar", "trouwe-leerling": "hands",
  "altijd-paraat": "clock", "een-jaar-lang-present": "calendar", "meester-van-het-platform": "trophy",
};

export function medalGrade(grade: TrophyGrade): MedalGrade {
  return grade.toLowerCase() as MedalGrade;
}

/**
 * v1.4.15 (#212): trofeeënkast. Zeshoeken gegroepeerd per graad (brons, zilver, goud, platina). Op het eigen profiel
 * staan ook de niet behaalde trofeeën (stippelrand, slot, naam), zodat je ziet wat er nog te halen valt; een
 * klasgenoot ziet alleen wat behaald is.
 */
export function LearnerTrophyCase({ trophies, language, headingId, showLocked = true }: {
  trophies: TrophyStatus[];
  language: InterfaceLanguage;
  headingId: string;
  showLocked?: boolean;
}) {
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const index = language === "tr" ? 1 : 0;
  const date = new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "long", timeZone: "Europe/Brussels" });
  const earned = trophies.filter((trophy) => trophy.earned).length;
  const percent = trophies.length ? Math.floor((earned / trophies.length) * 100) : 0;
  const groups = gradeOrder.map((grade) => {
    const all = trophies.filter((trophy) => trophy.grade === grade);
    return { grade, all, shown: showLocked ? all : all.filter((trophy) => trophy.earned) };
  }).filter(({ shown }) => shown.length > 0);
  return (
    <section className="profile-section profile-trophies" aria-labelledby={headingId}>
      <div className="profile-section-head">
        <div>
          <h2 id={headingId}>{t("Trofeeën", "Kupalar")}</h2>
          <p>{t(
            `${format(earned)} van ${format(trophies.length)} behaald (${format(percent)}%)`,
            `${format(trophies.length)} kupadan ${format(earned)} kazanıldı (%${format(percent)})`,
          )}</p>
        </div>
        {groups.length > 0 ? (
          <p className="profile-section-hint"><UiIcon name="info" />{t("Tik op een trofee voor uitleg", "Açıklama için bir kupaya dokun")}</p>
        ) : null}
      </div>
      {groups.length === 0 ? <p className="profile-empty">{t("Nog geen trofeeën behaald.", "Henüz kupa kazanılmadı.")}</p> : (
        <div className="profile-trophy-groups">
          {groups.map(({ grade, all, shown }) => {
            const gradeLabel = trophyGradeLabel(grade, language);
            const groupEarned = all.filter((trophy) => trophy.earned).length;
            return (
              <section className="profile-trophy-group" key={grade} aria-labelledby={`${headingId}-${grade}`}>
                <h3 id={`${headingId}-${grade}`}>
                  <span className="profile-grade-dot" data-grade={medalGrade(grade)} aria-hidden="true" />
                  {gradeLabel}
                  <span className="profile-trophy-group-count">
                    {" · "}{t(`${format(groupEarned)} van ${format(all.length)}`, `${format(all.length)} kupadan ${format(groupEarned)}`)}
                  </span>
                </h3>
                <ul className="profile-trophy-grid">
                  {shown.map((trophy) => (
                    <li key={trophy.id}>
                      <LearnerTrophyTile
                        id={`${headingId}-${trophy.id}`}
                        title={trophy.title[index]}
                        description={trophy.description[index]}
                        grade={medalGrade(trophy.grade)}
                        gradeLabel={gradeLabel}
                        icon={trophyIcons[trophy.id] ?? "trophy"}
                        earned={trophy.earned}
                        stateText={trophy.earned
                          ? (trophy.earnedAt
                            ? t(`Behaald op ${date.format(trophy.earnedAt)}`, `${date.format(trophy.earnedAt)} tarihinde kazanıldı`)
                            : t("Behaald", "Kazanıldı"))
                          : t("Nog niet behaald", "Henüz kazanılmadı")}
                        xp={format(trophyXp[trophy.grade])}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
