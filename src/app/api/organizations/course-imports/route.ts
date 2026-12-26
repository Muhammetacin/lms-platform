import { courseImportHandlers } from "@/lib/course-import-server";

export const dynamic = "force-dynamic";

/** v2.0.13: create a draft course from a course file. */
export async function POST(request: Request) {
  return courseImportHandlers.POST(request);
}
