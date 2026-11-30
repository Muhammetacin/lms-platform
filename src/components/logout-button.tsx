"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogoutButtonView } from "@/components/admin-portal-view";
import { useInterfaceLanguage } from "@/components/interface-language";
import { interfaceText } from "@/lib/interface-language";
import { createLogoutRequest } from "@/lib/login-form-core";

export function LogoutButton({ language = "nl" }: { language?: "en" | "nl" }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const locale = useInterfaceLanguage();
  const t = interfaceText(locale);
  const english = locale === "nl" && language === "en";
  const signOutFailure = english ? t("Uitloggen is mislukt. Probeer opnieuw.", "Çıkış yapılamadı. Tekrar deneyin.") : t("Uitloggen is mislukt. Probeer het opnieuw.", "Çıkış yapılamadı. Lütfen tekrar deneyin.");

  async function signOut() {
    if (pending) return;
    setPending(true);
    setErrorMessage(null);
    try {
      const response = await fetch("/api/auth/logout", createLogoutRequest());
      if (!response.ok) {
        setErrorMessage(signOutFailure);
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setErrorMessage(signOutFailure);
    } finally {
      setPending(false);
    }
  }

  return (
    <LogoutButtonView
      pending={pending}
      errorMessage={errorMessage}
      label={english ? undefined : t("Uitloggen", "Çıkış yap")}
      pendingLabel={english ? undefined : t("Bezig met uitloggen…", "Çıkış yapılıyor…")}
      onClick={signOut}
    />
  );
}
