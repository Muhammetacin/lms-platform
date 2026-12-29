import { cookies } from "next/headers";
import { isTrustedAuthRequest, renewSessionToken } from "@/lib/auth-core";
import { getSessionCookieName, getSessionCookieOptions, sessionRenewalStore } from "@/lib/auth-server";
import { logFailure } from "@/lib/log-failure";

const privateJsonHeaders = { "Cache-Control": "no-store" };

/** LMS-188 (#267): an active user stays signed in; the page asks for this now and then (session-keeper.tsx). */
export async function POST(request: Request) {
  if (!isTrustedAuthRequest(request)) {
    return Response.json({ error: "invalid_request" }, { status: 403, headers: privateJsonHeaders });
  }
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(getSessionCookieName())?.value;
    const result = await renewSessionToken(token, sessionRenewalStore);
    if (!result) return Response.json({ error: "unauthenticated" }, { status: 401, headers: privateJsonHeaders });
    if (result.renewed) cookieStore.set(getSessionCookieName(), token!, getSessionCookieOptions(result.expiresAt));
    return Response.json({ expiresAt: result.expiresAt.toISOString() }, { headers: privateJsonHeaders });
  } catch (error) {
    logFailure("Authentication request could not be completed.", error, { operation: "renew" });
    return Response.json({ error: "authentication_unavailable" }, { status: 503, headers: privateJsonHeaders });
  }
}
