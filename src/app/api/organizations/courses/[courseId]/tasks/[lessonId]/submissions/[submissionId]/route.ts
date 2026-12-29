import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { parseTaskReview, type TaskAddress } from "@/lib/course-task-core";
import { taskError, taskJson } from "@/lib/course-task-http";
import { getCourseTaskStore, requireTaskReviewer } from "@/lib/course-task-server";

export async function PUT(request: Request, { params }: { params: Promise<TaskAddress & { submissionId: string }> }) {
  if (!isTrustedAuthRequest(request)) return taskJson({ error: "invalid_request" }, 403);
  try {
    const tenant = await requireTaskReviewer();
    const input = parseTaskReview(await readJsonBody(request, 16_384));
    if (!input) return taskJson({ error: "invalid_task_review" }, 400);
    const address = await params;
    const result = await (await getCourseTaskStore(tenant)).review(tenant.organizationId, tenant.userId, address, address.submissionId, input);
    if (result === "saved") return taskJson({ success: true });
    if (result === "missing") return taskJson({ error: "task_submission_not_found" }, 404);
    return taskJson({ error: "task_review_conflict" }, 409);
  } catch (error) {
    return taskError(error);
  }
}
