import Image from "next/image";
import { UiIcon } from "@/components/ui-icon";
import type { CourseAwardKind } from "@/generated/prisma/enums";
import { courseAwardLabel } from "@/lib/course-award-core";
import { CourseCover } from "@/components/course-cover";
import { interfaceLocale, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import type { InterfaceTheme } from "@/lib/interface-theme";
import { trophyGradeLabel, type CourseAwardTier } from "@/lib/learner-trophy-core";
import "@/app/learn/courses.css";
import "@/app/learn/learner-trophies.css";

export function LearnerAvatar({ name, photoUrl }: { name: string; photoUrl?: string }) {
  const initials = name.trim().split(/\s+/u).slice(0, 2).map((part) => [...part][0]).join("").toLocaleUpperCase("nl-BE");
  return photoUrl ? (
    <Image className="learner-avatar" src={photoUrl} width={48} height={48} alt="" unoptimized />
  ) : <span className="learner-avatar" aria-hidden="true">{initials || "?"}</span>;
}

/**
 * v1.4.15 (#212): een cursusbeloning als kaart: bovenaan het cursusbeeld met een lint, dan soort, cursus,
 * datum en graad. De kaart is het doel van "Bekijk je certificaat" (#award-id).
 */
export function LearnerAwardCard({ award, language, coverOrder, theme }: {
  award: { id: string; kind: CourseAwardKind; courseTitle: string; courseId: string; issuedAt: Date; tier?: CourseAwardTier | null };
  language: InterfaceLanguage;
  coverOrder?: number;
  theme?: InterfaceTheme;
}) {
  const certificate = award.kind === "CERTIFICATE";
  const label = courseAwardLabel(award.kind, language);
  const t = interfaceText(language);
  const date = new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "long", timeZone: "Europe/Brussels" });
  return (
    <li>
      <article id={`award-${award.id}`} className="profile-award" data-kind={award.kind} tabIndex={-1} aria-labelledby={`award-title-${award.id}`}>
        <div className="profile-award-cover" aria-hidden="true">
          <CourseCover courseId={award.courseId} order={coverOrder} theme={theme} />
          <span className="profile-award-ribbon"><UiIcon name={certificate ? "certificate" : "badge"} /></span>
        </div>
        <div className="profile-award-body">
          <p className="learner-award-mark" data-kind={award.kind}>
            <UiIcon name={certificate ? "certificate" : "badge"} />{label}
          </p>
          <h3 id={`award-title-${award.id}`}>{award.courseTitle}</h3>
          <p className="profile-award-meta">
            {t(`Behaald op ${date.format(award.issuedAt)}`, `${date.format(award.issuedAt)} tarihinde kazanıldı`)}
            {award.tier ? <>{" · "}<span className="learner-award-tier" data-tier={award.tier}>{trophyGradeLabel(award.tier, language)}</span></> : null}
          </p>
        </div>
      </article>
    </li>
  );
}
