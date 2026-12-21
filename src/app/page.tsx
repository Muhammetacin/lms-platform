import { redirect } from "next/navigation";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { resolvePortalDestination } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import { requirePrivacyConsent } from "@/lib/privacy-consent-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Home() {
  await requirePrivacyConsent();
  const destination = await resolvePortalDestination(getTenantContext);
  if (destination === "forbidden" || destination === "unavailable") {
    return <PortalAccessNotice reason={destination} />;
  }
  redirect(destination);
}
