import { feedbackHandlers } from "@/lib/feedback-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ ticketId: string; attachmentId: string }> };

/** Serves a private screenshot to whoever may open the ticket. */
export async function GET(request: Request, { params }: Context) {
  const { ticketId, attachmentId } = await params;
  return feedbackHandlers.download(request, ticketId, attachmentId);
}

/** The submitter removes a screenshot while the ticket is open. */
export async function DELETE(request: Request, { params }: Context) {
  const { ticketId, attachmentId } = await params;
  return feedbackHandlers.removeAttachment(request, ticketId, attachmentId);
}
