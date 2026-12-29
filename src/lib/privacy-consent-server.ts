import "server-only";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { twoFactorSetupRequired } from "@/lib/two-factor-server";
import { hasAcceptedPrivacy, privacyConsentPath, type PrivacyConsentStore } from "@/lib/privacy-consent-core";

export const privacyConsentStore: PrivacyConsentStore = {
  async recordAcceptance(userId, version, acceptedAt) {
    const { db } = await import("@/lib/db");
    await db.user.update({ where: { id: userId }, data: { privacyAcceptedVersion: version, privacyAcceptedAt: acceptedAt } });
  },
};

/**
 * LMS-179 (#228): sends a signed-in user who has not confirmed the current privacy statement
 * to the confirmation screen. Signed-out visitors and unavailable sessions are left to the
 * page's own handling. v2.0.35: a directeur or schoolbeheerder without the second step goes to its setup.
 */
export async function requirePrivacyConsent(): Promise<void> {
  const user = await getAuthenticatedUser().catch(() => null);
  if (user && !hasAcceptedPrivacy(user.privacyAcceptedVersion)) redirect(privacyConsentPath);
  if (user && await twoFactorSetupRequired(user.id).catch(() => false)) redirect("/security");
}
