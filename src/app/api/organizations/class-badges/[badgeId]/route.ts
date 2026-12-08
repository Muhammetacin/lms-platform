import { classBadgeHandlers } from "@/lib/class-badge-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ badgeId: string }> };

/** A teacher changes a class badge. */
export async function PUT(request: Request, { params }: Context) {
  return classBadgeHandlers.update(request, (await params).badgeId);
}

/** A teacher deletes a class badge that was never handed out. */
export async function DELETE(request: Request, { params }: Context) {
  return classBadgeHandlers.delete(request, (await params).badgeId);
}
