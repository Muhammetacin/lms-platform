import { StatusBadge } from "@/components/status-badge";
import { PageHeader } from "@/components/page-header";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { CourseTaskForm } from "@/components/course-task-form";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { taskStatusLabel, type TaskAddress } from "@/lib/course-task-core";
import { getCourseTaskStore, requireTaskReviewer } from "@/lib/course-task-server";
import "@/components/quiz.css";

export const dynamic = "force-dynamic";

export default async function ReviewTaskPage({ params }: { params: Promise<TaskAddress> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const address = await params;
  let task;
  try {
    const tenant = await requireTaskReviewer();
    task = await (await getCourseTaskStore()).getForReview(tenant.organizationId, address);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  if (!task) notFound();

  return (
    <div className="admin-page quiz-page">
      <Link className="back-link" href={`/admin/courses/${address.courseId}`}>{t("← Terug naar cursus", "← Kursa dön")}</Link>
      <PageHeader title={task.title} eyebrow={t("Taakbeoordeling", "Görev değerlendirme")} />
      <p className="preview-text">{task.textContent}</p>
      <h2>{t("Inzendingen", "Gönderimler")}</h2>
      {task.taskSubmissions.length === 0 ? <p>{t("Er zijn nog geen inzendingen.", "Henüz gönderim yok.")}</p> : null}
      {task.taskSubmissions.map((attempt) => (
        <article className="quiz-card" key={attempt.id}>
          <h3>{attempt.membership.user.name || attempt.membership.user.email}</h3>
          <p><StatusBadge tone={attempt.status === "APPROVED" ? "positive" : attempt.status === "REJECTED" ? "negative" : "info"}>{taskStatusLabel(attempt.status, language)}</StatusBadge></p>
          <p className="preview-text">{attempt.text}</p>
          {attempt.feedback ? <p className="preview-text"><strong>{t("Feedback", "Geri bildirim")}</strong> · {attempt.feedback}</p> : null}
          {attempt.status === "PENDING" ? <CourseTaskForm review
            endpoint={`/api/organizations/courses/${address.courseId}/tasks/${address.lessonId}/submissions/${attempt.id}`} /> : null}
        </article>
      ))}
    </div>
  );
}
