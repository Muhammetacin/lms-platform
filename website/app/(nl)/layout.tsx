import type { ReactNode } from "react";
import { SiteDocument, siteMetadata } from "../../site-document";

export const metadata = siteMetadata("nl");

export default function Layout({ children }: { children: ReactNode }) {
  return <SiteDocument language="nl">{children}</SiteDocument>;
}
