import "server-only";
import { createBrevoEmailProvider, isBrevoEmailConfigured } from "./brevo-email-provider.ts";
import type { InterfaceLanguage } from "./interface-language.ts";
import type { PasswordResetDelivery, PasswordResetStore } from "./password-reset-core.ts";
import { createPasswordResetEmail } from "./password-reset-email.ts";
import { createPrismaPasswordResetStore } from "./password-reset-prisma-store.ts";

function brevoConfiguration() {
  return {
    apiKey: process.env.BREVO_API_KEY,
    senderEmail: process.env.EMAIL_FROM_ADDRESS,
    senderName: process.env.EMAIL_FROM_NAME || "Kademe",
  };
}

export const passwordResetDelivery = (languages: InterfaceLanguage[]): PasswordResetDelivery => ({
  get available() {
    return isBrevoEmailConfigured(brevoConfiguration());
  },
  async send(email, resetUrl) {
    await createBrevoEmailProvider(brevoConfiguration()).send(createPasswordResetEmail(email, resetUrl, languages));
  },
});

export async function passwordResetStore(): Promise<PasswordResetStore> {
  const { db } = await import("@/lib/db");
  return createPrismaPasswordResetStore(db);
}
