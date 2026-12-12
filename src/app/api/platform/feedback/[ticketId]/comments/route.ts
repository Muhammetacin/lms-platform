import { feedbackTriageHandlers as handlers } from "@/lib/feedback-triage-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ ticketId: string }> };

/** Reaction for the submitter, or an internal note. */
export async function POST(request: Request, { params }: Context) {
  return handlers.comment(request, (await params).ticketId);
}
