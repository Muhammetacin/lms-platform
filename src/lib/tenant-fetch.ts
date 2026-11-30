import { organizationContextHeader } from "./organization-selection";

export function tenantFetch(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  const organizationId = document.body.dataset.organizationId;
  if (organizationId) headers.set(organizationContextHeader, organizationId);
  return fetch(path, { ...init, headers });
}
