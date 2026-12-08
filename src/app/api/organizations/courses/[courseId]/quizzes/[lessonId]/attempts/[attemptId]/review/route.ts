import type { QuizAddress } from "@/lib/quiz-author-core";
import { quizReviewHandler } from "@/lib/quiz-author-server";

export const dynamic = "force-dynamic";

/** LMS-133: a teacher marks the open answers of one attempt as correct or incorrect. */
export async function POST(request: Request, { params }: { params: Promise<QuizAddress & { attemptId: string }> }) {
  const { attemptId, ...address } = await params;
  return quizReviewHandler(request, address, attemptId);
}
