import { courseAiApprovalHandlers } from "@/lib/course-ai-approval-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ courseId: string }> };

/** A school administrator approves the AI content of a draft course. */
export async function POST(request: Request, { params }: Context) {
  return courseAiApprovalHandlers.POST(request, (await params).courseId);
}

/** A school administrator withdraws that approval. */
export async function DELETE(request: Request, { params }: Context) {
  return courseAiApprovalHandlers.DELETE(request, (await params).courseId);
}
