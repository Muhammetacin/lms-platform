import { PageHeader } from "@/components/page-header";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { formatAwardDate } from "@/lib/course-award-core";
import { CourseContentView } from "@/components/course-preview";
import { LearnerCourseProgress } from "@/components/learner-course-progress";
import { LearnerLessonProgress } from "@/components/learner-lesson-progress";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { StatusBadge } from "@/components/status-badge";
import { getLearnerCourseStore, type LearnerCourseStore } from "@/lib/learner-course-server";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import "../../courses.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Cursus volgen | Kademe", "Kursu takip et | Kademe") };
}

export const dynamic = "force-dynamic";

export default async function AssignedCoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const access = await resolvePortalAccess(getTenantContext);
  const { destination } = access;
  if (destination === "forbidden" || destination === "unavailable") {
    return <PortalAccessNotice reason={destination} />;
  }
  if (destination !== "/learn") redirect(destination);

  let course: Awaited<ReturnType<LearnerCourseStore["get"]>>;
  try {
    const { courseId } = await params;
    course = await (await getLearnerCourseStore()).get(access.tenant, courseId);
  } catch {
    return <PortalAccessNotice reason="unavailable" />;
  }
  if (!course) notFound();

  return (
    <LearnerShell>
      <Link className="back-link" href="/learn" prefetch={false}>{t("← Mijn cursussen", "← Kurslarım")}</Link>
      <div className="learner-course-heading">
        <PageHeader title={course.title} eyebrow={t("Cursus", "Kurs")} />
        {course.description ? <p>{course.description}</p> : null}
        <LearnerCourseProgress progress={course.progress} />
      </div>
      {course.award ? (
        <section className="course-description-panel" aria-labelledby="course-award-heading">
          <h2 id="course-award-heading">{course.award.kind === "BADGE" ? t("Badge behaald", "Rozet kazanıldı") : t("Certificaat behaald", "Sertifika kazanıldı")}</h2>
          <p>{course.award.organizationName} · <time dateTime={course.award.issuedAt.toISOString()}>{formatAwardDate(course.award.issuedAt, language)}</time></p>
        </section>
      ) : null}
      <CourseContentView
        modules={course.modules}
        language={language}
        quizCourseId={course.id}
        renderLessonProgress={(lesson) => {
          const completed = course.completedLessons.has(lesson.id);
          if (lesson.type === "QUIZ" || lesson.type === "TASK") {
            return completed ? <p className="learner-lesson-completed"><StatusBadge tone="positive">{t("Les afgerond", "Ders tamamlandı")}</StatusBadge></p> : null;
          }
          return <LearnerLessonProgress courseId={course.id} lessonId={lesson.id} completed={completed} />;
        }}
      />
    </LearnerShell>
  );
}
