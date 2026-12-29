import { AuthorizationError } from "@/lib/authorization-core";
import { TenantContextError } from "@/lib/tenant-context-core";
import { logFailure } from "./log-failure.ts";

export const taskJson = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export function taskError(error: unknown) {
  if (error instanceof AuthorizationError || error instanceof TenantContextError) return taskJson({ error: error.code }, error.status);
  logFailure("Task request could not be completed.", error);
  return taskJson({ error: "task_unavailable" }, 503);
}
