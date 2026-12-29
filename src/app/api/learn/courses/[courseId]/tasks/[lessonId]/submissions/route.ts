import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { parseTaskSubmission, type TaskAddress } from "@/lib/course-task-core";
import { taskError, taskJson } from "@/lib/course-task-http";
import { getCourseTaskStore } from "@/lib/course-task-server";
import { requireTenantContext } from "@/lib/tenant-context";

export async function POST(request: Request, { params }: { params: Promise<TaskAddress> }) {
  if (!isTrustedAuthRequest(request)) return taskJson({ error: "invalid_request" }, 403);
  try {
    const tenant = await requireTenantContext();
    if (tenant.role !== "MEMBER") return taskJson({ error: "forbidden" }, 403);
    const input = parseTaskSubmission(await readJsonBody(request, 65_536));
    if (!input) return taskJson({ error: "invalid_task_submission" }, 400);
    const result = await (await getCourseTaskStore(tenant)).submit(tenant, await params, input);
    if (result === "saved") return taskJson({ success: true });
    if (result === "missing") return taskJson({ error: "task_not_found" }, 404);
    return taskJson({ error: "task_submission_conflict" }, 409);
  } catch (error) {
    return taskError(error);
  }
}
