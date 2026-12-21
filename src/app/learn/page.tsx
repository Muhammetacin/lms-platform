import { PageHeader } from "@/components/page-header";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LearnerCourseProgress } from "@/components/learner-course-progress";
import { LearnerShell } from "@/components/learner-shell";
import { CourseCover } from "@/components/course-cover";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { getLearnerCourseStore, type LearnerCourseStore } from "@/lib/learner-course-server";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import type { InterfaceLanguage } from "@/lib/interface-language";
import { readCourseCoverOrder } from "@/lib/course-cover-order";
import { readInterfaceAppearance } from "@/lib/interface-theme-server";
import type { InterfaceTheme } from "@/lib/interface-theme";
import "./courses.css";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export async function generateMetadata() {
  return { title: interfaceText(await readInterfaceLanguage())("Mijn cursussen | Kademe", "Kurslarım | Kademe") };
}

type LearnerCourse = Awaited<ReturnType<LearnerCourseStore["list"]>>[number];

function CourseCard({ course, language, coverOrder, theme }: { course: LearnerCourse; language: InterfaceLanguage; coverOrder?: number; theme: InterfaceTheme }) {
  const t = interfaceText(language);
  const coursePath = `/learn/courses/${course.id}`;
  const { nextLesson, award } = course;
  let action = { href: coursePath, label: t("Bekijk cursus", "Kursu görüntüle"), primary: false };
  if (nextLesson) {
    const { id, type, waitingForReview } = nextLesson;
    const href = type === "QUIZ" ? `${coursePath}/quizzes/${id}`
      : type === "TASK" ? `${coursePath}/tasks/${id}`
        : `${coursePath}#lesson-${id}`;
    action = {
      href,
      label: waitingForReview ? t("Bekijk inzending", "Gönderimi görüntüle") : course.progress.completed ? t("Verder leren", "Öğrenmeye devam et") : t("Begin met leren", "Öğrenmeye başla"),
      primary: !waitingForReview,
    };
  } else if (award) {
    action = { href: `/learn/profile#award-${award.id}`, label: award.kind === "BADGE" ? t("Bekijk je badge", "Rozetinizi görüntüleyin") : t("Bekijk je certificaat", "Sertifikanızı görüntüleyin"), primary: false };
  }

  return (
    <li className="learner-course-card">
      <CourseCover courseId={course.id} order={coverOrder} theme={theme} />
      <div>
        <h2><Link href={coursePath} prefetch={false}>{course.title}</Link></h2>
        {course.description ? <p>{course.description}</p> : null}
      </div>
      <LearnerCourseProgress progress={course.progress} />
      {nextLesson ? <div className="learner-course-card-next">
        <p>{nextLesson.waitingForReview ? t("Wacht op beoordeling", "Değerlendirme bekleniyor") : t("Volgende les", "Sonraki ders")}</p>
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
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const access = await resolvePortalAccess(getTenantContext);
  const { destination } = access;
  if (destination === "forbidden" || destination === "unavailable") {
    return <PortalAccessNotice reason={destination} />;
  }
  if (destination !== "/learn") redirect(destination);

  let courses: Awaited<ReturnType<LearnerCourseStore["list"]>>;
  let coverOrder: Map<string, number>;
  const { theme } = await readInterfaceAppearance();
  try {
    [courses, coverOrder] = await Promise.all([
      (await getLearnerCourseStore()).list(access.tenant),
      readCourseCoverOrder(access.tenant.organizationId),
    ]);
  } catch {
    return <PortalAccessNotice reason="unavailable" />;
  }

  return (
    <LearnerShell home>
      <div className="learner-home-heading">
        <PageHeader title={t("Mijn cursussen", "Kurslarım")} eyebrow={t("Leren", "Öğrenme")} />
        {courses.length > 0 ? <Link href="/learn/catalog" className="secondary-action">{t("Bekijk catalogus", "Kataloğu görüntüle")}</Link> : null}
      </div>
      {courses.length ? (
        <ul className="learner-course-list learner-home-courses" aria-label={t("Mijn cursussen", "Kurslarım")}>
          {courses.map((course) => <CourseCard key={course.id} course={course} language={language} coverOrder={coverOrder.get(course.id)} theme={theme} />)}
        </ul>
      ) : (
        <section className="learner-empty" aria-labelledby="learner-empty-title">
          <h2 id="learner-empty-title">{t("Je hebt nog geen cursussen", "Henüz kursunuz yok")}</h2>
          <p>{t("Kies een cursus in de ", "Başlamak için ")}<Link href="/learn/catalog">{t("catalogus", "katalog")}</Link>{t(" om te beginnen.", " üzerinden bir kurs seçin.")}</p>
        </section>
      )}
    </LearnerShell>
  );
}
