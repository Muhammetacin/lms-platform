"use client";

import { PublicStatePage } from "@/components/auth-layout";
import { ErrorState } from "@/components/error-state";
import { LanguagePicker, useInterfaceLanguage } from "@/components/interface-language";

/** LMS-188 (#267): foutscherm voor elke pagina buiten het beheer. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const language = useInterfaceLanguage();
  return (
    <PublicStatePage language={language} languageControl={<LanguagePicker />} showLogin={false}>
      <ErrorState language={language} error={error} retry={retry} />
    </PublicStatePage>
  );
}
