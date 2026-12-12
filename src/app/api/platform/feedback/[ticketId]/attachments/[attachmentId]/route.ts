import { feedbackTriageHandlers as handlers } from "@/lib/feedback-triage-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ ticketId: string; attachmentId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { ticketId, attachmentId } = await params;
  return handlers.download(request, ticketId, attachmentId);
}

export async function DELETE(request: Request, { params }: Context) {
  const { ticketId, attachmentId } = await params;
  return handlers.deleteAttachment(request, ticketId, attachmentId);
}
