import { feedbackHandlers } from "@/lib/feedback-server";

export const dynamic = "force-dynamic";

/** Own tickets, or with `?scope=school` every ticket of the school (directeur). */
export function GET(request: Request) {
  return feedbackHandlers.list(request);
}

/** A teacher, school administrator, directeur or platformbeheerder files a ticket. */
export function POST(request: Request) {
  return feedbackHandlers.create(request);
}
