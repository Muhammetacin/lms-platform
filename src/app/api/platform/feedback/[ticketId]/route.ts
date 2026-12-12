import { feedbackTriageHandlers as handlers } from "@/lib/feedback-triage-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ ticketId: string }> };

/** Full ticket incl. priority, epic and internal notes. */
export async function GET(request: Request, { params }: Context) {
  return handlers.get(request, (await params).ticketId);
}

/** Status, priority, category, epic or duplicate. */
export async function PATCH(request: Request, { params }: Context) {
  return handlers.change(request, (await params).ticketId);
}

/** Deletes a ticket with its screenshots and timeline. */
export async function DELETE(request: Request, { params }: Context) {
  return handlers.deleteTicket(request, (await params).ticketId);
}
