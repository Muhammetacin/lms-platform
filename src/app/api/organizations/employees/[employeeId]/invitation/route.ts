import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { requireOrganizationPermission } from "@/lib/authorization";
import { createEmployeeInvitationHandler } from "@/lib/employee-invitation-core";
import { employeeInvitationDelivery } from "@/lib/employee-invitation-delivery";
import { employeeInvitationStore } from "@/lib/employee-invitation-store";
import { bothLanguages, type InterfaceLanguage } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { requireTenantContext } from "@/lib/tenant-context";

const invitationHandler = (language: InterfaceLanguage) => createEmployeeInvitationHandler({
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  store: employeeInvitationStore,
  delivery: employeeInvitationDelivery(bothLanguages(language)),
  appUrl: process.env.NEXT_PUBLIC_APP_URL,
  isTrustedRequest: isTrustedAuthRequest,
  readBody: readJsonBody,
  logDeliveryResult: (result, reason) => {
    if (result === "accepted") {
      console.info("Employee invitation email accepted by provider.", { operation: "invite" });
    } else {
      console.error("Employee invitation email was not accepted by provider.", {
        operation: "invite",
        reason,
      });
    }
  },
});

type Context = { params: Promise<{ employeeId: string }> };

export async function POST(request: Request, { params }: Context) {
  const { employeeId } = await params;
  return invitationHandler(await readInterfaceLanguage())(request, employeeId);
}
