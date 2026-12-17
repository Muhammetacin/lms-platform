import { classbookHandlers } from "@/lib/classbook-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ teamId: string }> };

/** One week (`?week=YYYY-MM-DD`, default this week) of a klas: lessons, attendance and learners. */
export async function GET(request: Request, { params }: Context) {
  return classbookHandlers.teamWeek(request, (await params).teamId);
}
