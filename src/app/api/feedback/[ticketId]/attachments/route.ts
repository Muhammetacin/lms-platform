import { feedbackHandlers } from "@/lib/feedback-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ ticketId: string }> };

/** Adds one screenshot (raw PNG, JPEG or WEBP body, `?name=` for the file name). */
export async function POST(request: Request, { params }: Context) {
  return feedbackHandlers.upload(request, (await params).ticketId);
}
