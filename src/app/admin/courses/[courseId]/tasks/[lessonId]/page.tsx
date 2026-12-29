import { StatusBadge } from "@/components/status-badge";
import { PageHeader } from "@/components/page-header";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { aiWorkplaceHref } from "@/lib/ai-workplace-core";
import { UiIcon } from "@/components/ui-icon";
import { AiProposalBanner } from "@/components/ai-proposal-banner";
import { AiTaskAuthoring, type AiTaskDraft } from "@/components/ai-task-authoring";
import { CourseTaskForm } from "@/components/course-task-form";
import { getAiProposalForBuilder, getAiQuizPanelData, getAiTaskStore } from "@/lib/ai-generation-server";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { taskStatusLabel, type TaskAddress } from "@/lib/course-task-core";
import { getCourseTaskStore, requireTaskReviewer } from "@/lib/course-task-server";
import "@/components/quiz.css";
import "@/components/ai-quiz.css";

export const dynamic = "force-dynamic";

export default async function ReviewTaskPage({ params, searchParams }: {
  params: Promise<TaskAddress>;
  searchParams: Promise<{ voorstel?: string | string[] }>;
}) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const address = await params;
  const { voorstel } = await searchParams;
  let initialDraft: AiTaskDraft | null = null;
  let task;
  let authoring;
  let panel: Awaited<ReturnType<typeof getAiQuizPanelData>> | null = null;
  try {
    const tenant = await requireTaskReviewer();
    // LMS-131: in a draft course the teacher writes the task (optionally with AI); once published, submissions are reviewed.
    authoring = await (await getAiTaskStore()).getForAuthoring(tenant.organizationId, address);
    if (authoring?.editable) panel = await getAiQuizPanelData(address.courseId);
    // v1.6.1: a proposal from the AI-werkplek is reviewed here, with the normal task builder.
    if (authoring?.editable && typeof voorstel === "string") {
      const proposal = await getAiProposalForBuilder(voorstel, { builder: "task", lessonId: address.lessonId });
      const output = proposal?.output as { instructions?: unknown; criteria?: unknown } | undefined;
      if (proposal && typeof output?.instructions === "string" && Array.isArray(output.criteria)) {
        initialDraft = { generationId: proposal.id, instructions: output.instructions, criteria: output.criteria.filter((item): item is string => typeof item === "string") };
      }
    }
    task = authoring?.editable ? null : await (await getCourseTaskStore(tenant)).getForReview(tenant.organizationId, address);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  if (authoring?.editable && panel) {
    return (
      <div className="admin-page quiz-page">
        <Link className="back-link" href={`/admin/courses/${address.courseId}`}>{t("← Terug naar cursus", "← Kursa dön")}</Link>
        <PageHeader title={authoring.title} eyebrow={t("Taak opstellen", "Görev hazırlama")} />
        {panel.available && !initialDraft ? (
          <p className="ai-workplace-entry">
            <Link className="secondary-action ui-action-with-icon" href={aiWorkplaceHref("TASK", address.courseId, address.lessonId)} prefetch={false}>
              <UiIcon name="sparkle" />{t("Met de AI-assistent", "Yapay zekâ asistanıyla")}
            </Link>
          </p>
        ) : null}
        {initialDraft ? <AiProposalBanner generationId={initialDraft.generationId} returnHref={`/admin/courses/${address.courseId}/tasks/${address.lessonId}`}
          subject={t("de opdracht", "ödevi")} /> : null}
        <AiTaskAuthoring address={address} task={{ instructions: authoring.instructions, criteria: authoring.criteria }} panel={panel} initialDraft={initialDraft} />
      </div>
    );
  }
  if (!task) notFound();

  return (
    <div className="admin-page quiz-page">
      <Link className="back-link" href={`/admin/courses/${address.courseId}`}>{t("← Terug naar cursus", "← Kursa dön")}</Link>
      <PageHeader title={task.title} eyebrow={t("Taakbeoordeling", "Görev değerlendirme")} />
      <p className="preview-text">{task.textContent}</p>
      {task.taskCriteria.length ? (
        <section className="quiz-card task-criteria" aria-labelledby="task-criteria-title">
          <h2 id="task-criteria-title">{t("Beoordelingscriteria", "Değerlendirme ölçütleri")}</h2>
          <ul>{task.taskCriteria.map((criterion, index) => <li key={index}>{criterion}</li>)}</ul>
        </section>
      ) : null}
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
