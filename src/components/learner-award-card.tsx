import Image from "next/image";
import type { CourseAwardKind } from "@/generated/prisma/enums";
import { awardLabels, formatAwardDate } from "@/lib/course-award-core";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import type { ReactNode } from "react";
import "@/app/learn/courses.css";

export function LearnerAvatar({ name, photoUrl }: { name: string; photoUrl?: string }) {
  const initials = name.trim().split(/\s+/u).slice(0, 2).map((part) => [...part][0]).join("").toLocaleUpperCase("nl-BE");
  return photoUrl ? (
    <Image className="learner-avatar" src={photoUrl} width={48} height={48} alt="" unoptimized />
  ) : <span className="learner-avatar" aria-hidden="true">{initials || "?"}</span>;
}

export function LearnerAwardCard({ award, children, sharedBy, language = "nl" }: {
  award: {
    id: string;
    kind: CourseAwardKind;
    courseTitle: string;
    organizationName: string;
    issuedAt: Date;
    recipientName?: string;
  };
  children?: ReactNode;
  language?: InterfaceLanguage;
  sharedBy?: { name: string; photoUrl?: string };
}) {
  const t = interfaceText(language);
  const certificate = award.kind === "CERTIFICATE";
  const recipient = award.recipientName ?? sharedBy?.name;
  return (
    <li className={certificate ? "learner-award-item--certificate" : undefined}>
      <article id={`award-${award.id}`} className={`learner-award ${certificate ? "learner-award--certificate" : "learner-award--badge"}`} tabIndex={-1} aria-labelledby={`award-title-${award.id}`}>
        {sharedBy ? <div className="learner-award-colleague"><LearnerAvatar {...sharedBy} /><span>{sharedBy.name}</span></div> : null}
        <div className="learner-award-body">
          <span className="learner-award-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <circle cx="12" cy="9" r="5" />
              <path d="m8 13-2 7 6-3 6 3-2-7M10 9l1.4 1.4L14 8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {certificate ? <span>LMS</span> : null}
          </span>
          <p className="learner-award-kind">{t(awardLabels[award.kind], certificate ? "Sertifika" : "Rozet")}</p>
          {certificate && recipient ? <p className="learner-award-recipient">{recipient}</p> : null}
          <h3 id={`award-title-${award.id}`}>{award.courseTitle}</h3>
          <p>{award.organizationName} · <time dateTime={award.issuedAt.toISOString()}>{formatAwardDate(award.issuedAt, language)}</time></p>
        </div>
        {!sharedBy && award.recipientName !== undefined ? <p>{t("Bewijsnummer", "Belge numarası")} {award.id}</p> : null}
        {children}
      </article>
    </li>
  );
}
