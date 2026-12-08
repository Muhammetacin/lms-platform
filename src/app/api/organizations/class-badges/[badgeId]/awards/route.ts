import { classBadgeHandlers } from "@/lib/class-badge-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ badgeId: string }> };

/** A teacher hands a class badge to one or more learners. */
export async function POST(request: Request, { params }: Context) {
  return classBadgeHandlers.award(request, (await params).badgeId);
}
