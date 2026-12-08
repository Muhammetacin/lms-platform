import { classBadgeHandlers } from "@/lib/class-badge-server";

export const dynamic = "force-dynamic";

/** LMS-140: class badges of the school. */
export async function GET(request: Request) {
  return classBadgeHandlers.list(request);
}

/** A teacher creates a class badge. */
export async function POST(request: Request) {
  return classBadgeHandlers.create(request);
}
