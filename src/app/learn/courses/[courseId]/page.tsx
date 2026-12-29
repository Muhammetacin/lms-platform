import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { formatAwardDate } from "@/lib/course-award-core";
import type { CSSProperties } from "react";
import { CourseCover, courseCoverFor } from "@/components/course-cover";
import { KIconTile, KLessonRow, KProgressBar, KProgressRing, KStatusText } from "@/components/kademe-ui";
import { LegacyLessonAnchor } from "@/components/legacy-lesson-anchor";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { UiIcon } from "@/components/ui-icon";
import { readCourseCoverOrder } from "@/lib/course-cover-order";
import { readInterfaceAppearance } from "@/lib/interface-theme-server";
import { getLearnerCourseStore, type LearnerCourseStore } from "@/lib/learner-course-server";
import { flattenLessons, lessonHref, lessonIcons, lessonPosition, lessonState, lessonTypeLabel, lessonXp, nextLessonId } from "@/lib/learner-lesson-path";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import "../../courses.css";
import { logFailure } from "@/lib/log-failure";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Cursus volgen | Kademe", "Kursu takip et | Kademe") };
}

export const dynamic = "force-dynamic";

/**
 * Kademe 2.0 (v1.4.11, #210): de cursuspagina is een overzicht. Kop met cursusbeeld, voortgangsring en één knop
 * naar de volgende les; modules als secties (alleen de module met de volgende les staat open); elke les een regel
 * met status als icoon + woord. De lesinhoud zelf staat op het lesscherm.
 */
