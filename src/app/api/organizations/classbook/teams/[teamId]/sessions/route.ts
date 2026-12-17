import { classbookHandlers } from "@/lib/classbook-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ teamId: string }> };

/** A teacher puts a lesson (lesmoment) in the klasboek, also ahead of time. */
export async function POST(request: Request, { params }: Context) {
  return classbookHandlers.createSession(request, (await params).teamId);
}
