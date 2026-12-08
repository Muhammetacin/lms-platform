import { aiCourseHandlers } from "@/lib/ai-generation-server";

export const dynamic = "force-dynamic";

/** LMS-132: create a draft course from the teacher's own AI outline. */
export async function POST(request: Request, { params }: { params: Promise<{ generationId: string }> }) {
  return aiCourseHandlers.create(request, (await params).generationId);
}
