import { classbookHandlers } from "@/lib/classbook-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ sessionId: string }> };

/** A teacher changes the date, topic, note or homework of a lesson. */
export async function PUT(request: Request, { params }: Context) {
  return classbookHandlers.updateSession(request, (await params).sessionId);
}

/** Deletes a lesson; with attendance only a school administrator or the director. */
export async function DELETE(request: Request, { params }: Context) {
  return classbookHandlers.deleteSession(request, (await params).sessionId);
}
