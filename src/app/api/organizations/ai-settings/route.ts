import { aiSettingsHandlers } from "@/lib/ai-generation-server";

export const dynamic = "force-dynamic";

export function GET() {
  return aiSettingsHandlers.GET();
}

export function PUT(request: Request) {
  return aiSettingsHandlers.PUT(request);
}
