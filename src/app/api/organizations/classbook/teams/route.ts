import { classbookHandlers } from "@/lib/classbook-server";

export const dynamic = "force-dynamic";

/** LMS-163 (#194): the classes a teacher can keep the klasboek for. */
export async function GET(request: Request) {
  return classbookHandlers.teams(request);
}
