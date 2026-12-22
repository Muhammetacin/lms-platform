"use client";

import { ErrorState } from "@/components/error-state";
import { useInterfaceLanguage } from "@/components/interface-language";

/** LMS-188 (#267): in het beheer blijft de zijbalk staan als één pagina stukgaat. */
export default function AdminErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  return <div className="admin-page"><ErrorState language={useInterfaceLanguage()} error={error} retry={retry} /></div>;
}
