import type { CourseAwardKind } from "@/generated/prisma/enums";
import { awardLabels, formatAwardDate } from "@/lib/course-award-core";
import type { ReactNode } from "react";
import "@/app/learn/courses.css";

export function LearnerAwardCard({ award, children }: {
  award: {
    id: string;
    kind: CourseAwardKind;
    courseTitle: string;
    organizationName: string;
    issuedAt: Date;
    recipientName?: string;
  };
  children?: ReactNode;
}) {
  return (
    <li>
      <article id={`award-${award.id}`} className="learner-award" tabIndex={-1} aria-labelledby={`award-title-${award.id}`}>
        <h3 id={`award-title-${award.id}`}>{award.courseTitle}</h3>
        <p>{awardLabels[award.kind]} · {award.organizationName} · <time dateTime={award.issuedAt.toISOString()}>{formatAwardDate(award.issuedAt)}</time></p>
        {award.recipientName !== undefined ? (
          <p>Op naam van {award.recipientName} · Bewijsnummer {award.id}</p>
        ) : null}
        {children}
      </article>
    </li>
  );
}
