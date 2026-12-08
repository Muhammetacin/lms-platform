import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { classBadgeDescription, classBadgeTitle, classBadgeXp, type ClassBadgeIcon, type LearnerClassBadge } from "@/lib/class-badge-core";
import { interfaceLocale, interfaceNumber, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { trophyGradeLabel } from "@/lib/learner-trophy-core";
import "@/app/learn/learner-trophies.css";

export const classBadgeIconName: Record<ClassBadgeIcon, UiIconName> = {
  BOOK: "book", STAR: "star", MOON: "moon", HEART: "heart", MEDAL: "medal", LAMP: "lamp", PEN: "pen", HANDS: "hands",
};

/** LMS-140: badges a teacher handed out for something done in class. Hidden when the learner has none. */
export function LearnerClassBadges({ badges, language, headingId }: {
  badges: LearnerClassBadge[];
  language: InterfaceLanguage;
  headingId: string;
}) {
  if (badges.length === 0) return null;
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const date = new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "medium", timeZone: "Europe/Brussels" });
  return (
    <section className="learner-trophies learner-class-badges" aria-labelledby={headingId}>
      <h2 id={headingId}>{t("Klasbadges", "Sınıf rozetleri")}</h2>
      <p>{t("Toegekend door je leraar voor een prestatie in de klas.", "Sınıfta gösterdiğin başarı için öğretmenin tarafından verildi.")}</p>
      <ul className="learner-trophy-list">
        {badges.map((badge) => {
          const grade = trophyGradeLabel(badge.grade, language);
          const description = classBadgeDescription(badge, language);
          return (
            <li key={badge.id}>
              <article className="learner-trophy" data-grade={badge.grade} data-earned aria-labelledby={`class-badge-${badge.id}`}>
                <span className="learner-trophy-mark" title={grade}>
                  <UiIcon name={classBadgeIconName[badge.icon]} />
                  <span className="visually-hidden">{grade}</span>
                </span>
                <div>
                  <h3 id={`class-badge-${badge.id}`}>{classBadgeTitle(badge, language)}</h3>
                  {description ? <p>{description}</p> : null}
                  {badge.note ? <p><em>{badge.note}</em></p> : null}
                  <p className="learner-trophy-state">
                    {badge.awardedByName
                      ? t(`Op ${date.format(badge.awardedAt)} van ${badge.awardedByName}`, `${date.format(badge.awardedAt)} tarihinde ${badge.awardedByName} tarafından`)
                      : t(`Op ${date.format(badge.awardedAt)}`, `${date.format(badge.awardedAt)} tarihinde`)}
                    {" · "}{grade} · +{format(classBadgeXp[badge.grade])} XP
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
