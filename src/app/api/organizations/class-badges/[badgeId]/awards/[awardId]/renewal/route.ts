import { classBadgeHandlers } from "@/lib/class-badge-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ badgeId: string; awardId: string }> };

/** LMS-140: a teacher approves a class badge again for another period. */
export async function POST(request: Request, { params }: Context) {
  const { badgeId, awardId } = await params;
  return classBadgeHandlers.renew(request, badgeId, awardId);
}

/** A teacher does not renew: the badge lapses at its expiry date. */
export async function DELETE(request: Request, { params }: Context) {
  const { badgeId, awardId } = await params;
  return classBadgeHandlers.decline(request, badgeId, awardId);
}
