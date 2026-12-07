import type { TaskAuthoringAddress } from "@/lib/ai-task-core";
import { aiTaskHandlers } from "@/lib/ai-generation-server";

export const dynamic = "force-dynamic";

/** LMS-131: save task instructions and assessment criteria (draft courses only). */
export async function PUT(request: Request, { params }: { params: Promise<TaskAuthoringAddress> }) {
  return aiTaskHandlers.save(request, await params);
}
