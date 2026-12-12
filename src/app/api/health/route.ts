import { checkHealth } from "@/lib/health-core";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

/** GET /api/health: 200 when the app and PostgreSQL answer, 503 otherwise (#46). */
export async function GET() {
  const report = await checkHealth(async () => {
    const { db } = await import("@/lib/db");
    await db.$queryRaw`SELECT 1`;
  });
  if (report.status !== "ok") {
    // Fixed marker for a log-based alert on the hosting provider; no error details.
    console.error("lms_health_unavailable", { database: report.database });
  }
  return Response.json(report, { status: report.status === "ok" ? 200 : 503, headers });
}
