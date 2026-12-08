import { PageHeader } from "@/components/page-header";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { AiQuizAuthoring } from "@/components/ai-quiz-authoring";
import { getAiQuizPanelData } from "@/lib/ai-generation-server";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import type { AuthorQuiz, QuizAddress } from "@/lib/quiz-author-core";
import { getAuthorQuiz, getQuizReview } from "@/lib/quiz-author-server";
import { QuizReviewList } from "@/components/quiz-review-list";
import "@/components/quiz.css";
import "@/components/ai-quiz.css";

export const dynamic = "force-dynamic";

export default async function AuthorQuizPage({ params }: { params: Promise<QuizAddress> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const address = await params;
  let quiz: AuthorQuiz | null;
  let panel: Awaited<ReturnType<typeof getAiQuizPanelData>>;
  let review: Awaited<ReturnType<typeof getQuizReview>> = null;
  try {
    quiz = await getAuthorQuiz(address);
    // LMS-133: learners only answer published quizzes, so open answers wait for review there.
    if (quiz && !quiz.editable) review = await getQuizReview(address);
    panel = quiz ? await getAiQuizPanelData(address.courseId) : { available: false, reason: "disabled", sources: [] };
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  if (!quiz) notFound();

  return (
    <div className="admin-page quiz-page">
      <Link className="back-link" href={`/admin/courses/${address.courseId}`}>{t("← Terug naar cursus", "← Kursa dön")}</Link>
      <PageHeader title={quiz.title} eyebrow={t("Quizbewerking", "Test düzenleme")} />
      {review && review.attempts.length > 0 ? (
        <QuizReviewList address={address}
          attempts={review.attempts.map((attempt) => ({ ...attempt, submittedAt: attempt.submittedAt.toISOString() }))} />
      ) : null}
      <AiQuizAuthoring address={address} quiz={quiz} panel={panel} />
    </div>
  );
}
