import { aiProposalHandlers } from "@/lib/ai-generation-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ generationId: string }> }) {
  return aiProposalHandlers.discard(request, (await params).generationId);
}
