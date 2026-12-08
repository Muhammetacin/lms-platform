import { classBadgeHandlers } from "@/lib/class-badge-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ badgeId: string; awardId: string }> };

/** A teacher revokes a class badge from a learner. */
export async function DELETE(request: Request, { params }: Context) {
  const { badgeId, awardId } = await params;
  return classBadgeHandlers.revoke(request, badgeId, awardId);
}
