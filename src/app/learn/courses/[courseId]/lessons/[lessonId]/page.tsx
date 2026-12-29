import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LessonContentBody } from "@/components/course-preview";
import { KActionBar, KStatusText } from "@/components/kademe-ui";
import { LearnerShell } from "@/components/learner-shell";
import { LessonCompleteButton } from "@/components/lesson-complete-button";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { UiIcon } from "@/components/ui-icon";
import { getLearnerCourseStore, type LearnerCourseStore } from "@/lib/learner-course-server";
import { lessonHref, lessonPosition, lessonTypeLabel, lessonXp } from "@/lib/learner-lesson-path";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import "../../../../courses.css";
import { logFailure } from "@/lib/log-failure";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Les | Kademe", "Ders | Kademe") };
}

export const dynamic = "force-dynamic";

/**
 * Kademe 2.0 (v1.4.11, #210): lesscherm. Kruimelpad, "Les 4 van 6", titel, leeskolom en een onderbalk met
 * Vorige en één hoofdactie "Les afronden en verder". Een quiz of opdracht heeft een eigen scherm.
 */
export default async function LearnerLessonPage({ params }: { params: Promise<{ courseId: string; lessonId: string }> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const access = await resolvePortalAccess(getTenantContext);
  if (access.destination === "forbidden" || access.destination === "unavailable") {
    return <PortalAccessNotice reason={access.destination} />;
  }
  if (access.destination !== "/learn") redirect(access.destination);

  const { courseId, lessonId } = await params;
  let course: Awaited<ReturnType<LearnerCourseStore["get"]>>;
  try {
    course = await (await getLearnerCourseStore()).get(access.tenant, courseId);
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/learn/courses/[courseId]/lessons/[lessonId]" });
    return <PortalAccessNotice reason="unavailable" />;
  }
  if (!course) notFound();
  const position = lessonPosition(course.modules, lessonId);
  if (!position) notFound();
  if (position.lesson.type === "QUIZ" || position.lesson.type === "TASK") redirect(lessonHref(course.id, position.lesson));

  const lesson = course.modules.flatMap((module) => module.lessons).find(({ id }) => id === lessonId)!;
  const completed = course.completedLessons.has(lessonId);
  const coursePath = `/learn/courses/${course.id}`;
  const nextHref = position.next ? lessonHref(course.id, position.next) : coursePath;
  const label = position.next
    ? (completed ? t("Volgende les", "Sonraki ders") : t("Les afronden en verder", "Dersi bitir ve devam et"))
    : (completed ? t("Terug naar de cursus", "Kursa dön") : t("Les afronden", "Dersi bitir"));
  const positionText = t(`Les ${format(position.number)} van ${format(position.total)}`, `${format(position.total)} dersten ${format(position.number)}.`);
  const xp = lessonXp(lesson.type);

  return (
    <LearnerShell>
      <nav className="k-breadcrumb" aria-label={t("Kruimelpad", "İçerik yolu")}>
        <ol>
          <li><Link href="/learn" prefetch={false}>{t("Mijn cursussen", "Kurslarım")}</Link></li>
          <li><Link href={coursePath} prefetch={false}>{course.title}</Link></li>
          <li aria-current="page">{lesson.title}</li>
        </ol>
      </nav>
      <article className="lesson-screen" aria-labelledby="lesson-title">
        <header className="lesson-screen-header">
          <p className="k-eyebrow">{positionText} · {position.lesson.moduleTitle}</p>
          <h1 id="lesson-title">{lesson.title}</h1>
          <p className="lesson-screen-meta">
            {lessonTypeLabel(lesson.type, language)}{xp ? ` · ${format(xp)} XP` : null}
            {completed ? <> · <KStatusText status="done">{t("Klaar", "Bitti")}</KStatusText></> : null}
          </p>
        </header>
        <div className="lesson-screen-body">
          <LessonContentBody lesson={lesson} courseId={course.id} language={language} />
        </div>
      </article>
      <KActionBar label={t("Lesnavigatie", "Ders gezinmesi")}
        previous={position.previous
          ? <Link className="secondary-action ui-action-with-icon" href={lessonHref(course.id, position.previous)} prefetch={false}><UiIcon name="previous" />{t("Vorige", "Önceki")}</Link>
          : <Link className="secondary-action ui-action-with-icon" href={coursePath} prefetch={false}><UiIcon name="previous" />{t("Cursus", "Kurs")}</Link>}
        position={positionText}
        primary={<LessonCompleteButton courseId={course.id} lessonId={lesson.id} completed={completed} nextHref={nextHref} label={label} />} />
    </LearnerShell>
  );
}
