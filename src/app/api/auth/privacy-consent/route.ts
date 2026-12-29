import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { acceptPrivacyStatement } from "@/lib/privacy-consent-core";
import { privacyConsentStore } from "@/lib/privacy-consent-server";
import { logFailure } from "@/lib/log-failure";

const privateJsonHeaders = { "Cache-Control": "no-store" };

/** LMS-179 (#228): the signed-in user confirms the current privacy statement. */
export async function POST(request: Request) {
  if (!isTrustedAuthRequest(request)) {
    return Response.json({ error: "invalid_request" }, { status: 403, headers: privateJsonHeaders });
  }
  try {
    const user = await getAuthenticatedUser();
    if (!user) return Response.json({ error: "unauthenticated" }, { status: 401, headers: privateJsonHeaders });
    const result = await acceptPrivacyStatement(user.id, await readJsonBody(request).catch(() => null), privacyConsentStore);
    if (!result.ok) {
      return Response.json({ error: result.error }, { status: result.error === "outdated_version" ? 409 : 400, headers: privateJsonHeaders });
    }
    return Response.json({ version: result.version, acceptedAt: result.acceptedAt.toISOString() }, { headers: privateJsonHeaders });
  } catch (error) {
    logFailure("Privacy consent could not be recorded.", error);
    return Response.json({ error: "privacy_consent_unavailable" }, { status: 503, headers: privateJsonHeaders });
  }
}
