import { classbookHandlers } from "@/lib/classbook-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ sessionId: string }> };

/** Saves the attendance of a lesson (from the lesson day on). */
export async function PUT(request: Request, { params }: Context) {
  return classbookHandlers.recordAttendance(request, (await params).sessionId);
}
