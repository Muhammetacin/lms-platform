import "server-only";
import type { EmployeeInvitationDelivery } from "./employee-invitation-core.ts";
import { createBrevoEmailProvider, isBrevoEmailConfigured } from "./brevo-email-provider.ts";
import { createEmployeeInvitationEmail } from "./employee-invitation-email.ts";

function brevoConfiguration() {
  return {
    apiKey: process.env.BREVO_API_KEY,
    senderEmail: process.env.EMAIL_FROM_ADDRESS,
    senderName: process.env.EMAIL_FROM_NAME || "Kademe",
  };
}

export const employeeInvitationDelivery: EmployeeInvitationDelivery = {
  get available() {
    return isBrevoEmailConfigured(brevoConfiguration());
  },
  async send(email, activationUrl, details) {
    const message = createEmployeeInvitationEmail(email, activationUrl, details);
    await createBrevoEmailProvider(brevoConfiguration()).send(message);
  },
};
