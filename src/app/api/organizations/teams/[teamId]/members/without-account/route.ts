import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { requireOrganizationPermission } from "@/lib/authorization";
import { requireTenantContext } from "@/lib/tenant-context";
import { createTeamMembershipHandlers } from "@/lib/team-membership-core";
import { teamMembershipStore } from "@/lib/team-membership-store";

const handlers = createTeamMembershipHandlers({
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  isTrustedRequest: isTrustedAuthRequest,
  readBody: readJsonBody,
  store: teamMembershipStore,
});

export async function GET(_request: Request, { params }: { params: Promise<{ teamId: string }> }) {
  return handlers.GET_WITHOUT_ACCOUNT((await params).teamId);
}
