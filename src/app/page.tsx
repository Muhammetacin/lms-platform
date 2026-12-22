import { redirect } from "next/navigation";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { resolvePortalDestination } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { requirePrivacyConsent } from "@/lib/privacy-consent-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Home() {
  await requirePrivacyConsent();
  const destination = await resolvePortalDestination(getTenantContext);
  // v1.4.35 (#216): de platformbeheerder begint op de eigen startpagina.
  if (destination !== "/login" && destination !== "unavailable" && await isPlatformAdminUser()) redirect("/platform");
  if (destination === "forbidden" || destination === "unavailable") {
    return <PortalAccessNotice reason={destination} />;
  }
  redirect(destination);
}

async function isPlatformAdminUser() {
  const user = await getAuthenticatedUser();
  if (!user) return false;
  const { db } = await import("@/lib/db");
  const { isPlatformAdmin } = await import("@/lib/platform-admin-access");
  return isPlatformAdmin(db, user.id);
}
