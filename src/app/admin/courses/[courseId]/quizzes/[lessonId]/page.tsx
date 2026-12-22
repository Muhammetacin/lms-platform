import { KCrumbs, KPageHeader } from "@/components/kademe-ui";
import { quizKindLabel } from "@/components/quiz-kind";
import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { notFound, redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { AiProposalBanner } from "@/components/ai-proposal-banner";
import { AiQuizAuthoring, type AiQuizDraft } from "@/components/ai-quiz-authoring";
import { getAiProposalForBuilder, getAiQuizPanelData } from "@/lib/ai-generation-server";
import type { AuthorQuizQuestion } from "@/lib/quiz-core";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import type { AuthorQuiz, QuizAddress } from "@/lib/quiz-author-core";
import { getAuthorQuiz, getQuizReview } from "@/lib/quiz-author-server";
import { QuizReviewList } from "@/components/quiz-review-list";
import { UiIcon } from "@/components/ui-icon";
import { aiWorkplaceHref } from "@/lib/ai-workplace-core";
import Link from "next/link";
import "@/components/quiz.css";
import "@/components/ai-quiz.css";

export const dynamic = "force-dynamic";

export default async function AuthorQuizPage({ params, searchParams }: {
  params: Promise<QuizAddress>;
  searchParams: Promise<{ voorstel?: string | string[] }>;
}) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const address = await params;
  const { voorstel } = await searchParams;
  let quiz: AuthorQuiz | null;
  let panel: Awaited<ReturnType<typeof getAiQuizPanelData>>;
  let review: Awaited<ReturnType<typeof getQuizReview>> = null;
  let initialDraft: AiQuizDraft | null = null;
  try {
    quiz = await getAuthorQuiz(address);
    // LMS-133: learners only answer published quizzes, so open answers wait for review there.
    if (quiz && !quiz.editable) review = await getQuizReview(address);
    panel = quiz ? await getAiQuizPanelData(address.courseId) : { available: false, reason: "disabled", sources: [] };
    // v1.6.1: a proposal from the AI-werkplek is reviewed here, with the normal quiz builder.
    if (quiz?.editable && typeof voorstel === "string") {
      const proposal = await getAiProposalForBuilder(voorstel, { builder: "quiz", lessonId: address.lessonId });
      if (proposal && Array.isArray(proposal.output)) {
        initialDraft = { generationId: proposal.id, questions: proposal.output as AuthorQuizQuestion[], kind: proposal.kind === "COURSE" || proposal.kind === "TASK" ? "QUIZ" : proposal.kind };
      }
    }
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  if (!quiz) notFound();
  const { format } = interfaceNumber(language);
  const kind = quiz.settings?.kind ?? "QUIZ";
  const kindName = quizKindLabel(kind, t);
  const crossword = kind === "CROSSWORD";
  const count = quiz.questions.length;

  return (
    <div className="admin-page k-admin-page quiz-page">
      <KCrumbs label={t("Kruimelpad", "Konum")} items={[
        { label: t("Cursussen", "Kurslar"), href: "/admin/courses" },
        { label: quiz.courseTitle ?? t("Cursus", "Kurs"), href: `/admin/courses/${address.courseId}` },
        { label: quiz.title },
      ]} />
      <KPageHeader eyebrow={quiz.editable ? t(`${kindName} bewerken`, `${kindName} düzenle`) : kindName} title={quiz.title}
        description={crossword ? t(`${kindName} · ${format(count)} ${count === 1 ? "woord" : "woorden"}`, `${kindName} · ${format(count)} kelime`)
          : t(`${kindName} · ${format(count)} ${count === 1 ? "vraag" : "vragen"}`, `${kindName} · ${format(count)} soru`)}
        actions={quiz.editable && panel.available && !initialDraft ? (
          <Link className="secondary-action ui-action-with-icon" href={aiWorkplaceHref(kind, address.courseId, address.lessonId)} prefetch={false}>
            <UiIcon name="sparkle" />{t("Met de AI-assistent", "Yapay zekâ asistanıyla")}
          </Link>
        ) : undefined} />
      {review && review.attempts.length > 0 ? (
        <QuizReviewList address={address}
          attempts={review.attempts.map((attempt) => ({ ...attempt, submittedAt: attempt.submittedAt.toISOString() }))} />
      ) : null}
      {initialDraft ? <AiProposalBanner generationId={initialDraft.generationId} returnHref={`/admin/courses/${address.courseId}/quizzes/${address.lessonId}`}
        subject={crossword || initialDraft.kind === "CROSSWORD" ? t("de woorden", "kelimeleri") : t("de vragen", "soruları")} /> : null}
      <AiQuizAuthoring address={address} quiz={quiz} panel={panel} initialDraft={initialDraft} />
    </div>
  );
}
