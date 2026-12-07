import { UiIcon } from "@/components/ui-icon";
import { interfaceLocale, interfaceNumber, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { trophyGradeLabel, trophyXp, type TrophyStatus } from "@/lib/learner-trophy-core";
import "@/app/learn/learner-trophies.css";

export function LearnerTrophyCase({ trophies, language, headingId }: {
  trophies: TrophyStatus[];
  language: InterfaceLanguage;
  headingId: string;
}) {
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const index = language === "tr" ? 1 : 0;
  const date = new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "medium", timeZone: "Europe/Brussels" });
  const earned = trophies.filter((trophy) => trophy.earned).length;
  const percent = trophies.length ? Math.floor((earned / trophies.length) * 100) : 0;
  return (
    <section className="learner-trophies" aria-labelledby={headingId}>
      <h2 id={headingId}>{t("Trofeeën", "Kupalar")}</h2>
      <p>{t(
        `${format(earned)} van ${format(trophies.length)} behaald (${format(percent)}%)`,
        `${format(trophies.length)} kupadan ${format(earned)} kazanıldı (%${format(percent)})`,
      )}</p>
      <ul className="learner-trophy-list">
        {trophies.map((trophy) => {
          const grade = trophyGradeLabel(trophy.grade, language);
          return (
            <li key={trophy.id}>
              <article className="learner-trophy" data-grade={trophy.grade} data-earned={trophy.earned || undefined}
                aria-labelledby={`trophy-${trophy.id}`}>
                <span className="learner-trophy-mark" title={grade}>
                  <UiIcon name="trophy" />
                  <span className="visually-hidden">{grade}</span>
                </span>
                <div>
                  <h3 id={`trophy-${trophy.id}`}>{trophy.title[index]}</h3>
                  <p>{trophy.description[index]}</p>
                  <p className="learner-trophy-state">
                    {trophy.earned
                      ? (trophy.earnedAt
                        ? t(`Behaald op ${date.format(trophy.earnedAt)}`, `${date.format(trophy.earnedAt)} tarihinde kazanıldı`)
                        : t("Behaald", "Kazanıldı"))
                      : t("Nog niet behaald", "Henüz kazanılmadı")}
                    {" · "}{grade} · +{format(trophyXp[trophy.grade])} XP
                  </p>
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
