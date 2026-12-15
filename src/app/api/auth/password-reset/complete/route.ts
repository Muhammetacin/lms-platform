import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { createPasswordResetTokenHandlers } from "@/lib/password-reset-core";
import { passwordResetStore } from "@/lib/password-reset-server";

export async function POST(request: Request) {
  const handlers = createPasswordResetTokenHandlers({ store: await passwordResetStore(), isTrustedRequest: isTrustedAuthRequest, readBody: readJsonBody });
  return handlers.COMPLETE(request);
}
