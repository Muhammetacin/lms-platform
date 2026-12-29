import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { QuizPlayer } from "@/components/quiz-player";
import { quizKindLabel } from "@/components/quiz-kind";
import type { LearnerQuiz } from "@/lib/learner-quiz-core";
import { getLearnerQuizStore } from "@/lib/learner-quiz-server";
import { getLearnerCourseStore, type LearnerCourseStore } from "@/lib/learner-course-server";
import { lessonHref, lessonPosition } from "@/lib/learner-lesson-path";
import { resolvePortalAccess } from "@/lib/portal-access";
import type { QuizAddress } from "@/lib/quiz-author-core";
import { getTenantContext } from "@/lib/tenant-context";
import "@/components/quiz.css";
import "../../../../courses.css";
import { logFailure } from "@/lib/log-failure";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Quiz | Kademe", "Test | Kademe") };
}

/**
 * Kademe 2.0 (v1.4.14, #211): quizscherm met kruimelpad en "Les 4 van 6" zoals het lesscherm. Na een geslaagde
 * poging gaat de hoofdknop naar de volgende les.
 */
export default async function LearnerQuizPage({ params }: { params: Promise<QuizAddress> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const access = await resolvePortalAccess(getTenantContext);
  const { destination } = access;
  if (destination === "forbidden" || destination === "unavailable") {
    return <PortalAccessNotice reason={destination} />;
  }
  if (destination !== "/learn") redirect(destination);

  const address = await params;
  let quiz: LearnerQuiz | null;
  let course: Awaited<ReturnType<LearnerCourseStore["get"]>>;
  try {
    [quiz, course] = await Promise.all([
      (await getLearnerQuizStore()).get(access.tenant, address),
      (await getLearnerCourseStore()).get(access.tenant, address.courseId),
    ]);
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/learn/courses/[courseId]/quizzes/[lessonId]" });
    return <PortalAccessNotice reason="unavailable" />;
  }
  if (!quiz || !course) notFound();
  const coursePath = `/learn/courses/${course.id}`;
  const position = lessonPosition(course.modules, address.lessonId);
  const next = position?.next
    ? { href: lessonHref(course.id, position.next), label: t("Volgende les", "Sonraki ders") }
    : { href: coursePath, label: t("Terug naar de cursus", "Kursa dön") };
  const kind = quizKindLabel(quiz.kind ?? "QUIZ", t);

  return (
    <LearnerShell>
      <nav className="k-breadcrumb" aria-label={t("Kruimelpad", "İçerik yolu")}>
        <ol>
          <li><Link href="/learn" prefetch={false}>{t("Mijn cursussen", "Kurslarım")}</Link></li>
          <li><Link href={coursePath} prefetch={false}>{course.title}</Link></li>
          <li aria-current="page">{quiz.title}</li>
        </ol>
      </nav>
      <div className="quiz-page quiz-screen">
        <header className="lesson-screen-header">
          <p className="k-eyebrow">
            {position ? `${t(`Les ${format(position.number)} van ${format(position.total)}`, `${format(position.total)} dersten ${format(position.number)}.`)} · ` : null}<span>{kind}</span>
          </p>
          <h1>{quiz.title}</h1>
        </header>
        <QuizPlayer userId={access.tenant.userId} address={address} quiz={quiz} next={next} coursePath={coursePath} />
      </div>
    </LearnerShell>
  );
}
