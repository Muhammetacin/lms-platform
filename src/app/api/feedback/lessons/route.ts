import { feedbackHandlers } from "@/lib/feedback-server";

export const dynamic = "force-dynamic";

/** Courses and lessons of the school for the lesson picker of a "Fout in lesinhoud" report. */
export function GET(request: Request) {
  return feedbackHandlers.lessonOptions(request);
}
