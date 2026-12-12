import { feedbackHandlers } from "@/lib/feedback-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ ticketId: string }> };

/** The submitter reacts on the own ticket. */
export async function POST(request: Request, { params }: Context) {
  return feedbackHandlers.comment(request, (await params).ticketId);
}
