import type { ReactNode } from "react";
import { KIconTile, KStatTile } from "@/components/kademe-ui";
import { LearnerAvatar, LearnerAwardCard } from "@/components/learner-award-card";
import { LearnerLevelCard } from "@/components/learner-level";
import type { CourseAwardKind } from "@/generated/prisma/enums";
import { interfaceNumber, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import type { InterfaceTheme } from "@/lib/interface-theme";
import type { CourseAwardTier, TrophyStatus } from "@/lib/learner-trophy-core";
import "@/app/learn/profile.css";

/** "Groep 5-6 · Weekendschool Yıldız": de klassen van de leerling en de school. */
export function classLine({ classNames, schoolName }: { classNames: string[]; schoolName: string }) {
  return [classNames.join(", "), schoolName].filter(Boolean).join(" · ");
}

/**
 * v1.4.15 (#212): podiumkop van een profiel: foto of initialen, naam (h1), klas en school, en de levelkaart.
 * Op het eigen profiel geeft `photo` de foto met de knop "Profielfoto"; een klasgenoot ziet alleen initialen.
 */
export function LearnerProfileHero({ eyebrow, name, classLine: line, xp, language, levelId, photo }: {
  eyebrow: string;
  name: string;
  classLine: string;
  xp: number;
  language: InterfaceLanguage;
  levelId: string;
  photo?: (text: ReactNode) => ReactNode;
}) {
  const text = (
    <div className="profile-hero-name">
      <p className="k-eyebrow">{eyebrow}</p>
      <h1>{name}</h1>
      {line ? <p className="profile-hero-class">{line}</p> : null}
    </div>
  );
  return (
    <header className="profile-hero">
      <div className="profile-hero-id">
        {photo ? photo(text) : (
          <div className="learner-photo-summary">
            <LearnerAvatar name={name} />
            <div className="learner-photo-text">{text}</div>
          </div>
        )}
      </div>
      <LearnerLevelCard xp={xp} language={language} headingId={levelId} />
    </header>
  );
}

/** Telltegels onder de kop: trofeeën (x van y), klasbadges en certificaten of badges. Een nul blijft neutraal. */
export function LearnerProfileTiles({ language, trophies, classBadges, awards }: {
  language: InterfaceLanguage;
  trophies: TrophyStatus[];
  classBadges: number;
  awards: number;
}) {
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const earned = trophies.filter((trophy) => trophy.earned).length;
  return (
    <div className="profile-tiles">
      <KStatTile neutral={earned === 0} visual={<KIconTile icon="trophy" tone={earned ? "accent" : "neutral"} size={40} />}
        value={<>{format(earned)} <small>{t(`van ${format(trophies.length)}`, `/ ${format(trophies.length)}`)}</small></>}
        label={t("Trofeeën", "Kupalar")} />
      <KStatTile neutral={classBadges === 0} visual={<KIconTile icon="badge" tone={classBadges ? "primary" : "neutral"} size={40} />}
        value={format(classBadges)} label={t("Klasbadges", "Sınıf rozetleri")} />
      <KStatTile neutral={awards === 0} visual={<KIconTile icon="certificate" tone={awards ? "primary" : "neutral"} size={40} />}
        value={format(awards)} label={t("Certificaten en badges", "Sertifika ve rozet")} />
    </div>
  );
}

type Award = { id: string; kind: CourseAwardKind; courseTitle: string; courseId: string; issuedAt: Date; tier?: CourseAwardTier | null };

/** Certificaten en cursusbadges als kaarten met cursusbeeld en lint. */
export function LearnerAwardList({ awards, language, coverOrder, theme, headingId, title, empty }: {
  awards: Award[];
  language: InterfaceLanguage;
  coverOrder?: Map<string, number>;
  theme?: InterfaceTheme;
  headingId: string;
  title: string;
  empty: string;
}) {
  return (
    <section className="profile-section learner-achievements" aria-labelledby={headingId}>
      <div className="profile-section-head"><h2 id={headingId}>{title}</h2></div>
      {awards.length === 0 ? <p className="profile-empty">{empty}</p> : (
        <ul className="profile-award-grid">
          {awards.map((award) => (
            <LearnerAwardCard key={award.id} award={award} language={language} coverOrder={coverOrder?.get(award.courseId)} theme={theme} />
          ))}
        </ul>
      )}
    </section>
  );
}
