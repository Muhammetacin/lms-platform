import { feedbackTriageHandlers as handlers } from "@/lib/feedback-triage-server";

export const dynamic = "force-dynamic";

/** Up to 100 tickets at once: epic, status or priority. */
export function POST(request: Request) {
  return handlers.bulk(request);
}
