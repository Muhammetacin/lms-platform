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
import { getAuthorQuiz } from "@/lib/quiz-author-server";
import "@/components/quiz.css";
import "@/components/ai-quiz.css";

export const dynamic = "force-dynamic";

export default async function AuthorQuizPage({ params }: { params: Promise<QuizAddress> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const address = await params;
  let quiz: AuthorQuiz | null;
  let panel: Awaited<ReturnType<typeof getAiQuizPanelData>>;
  try {
    quiz = await getAuthorQuiz(address);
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
      <AiQuizAuthoring address={address} quiz={quiz} panel={panel} />
    </div>
  );
}
