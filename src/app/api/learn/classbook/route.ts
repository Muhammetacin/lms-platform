import { classbookHandlers } from "@/lib/classbook-server";

export const dynamic = "force-dynamic";

/** LMS-163 (#194): the learner's (and parents') week in the klasboek: own classes, notes, homework, own attendance. */
export async function GET(request: Request) {
  return classbookHandlers.learnerWeek(request);
}
