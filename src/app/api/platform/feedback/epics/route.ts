import { feedbackTriageHandlers as handlers } from "@/lib/feedback-triage-server";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handlers.epics(request);
}

export function POST(request: Request) {
  return handlers.createEpic(request);
}
