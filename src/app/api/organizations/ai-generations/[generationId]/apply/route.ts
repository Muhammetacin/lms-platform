import { aiQuizHandlers } from "@/lib/ai-generation-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ generationId: string }> }) {
  return aiQuizHandlers.apply(request, (await params).generationId);
}
