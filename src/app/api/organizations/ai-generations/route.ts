import { aiProposalHandlers } from "@/lib/ai-generation-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return aiProposalHandlers.list(request);
}
