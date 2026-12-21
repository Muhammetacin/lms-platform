import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { classBadgeDescription, classBadgeTitle, classBadgeValidity, classBadgeXp, type ClassBadgeIcon, type LearnerClassBadge } from "@/lib/class-badge-core";
import { interfaceLocale, interfaceNumber, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { trophyGradeLabel } from "@/lib/learner-trophy-core";
import { KMedal, type MedalGrade } from "@/components/kademe-ui";
import "@/app/learn/learner-trophies.css";

export const classBadgeIconName: Record<ClassBadgeIcon, UiIconName> = {
  BOOK: "book", STAR: "star", MOON: "moon", HEART: "heart", MEDAL: "medal", LAMP: "lamp", PEN: "pen", HANDS: "hands",
};

/**
 * LMS-140: badges a teacher handed out for something done in class. Hidden when the learner has none.
 * v1.4.15 (#212): een schild per badge, met graad en XP, wanneer en van wie, en of je hem moet herhalen.
 */
export function LearnerClassBadges({ badges, language, headingId, now = new Date() }: {
  badges: LearnerClassBadge[];
  language: InterfaceLanguage;
  headingId: string;
  now?: Date;
}) {
  if (badges.length === 0) return null;
  // Expired badges stay visible, after the valid ones.
  const sorted = badges
    .map((badge) => ({ badge, validity: classBadgeValidity(badge.expiresAt, now) }))
    .sort((a, b) => Number(a.validity === "expired") - Number(b.validity === "expired"));
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const date = new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "medium", timeZone: "Europe/Brussels" });
  return (
    <section className="profile-section profile-class-badges" aria-labelledby={headingId}>
      <div className="profile-section-head">
        <div>
          <h2 id={headingId}>{t("Klasbadges", "Sınıf rozetleri")}</h2>
          <p>{t("Toegekend door je leraar voor een prestatie in de klas.", "Sınıfta gösterdiğin başarı için öğretmenin tarafından verildi.")}</p>
        </div>
      </div>
      <ul className="profile-badge-grid">
        {sorted.map(({ badge, validity }) => {
          const expired = validity === "expired";
          const grade = trophyGradeLabel(badge.grade, language);
          const description = classBadgeDescription(badge, language);
          return (
            <li key={badge.id}>
              <article className="profile-badge" data-earned={expired ? undefined : true} aria-labelledby={`class-badge-${badge.id}`}>
                <KMedal shape="shield" grade={badge.grade.toLowerCase() as MedalGrade} icon={classBadgeIconName[badge.icon]} size={56} />
                <div className="profile-badge-body">
                  <h3 id={`class-badge-${badge.id}`}>{classBadgeTitle(badge, language)}</h3>
                  {description ? <p>{description}</p> : null}
                  {badge.note ? <p className="profile-badge-note">{badge.note}</p> : null}
                  <p className="profile-badge-meta">
                    {grade} · +{format(classBadgeXp[badge.grade])} XP
                    {" · "}{t(`Op ${date.format(badge.awardedAt)}`, `${date.format(badge.awardedAt)} tarihinde`)}
                    {badge.awardedByName ? <>{" · "}{t(`van ${badge.awardedByName}`, `${badge.awardedByName} tarafından`)}</> : null}
                  </p>
                  <p className="profile-badge-validity" data-validity={validity}>
                    <UiIcon name={validity === "permanent" || validity === "valid" ? "check" : "clock"} />
                    {validity === "permanent" ? t("Altijd geldig", "Süresiz geçerli")
                      : validity === "expired" ? t(
                        `Verlopen op ${date.format(badge.expiresAt!)}. Je houdt de XP; vraag je leraar om hem opnieuw goed te keuren.`,
                        `Süresi ${date.format(badge.expiresAt!)} tarihinde doldu. XP senin kalır; yeniden onaylaması için öğretmenine başvur.`,
                      )
                      : validity === "review" ? t(`Herhaal dit voor ${date.format(badge.expiresAt!)}`, `${date.format(badge.expiresAt!)} tarihinden önce tekrar et`)
                      : t(`Geldig tot ${date.format(badge.expiresAt!)}`, `${date.format(badge.expiresAt!)} tarihine kadar geçerli`)}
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
