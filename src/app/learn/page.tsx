import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LearnerCourseProgress } from "@/components/learner-course-progress";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { getLearnerCourseStore, type LearnerCourseStore } from "@/lib/learner-course-server";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import { awardLabels } from "@/lib/course-award-core";
import "./courses.css";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata: Metadata = { title: "Mijn cursussen | LMS Platform" };

type LearnerCourse = Awaited<ReturnType<LearnerCourseStore["list"]>>[number];

function CourseCard({ course }: { course: LearnerCourse }) {
  const coursePath = `/learn/courses/${course.id}`;
  const { nextLesson, award } = course;
  let action = { href: coursePath, label: "Bekijk cursus", primary: false };
  if (nextLesson) {
    const { id, type, waitingForReview } = nextLesson;
    const href = type === "QUIZ" ? `${coursePath}/quizzes/${id}`
      : type === "TASK" ? `${coursePath}/tasks/${id}`
        : `${coursePath}#lesson-${id}`;
    action = {
      href,
      label: waitingForReview ? "Bekijk inzending" : course.progress.completed ? "Verder leren" : "Begin met leren",
      primary: !waitingForReview,
    };
  } else if (award) {
    action = { href: `/learn/profile#award-${award.id}`, label: `Bekijk je ${awardLabels[award.kind].toLowerCase()}`, primary: false };
  }

  return (
    <li className="learner-course-card">
      <div>
        <h2><Link href={coursePath} prefetch={false}>{course.title}</Link></h2>
        {course.description ? <p>{course.description}</p> : null}
      </div>
      <LearnerCourseProgress progress={course.progress} />
      {nextLesson ? <div className="learner-course-card-next">
        <p>{nextLesson.waitingForReview ? "Wacht op beoordeling" : "Volgende les"}</p>
        <strong>{nextLesson.title}</strong>
      </div> : null}
      <Link className={action.primary ? "primary-action" : "secondary-action"} href={action.href} prefetch={false}
        aria-label={`${action.label} — ${course.title}`}>
        {action.label}
      </Link>
    </li>
  );
}

export default async function LearnerPage() {
  const access = await resolvePortalAccess(getTenantContext);
  const { destination } = access;
  if (destination === "forbidden" || destination === "unavailable") {
    return <PortalAccessNotice reason={destination} />;
  }
  if (destination !== "/learn") redirect(destination);

  let courses: Awaited<ReturnType<LearnerCourseStore["list"]>>;
  try {
    courses = await (await getLearnerCourseStore()).list(access.tenant);
  } catch {
    return <PortalAccessNotice reason="unavailable" />;
  }

  return (
    <LearnerShell home>
      <header className="learner-home-heading">
        <h1>Mijn cursussen</h1>
        {courses.length > 0 ? <Link href="/learn/catalog" className="secondary-action">Bekijk catalogus</Link> : null}
      </header>
      {courses.length ? (
        <ul className="learner-course-list learner-home-courses" aria-label="Mijn cursussen">
          {courses.map((course) => <CourseCard key={course.id} course={course} />)}
        </ul>
      ) : (
        <section className="learner-empty" aria-labelledby="learner-empty-title">
          <h2 id="learner-empty-title">Je hebt nog geen cursussen</h2>
          <p>Kies een cursus in de <Link href="/learn/catalog">catalogus</Link> om te beginnen.</p>
        </section>
      )}
    </LearnerShell>
  );
}
