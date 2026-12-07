import type { TaskAuthoringAddress } from "@/lib/ai-task-core";
import { aiTaskHandlers } from "@/lib/ai-generation-server";

export const dynamic = "force-dynamic";
// Generation can take a while for long lessons.
export const maxDuration = 120;

export async function POST(request: Request, { params }: { params: Promise<TaskAuthoringAddress> }) {
  return aiTaskHandlers.generate(request, await params);
}
