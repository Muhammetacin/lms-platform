import { StatusBadge } from "@/components/status-badge";
import { PageHeader } from "@/components/page-header";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CourseTaskForm } from "@/components/course-task-form";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { taskStatusLabel, type TaskAddress } from "@/lib/course-task-core";
import { getCourseTaskStore } from "@/lib/course-task-server";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import "@/components/quiz.css";

export const dynamic = "force-dynamic";

export default async function LearnerTaskPage({ params }: { params: Promise<TaskAddress> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const access = await resolvePortalAccess(getTenantContext);
  if (access.destination === "forbidden" || access.destination === "unavailable") {
    return <PortalAccessNotice reason={access.destination} />;
  }
  if (access.destination !== "/learn") redirect(access.destination);
  const address = await params;
  let task;
  try {
    task = await (await getCourseTaskStore()).getForLearner(access.tenant, address);
  } catch {
    return <PortalAccessNotice reason="unavailable" />;
  }
  if (!task) notFound();
  const latest = task.taskSubmissions[0];

  return (
    <LearnerShell>
      <Link className="back-link" href={`/learn/courses/${address.courseId}`}>{t("← Terug naar cursus", "← Kursa dön")}</Link>
      <PageHeader title={task.title} eyebrow={t("Taak", "Görev")} />
      <p className="preview-text">{task.textContent}</p>
      {(!latest || latest.status === "REJECTED") ? (
        <CourseTaskForm key={latest?.id ?? "new"}
          endpoint={`/api/learn/courses/${address.courseId}/tasks/${address.lessonId}/submissions`} />
      ) : null}
      {task.taskSubmissions.length > 0 ? (
        <section className="quiz-form" aria-label={t("Jouw inzendingen", "Gönderimleriniz")}>
          <h2>{t("Jouw inzendingen", "Gönderimleriniz")}</h2>
          {task.taskSubmissions.map((attempt) => (
            <article className="quiz-card" key={attempt.id}>
              <h3><StatusBadge tone={attempt.status === "APPROVED" ? "positive" : attempt.status === "REJECTED" ? "negative" : "info"}>{taskStatusLabel(attempt.status, language)}</StatusBadge></h3>
              <p className="preview-text">{attempt.text}</p>
              {attempt.feedback ? <p className="preview-text"><strong>{t("Feedback", "Geri bildirim")}</strong> · {attempt.feedback}</p> : null}
            </article>
          ))}
        </section>
      ) : null}
    </LearnerShell>
  );
}
