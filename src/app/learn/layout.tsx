import type { ReactNode } from "react";
import { requirePrivacyConsent } from "@/lib/privacy-consent-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** LMS-179 (#228): no part of the learning environment opens before the privacy statement is confirmed. */
export default async function LearnLayout({ children }: { children: ReactNode }) {
  await requirePrivacyConsent();
  return children;
}
