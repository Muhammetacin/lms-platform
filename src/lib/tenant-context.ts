import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import {
  isOrganizationId,
  organizationContextHeader,
  organizationSelectionCookie,
} from "@/lib/organization-selection";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { organizationMembershipStore } from "@/lib/organization-membership-store";
import {
  resolveTenantContext,
  TenantContextError,
  type TenantContext,
} from "@/lib/tenant-context-core";
import { logFailure } from "@/lib/log-failure";

/**
 * Returns null for an unauthenticated request. Any supplied organization ID is
 * untrusted until resolveTenantContext verifies the user's membership.
 * Remembered for one page only (React `cache`).
 */
export const getTenantContext = cache(async (
  organizationCandidate?: string | null,
): Promise<TenantContext | null> => {
  let user;
  try {
    user = await getAuthenticatedUser();
  } catch (error) {
    logFailure("Tenant context is unavailable.", error);
    throw new TenantContextError("tenant_context_unavailable");
  }

  if (!user) return null;

  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const selected = cookieStore.get(organizationSelectionCookie)?.value;
  const candidate = organizationCandidate === undefined && isOrganizationId(selected) ? selected : organizationCandidate;
  const context = await resolveTenantContext(user, candidate, organizationMembershipStore).catch((error: unknown) => {
    if (organizationCandidate === undefined && error instanceof TenantContextError
      && error.code === "invalid_organization_context") {
      return resolveTenantContext(user, undefined, organizationMembershipStore);
    }
    throw error;
  });
  const expectedOrganization = requestHeaders.get(organizationContextHeader);
  if (expectedOrganization !== null && expectedOrganization !== context.organizationId) {
    throw new TenantContextError("invalid_organization_context");
  }
  return context;
});

/** Require a trusted tenant context; use this at protected server operations. */
export async function requireTenantContext(
  organizationCandidate?: string | null,
): Promise<TenantContext> {
  const context = await getTenantContext(organizationCandidate);
  if (!context) throw new TenantContextError("unauthenticated");
  return context;
}

export { TenantContextError, type TenantContext } from "@/lib/tenant-context-core";