export default async function AssignedCoursePage({ params, searchParams }: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ module?: string | string[] }>;
}) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const access = await resolvePortalAccess(getTenantContext);
  const { destination } = access;
  if (destination === "forbidden" || destination === "unavailable") {
    return <PortalAccessNotice reason={destination} />;
  }
  if (destination !== "/learn") redirect(destination);

  let course: Awaited<ReturnType<LearnerCourseStore["get"]>>;
  let coverOrder: Map<string, number>;
  const { theme } = await readInterfaceAppearance();
  try {
    const { courseId } = await params;
    [course, coverOrder] = await Promise.all([
      (await getLearnerCourseStore()).get(access.tenant, courseId),
      readCourseCoverOrder(access.tenant.organizationId),
    ]);
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/learn/courses/[courseId]" });
    return <PortalAccessNotice reason="unavailable" />;
  }
  if (!course) notFound();

  const { completed: done, total } = course.progress;
  const next = nextLessonId(course.modules, course.completedLessons);
  const nextPosition = next ? lessonPosition(course.modules, next) : null;
  // Een link uit het klasboek opent de module van het huiswerk in plaats van die van de volgende les.
  const { module: linkedId } = await searchParams;
  const linkedModule = course.modules.find(({ id }) => id === linkedId);
  const progress = { completed: course.completedLessons, waiting: course.waitingLessons, next };
  const finished = total > 0 && done === total;
  const awardName = course.awardKind === "BADGE" ? t("badge", "rozet") : t("certificaat", "sertifika");

  let primary: { href: string; label: string } | null = null;
  if (nextPosition) {
    const nextWaiting = course.waitingLessons.has(nextPosition.lesson.id);
    primary = {
      href: lessonHref(course.id, nextPosition.lesson),
      label: nextWaiting
        ? t(`Bekijk les ${format(nextPosition.number)}`, `${format(nextPosition.number)}. dersi gör`)
        : done === 0
          ? t(`Begin met les ${format(nextPosition.number)}`, `${format(nextPosition.number)}. derse başla`)
          : t(`Verder: les ${format(nextPosition.number)}`, `Devam: ${format(nextPosition.number)}. ders`),
    };
  } else if (course.award) {
    primary = {
      href: `/learn/profile#award-${course.award.id}`,
      label: course.award.kind === "BADGE" ? t("Bekijk je badge", "Rozetini gör") : t("Bekijk je certificaat", "Sertifikanı gör"),
    };
  }

  const lessonNumbers = new Map(flattenLessons(course.modules).map(({ id }, index) => [id, index + 1]));
  const legacyLessons = course.modules.flatMap((module) => module.lessons.map((lesson) => [lesson.id, lessonHref(course.id, lesson)] as const));

  return (
    <LearnerShell>
      <nav className="k-breadcrumb" aria-label={t("Kruimelpad", "İçerik yolu")}>
        <ol>
          <li><Link href="/learn" prefetch={false}>{t("Mijn cursussen", "Kurslarım")}</Link></li>
          <li aria-current="page">{course.title}</li>
        </ol>
      </nav>

      <header className="course-hero">
        <div className="course-hero-cover" style={{ "--course-cover-background": courseCoverFor(course.id, { order: coverOrder.get(course.id), theme }).palette.background } as CSSProperties}>
          <CourseCover courseId={course.id} order={coverOrder.get(course.id)} theme={theme} />
        </div>
        <div className="course-hero-body">
          <p className="k-eyebrow">{t("Cursus", "Kurs")}</p>
          <h1>{course.title}</h1>
          {course.description ? <p className="course-hero-description">{course.description}</p> : null}
          <div className="course-hero-progress">
            <KProgressRing done={done} total={total} language={language} />
            <div>
              <p className="course-hero-state">
                {finished ? <KStatusText status="done">{t("Afgerond", "Tamamlandı")}</KStatusText>
                  : done === 0 ? <KStatusText status="todo">{t("Nog niet begonnen", "Henüz başlanmadı")}</KStatusText>
                    : <KStatusText status="now">{t("Bezig", "Devam ediyor")}</KStatusText>}
              </p>
              <p className="course-hero-count">{t(`${format(done)} van ${format(total)} lessen af`, `${format(total)} dersten ${format(done)} tanesi bitti`)}</p>
            </div>
          </div>
          {primary ? (
            <Link className="primary-action ui-action-with-icon course-hero-action" href={primary.href} prefetch={false}>
              {primary.label}<UiIcon name="arrow" />
            </Link>
          ) : null}
        </div>
      </header>

      <div className="course-layout">
        <div className="course-modules">
          <h2 className="k-visually-hidden">{t("Lessen", "Dersler")}</h2>
          {course.modules.map((module, moduleIndex) => {
            const moduleDone = module.lessons.filter(({ id }) => course.completedLessons.has(id)).length;
            const open = linkedModule ? module === linkedModule : next ? module.lessons.some(({ id }) => id === next) : moduleIndex === 0;
            return (
              <details className="course-module" id={`module-${module.id}`} key={module.id} open={open}>
                <summary>
                  <span className="course-module-number">{t(`Module ${format(moduleIndex + 1)}`, `Modül ${format(moduleIndex + 1)}`)}</span>
                  <span className="course-module-title">{module.title}</span>
                  <span className="course-module-count">
                    {moduleDone === module.lessons.length && module.lessons.length > 0
                      ? <KStatusText status="done">{t("Klaar", "Bitti")}</KStatusText>
                      : t(`${format(moduleDone)} van ${format(module.lessons.length)} klaar`, `${format(module.lessons.length)} dersten ${format(moduleDone)} tanesi bitti`)}
                  </span>
                  <span className="course-module-chevron" aria-hidden="true"><UiIcon name="next" /></span>
                </summary>
                {module.description ? <p className="course-module-description">{module.description}</p> : null}
                <ol className="course-lessons">
                  {module.lessons.map((lesson) => (
                    <KLessonRow key={lesson.id} language={language} number={lessonNumbers.get(lesson.id) ?? 0} icon={lessonIcons[lesson.type]}
                      title={lesson.title} href={lessonHref(course.id, lesson)} typeLabel={lessonTypeLabel(lesson.type, language)}
                      xp={lessonXp(lesson.type)} status={lessonState(lesson.id, progress)} />
                  ))}
                </ol>
              </details>
            );
          })}
        </div>

        {course.awardKind ? (
          <aside className="course-reward" aria-labelledby="course-reward-title">
            <KIconTile icon={course.awardKind === "BADGE" ? "badge" : "certificate"} tone={course.award ? "accent" : "neutral"} />
            <h2 id="course-reward-title">{course.awardKind === "BADGE" ? t("Cursusbadge", "Kurs rozeti") : t("Certificaat", "Sertifika")}</h2>
            {course.award ? (
              <>
                <KStatusText status="done">
                  {t("Behaald op ", "Kazanıldı: ")}<time dateTime={course.award.issuedAt.toISOString()}>{formatAwardDate(course.award.issuedAt, language)}</time>
                </KStatusText>
                <p>{course.award.organizationName}</p>
              </>
            ) : (
              <>
                <p>{t(`Rond alle ${format(total)} lessen af om je ${awardName} te halen.`, `${awardName.charAt(0).toUpperCase()}${awardName.slice(1)} kazanmak için ${format(total)} dersin hepsini bitir.`)}</p>
                <KProgressBar done={done} total={total} label={t("Afgeronde lessen", "Tamamlanan dersler")} language={language} />
              </>
            )}
          </aside>
        ) : null}
      </div>
      <LegacyLessonAnchor lessons={legacyLessons} />
    </LearnerShell>
  );
}
