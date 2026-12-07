import Image from "next/image";
import { UiIcon } from "@/components/ui-icon";
import type { CourseAwardKind } from "@/generated/prisma/enums";
import { courseAwardLabel } from "@/lib/course-award-core";
import type { InterfaceLanguage } from "@/lib/interface-language";
import { trophyGradeLabel, type CourseAwardTier } from "@/lib/learner-trophy-core";
import "@/app/learn/courses.css";
import "@/app/learn/learner-trophies.css";

export function LearnerAvatar({ name, photoUrl }: { name: string; photoUrl?: string }) {
  const initials = name.trim().split(/\s+/u).slice(0, 2).map((part) => [...part][0]).join("").toLocaleUpperCase("nl-BE");
  return photoUrl ? (
    <Image className="learner-avatar" src={photoUrl} width={48} height={48} alt="" unoptimized />
  ) : <span className="learner-avatar" aria-hidden="true">{initials || "?"}</span>;
}

export function LearnerAwardCard({ award, language }: {
  award: { id: string; kind: CourseAwardKind; courseTitle: string; tier?: CourseAwardTier | null };
  language: InterfaceLanguage;
}) {
  const certificate = award.kind === "CERTIFICATE";
  const label = courseAwardLabel(award.kind, language);
  return (
    <li>
      <article id={`award-${award.id}`} className="learner-award" tabIndex={-1} aria-labelledby={`award-title-${award.id}`}>
        <span className="learner-award-mark" data-kind={award.kind} title={label}>
          <UiIcon name={certificate ? "certificate" : "badge"} />
          <span className="visually-hidden">{label}</span>
        </span>
        <h3 id={`award-title-${award.id}`}>{award.courseTitle}</h3>
        {award.tier ? <span className="learner-award-tier" data-tier={award.tier}>{trophyGradeLabel(award.tier, language)}</span> : null}
      </article>
    </li>
  );
}
