import { interfaceNumber, interfaceText, interfaceLocale } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CourseTaskForm } from "@/components/course-task-form";
import { KStatusText, type KStatus } from "@/components/kademe-ui";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { UiIcon } from "@/components/ui-icon";
import { taskStatusLabel, type TaskAddress } from "@/lib/course-task-core";
import { getCourseTaskStore } from "@/lib/course-task-server";
import { getLearnerCourseStore } from "@/lib/learner-course-server";
import { lessonHref, lessonPosition } from "@/lib/learner-lesson-path";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import "@/components/quiz.css";
import "../../../../courses.css";
import { logFailure } from "@/lib/log-failure";

export const dynamic = "force-dynamic";

type Status = "PENDING" | "REJECTED" | "APPROVED";
const statusKind: Record<Status, KStatus> = { PENDING: "waiting", REJECTED: "warning", APPROVED: "done" };

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join("");
}

/**
 * Kademe 2.0 (v1.4.11, #210): opdrachtscherm. Bovenaan wat je nu moet doen, dan de status van je laatste
 * inzending met de feedback van de leraar (naam en initialen); teruggestuurd = "Probeer het nog eens" met het
 * formulier eronder; eerdere inzendingen staan ingeklapt.
 */
export default async function LearnerTaskPage({ params }: { params: Promise<TaskAddress> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const access = await resolvePortalAccess(getTenantContext);
  if (access.destination === "forbidden" || access.destination === "unavailable") {
    return <PortalAccessNotice reason={access.destination} />;
  }
  if (access.destination !== "/learn") redirect(access.destination);
  const address = await params;
  let task;
  let course;
  try {
    [task, course] = await Promise.all([
      (await getCourseTaskStore(access.tenant)).getForLearner(access.tenant, address),
      (await getLearnerCourseStore()).get(access.tenant, address.courseId),
    ]);
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/learn/courses/[courseId]/tasks/[lessonId]" });
    return <PortalAccessNotice reason="unavailable" />;
  }
  if (!task || !course) notFound();

  const submissions = [...task.taskSubmissions].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const [latest, ...earlier] = submissions;
  const position = lessonPosition(course.modules, address.lessonId);
  const coursePath = `/learn/courses/${course.id}`;
  const dateFormat = new Intl.DateTimeFormat(interfaceLocale(language), { day: "numeric", month: "long", timeZone: "Europe/Brussels" });
  const canSubmit = !latest || latest.status === "REJECTED";
  const heading = (status: Status) => status === "REJECTED" ? t("Probeer het nog eens", "Tekrar dene") : taskStatusLabel(status, language);

  return (
    <LearnerShell>
      <nav className="k-breadcrumb" aria-label={t("Kruimelpad", "İçerik yolu")}>
        <ol>
          <li><Link href="/learn" prefetch={false}>{t("Mijn cursussen", "Kurslarım")}</Link></li>
          <li><Link href={coursePath} prefetch={false}>{course.title}</Link></li>
          <li aria-current="page">{task.title}</li>
        </ol>
      </nav>
      <article className="lesson-screen task-screen" aria-labelledby="task-title">
        <header className="lesson-screen-header">
          <p className="k-eyebrow">
            {position ? t(`Les ${format(position.number)} van ${format(position.total)} · Opdracht`, `${format(position.total)} dersten ${format(position.number)}. · Ödev`) : t("Opdracht", "Ödev")}
          </p>
          <h1 id="task-title">{task.title}</h1>
          <p className="lesson-screen-meta">{t("20 XP als je leraar je antwoord goedkeurt", "Öğretmenin cevabını onaylarsa 20 XP")}</p>
        </header>

        <section className="task-instructions" aria-labelledby="task-instructions-title">
          <h2 id="task-instructions-title"><UiIcon name="target" />{t("Wat moet je doen?", "Ne yapmalısın?")}</h2>
          <p className="preview-text">{task.textContent}</p>
        </section>

        {latest ? (
          <section className="task-status" data-status={latest.status} aria-labelledby="task-status-title">
            <h2 id="task-status-title"><KStatusText status={statusKind[latest.status]}>{heading(latest.status)}</KStatusText></h2>
            <p className="task-status-text">
              {latest.status === "PENDING" ? t("Je leraar kijkt je antwoord na. Je hoeft niets te doen.", "Öğretmenin cevabını kontrol ediyor. Bir şey yapmana gerek yok.")
                : latest.status === "APPROVED" ? t("Je opdracht is goedgekeurd. Goed gedaan!", "Ödevin onaylandı. Aferin!")
                  : t("Je leraar vraagt je om je antwoord te verbeteren. Lees de feedback en stuur het opnieuw in.", "Öğretmenin cevabını düzeltmeni istiyor. Geri bildirimi oku ve tekrar gönder.")}
            </p>
            {latest.feedback ? (
              <figure className="task-feedback">
                {latest.reviewerName ? <span className="task-feedback-avatar" aria-hidden="true">{initials(latest.reviewerName)}</span> : null}
                <div>
                  <figcaption>{latest.reviewerName ? t(`Feedback van ${latest.reviewerName}`, `${latest.reviewerName} geri bildirimi`) : t("Feedback van je leraar", "Öğretmeninin geri bildirimi")}</figcaption>
                  <blockquote>{latest.feedback}</blockquote>
                </div>
              </figure>
            ) : null}
            <details className="task-answer">
              <summary>{t(`Jouw antwoord van ${dateFormat.format(latest.createdAt)}`, `${dateFormat.format(latest.createdAt)} tarihli cevabın`)}</summary>
              <p className="preview-text">{latest.text}</p>
            </details>
          </section>
        ) : null}

        {canSubmit ? (
          <section className="task-submit" aria-labelledby="task-submit-title">
            <h2 id="task-submit-title">{latest ? t("Nieuw antwoord", "Yeni cevap") : t("Jouw antwoord", "Cevabın")}</h2>
            <CourseTaskForm key={latest?.id ?? "new"} endpoint={`/api/learn/courses/${address.courseId}/tasks/${address.lessonId}/submissions`} />
          </section>
        ) : null}

        {earlier.length > 0 ? (
          <details className="task-earlier">
            <summary>{t(`Eerdere inzendingen (${format(earlier.length)})`, `Önceki gönderimler (${format(earlier.length)})`)}</summary>
            <ol>
              {earlier.map((attempt) => (
                <li key={attempt.id}>
                  <h3><KStatusText status={statusKind[attempt.status]}>{taskStatusLabel(attempt.status, language)}</KStatusText></h3>
                  <p className="task-earlier-date">{dateFormat.format(attempt.createdAt)}</p>
                  <p className="preview-text">{attempt.text}</p>
                  {attempt.feedback ? <p className="preview-text"><strong>{t("Feedback", "Geri bildirim")}</strong> · {attempt.feedback}</p> : null}
                </li>
              ))}
            </ol>
          </details>
        ) : null}
      </article>
      {position ? (
        <nav className="k-action-bar" aria-label={t("Lesnavigatie", "Ders gezinmesi")}>
          <div className="k-action-bar-inner">
            <div className="k-action-bar-previous">
              <Link className="secondary-action ui-action-with-icon" href={position.previous ? lessonHref(course.id, position.previous) : coursePath} prefetch={false}>
                <UiIcon name="previous" />{position.previous ? t("Vorige", "Önceki") : t("Cursus", "Kurs")}
              </Link>
            </div>
            <p className="k-action-bar-position">{t(`Les ${format(position.number)} van ${format(position.total)}`, `${format(position.total)} dersten ${format(position.number)}.`)}</p>
            <div className="k-action-bar-primary">
              {position.next && latest && latest.status !== "REJECTED" ? (
                <Link className="primary-action ui-action-with-icon" href={lessonHref(course.id, position.next)} prefetch={false}>{t("Volgende les", "Sonraki ders")}<UiIcon name="arrow" /></Link>
              ) : (
                <Link className="secondary-action" href={coursePath} prefetch={false}>{t("Terug naar cursus", "Kursa dön")}</Link>
              )}
            </div>
          </div>
        </nav>
      ) : null}
    </LearnerShell>
  );
}
