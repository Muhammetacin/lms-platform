import { KCrumbs, KPageHeader } from "@/components/kademe-ui";
import { quizKindLabel } from "@/components/quiz-kind";
import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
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
          : t(`${kindName} · ${format(count)} ${count === 1 ? "vraag" : "vragen"}`, `${kindName} · ${format(count)} soru`)} />
      {review && review.attempts.length > 0 ? (
        <QuizReviewList address={address}
          attempts={review.attempts.map((attempt) => ({ ...attempt, submittedAt: attempt.submittedAt.toISOString() }))} />
      ) : null}
      <AiQuizAuthoring address={address} quiz={quiz} panel={panel} />
    </div>
  );
}
