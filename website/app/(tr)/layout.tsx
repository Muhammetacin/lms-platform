import type { ReactNode } from "react";
import { SiteDocument, siteMetadata } from "../../site-document";

export const metadata = siteMetadata("tr");

export default function Layout({ children }: { children: ReactNode }) {
  return <SiteDocument language="tr">{children}</SiteDocument>;
}
