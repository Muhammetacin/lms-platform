import { aiProposalHandlers } from "@/lib/ai-generation-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ generationId: string }> }) {
  return aiProposalHandlers.get(request, (await params).generationId);
}
