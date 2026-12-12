import { feedbackHandlers } from "@/lib/feedback-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ ticketId: string }> };

/** One ticket with screenshots and timeline (without priority or internal notes). */
export async function GET(request: Request, { params }: Context) {
  return feedbackHandlers.get(request, (await params).ticketId);
}
