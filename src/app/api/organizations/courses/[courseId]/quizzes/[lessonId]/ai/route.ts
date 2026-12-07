import type { AiQuizAddress } from "@/lib/ai-quiz-core";
import { aiQuizHandlers } from "@/lib/ai-generation-server";

export const dynamic = "force-dynamic";
// Generation can take a while for long lessons.
export const maxDuration = 120;

export async function POST(request: Request, { params }: { params: Promise<AiQuizAddress> }) {
  return aiQuizHandlers.generate(request, await params);
}
