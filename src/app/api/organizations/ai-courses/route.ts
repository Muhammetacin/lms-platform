import { aiCourseHandlers } from "@/lib/ai-generation-server";

export const dynamic = "force-dynamic";
// A full outline with lesson texts can take a few minutes.
export const maxDuration = 300;

/** LMS-132: generate a draft course outline. */
export async function POST(request: Request) {
  return aiCourseHandlers.generate(request);
}
