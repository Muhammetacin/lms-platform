import { RELEASE_VERSION } from "./release-version.ts";

export const HEALTH_DATABASE_TIMEOUT_MS = 3000;

export type HealthReport = {
  status: "ok" | "unavailable";
  database: "ok" | "unavailable";
  version: string;
  checkedAt: string;
};

/**
 * Liveness and database readiness for the hosting healthcheck and an external
 * uptime monitor. The report never contains hostnames, error messages or
 * configuration, so it is safe to expose without a session.
 */
export async function checkHealth(
  probeDatabase: () => Promise<unknown>,
  { now = () => new Date(), timeoutMs = HEALTH_DATABASE_TIMEOUT_MS }: { now?: () => Date; timeoutMs?: number } = {},
): Promise<HealthReport> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
  });
  let database: HealthReport["database"] = "ok";
  try {
    await Promise.race([probeDatabase(), timeout]);
  } catch {
    database = "unavailable";
  } finally {
    clearTimeout(timer);
  }
  return { status: database === "ok" ? "ok" : "unavailable", database, version: RELEASE_VERSION, checkedAt: now().toISOString() };
}
