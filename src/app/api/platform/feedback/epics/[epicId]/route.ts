import { feedbackTriageHandlers as handlers } from "@/lib/feedback-triage-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ epicId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  return handlers.updateEpic(request, (await params).epicId);
}
