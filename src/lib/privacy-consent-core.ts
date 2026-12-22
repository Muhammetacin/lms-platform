/**
 * LMS-179 (#228): every user confirms the current privacy statement before using Kademe.
 * The version is the date of the statement; changing the statement means a new version,
 * and everyone is asked again. The legal basis stays education (through the school): the
 * confirmation records that the user was informed, it is not consent as a legal basis.
 */
export const PRIVACY_VERSION = "2026-12-22";

export const privacyConsentPath = "/privacy/accept";

export function hasAcceptedPrivacy(acceptedVersion: string | null | undefined, currentVersion = PRIVACY_VERSION): boolean {
  return acceptedVersion === currentVersion;
}

export type PrivacyConsentStore = {
  recordAcceptance(userId: string, version: string, acceptedAt: Date): Promise<void>;
};

export type PrivacyConsentResult =
  | { ok: true; version: string; acceptedAt: Date }
  | { ok: false; error: "invalid_request" | "outdated_version" };

/** Body: { version, accepted: true }. Only the current version can be accepted. */
export async function acceptPrivacyStatement(
  userId: string,
  body: unknown,
  store: PrivacyConsentStore,
  now = new Date(),
  currentVersion = PRIVACY_VERSION,
): Promise<PrivacyConsentResult> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { ok: false, error: "invalid_request" };
  const { version, accepted } = body as Record<string, unknown>;
  if (accepted !== true || typeof version !== "string") return { ok: false, error: "invalid_request" };
  if (version !== currentVersion) return { ok: false, error: "outdated_version" };
  await store.recordAcceptance(userId, currentVersion, now);
  return { ok: true, version: currentVersion, acceptedAt: now };
}
