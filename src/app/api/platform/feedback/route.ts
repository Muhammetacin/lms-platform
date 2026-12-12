import { feedbackTriageHandlers as handlers } from "@/lib/feedback-triage-server";

export const dynamic = "force-dynamic";

/** Triage queue over all schools (platformbeheerder). */
export function GET(request: Request) {
  return handlers.queue(request);
}
