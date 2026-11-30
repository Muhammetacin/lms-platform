"use client";

import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceText } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useState } from "react";

export function LearnerAwardSharing({ awardId, initiallyShared }: { awardId: string; initiallyShared: boolean }) {
  const t = interfaceText(useInterfaceLanguage());
  const [shared, setShared] = useState(initiallyShared);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function changeVisibility() {
    setPending(true);
    setError("");
    try {
      const response = await tenantFetch(`/api/learn/profile/awards/${awardId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sharedWithColleagues: !shared }),
      });
      if (!response.ok) {
        setError(t("Zichtbaarheid kon niet worden aangepast.", "Görünürlük değiştirilemedi."));
        return;
      }
      setShared(!shared);
    } catch {
      setError(t("De server is niet bereikbaar. Probeer opnieuw.", "Sunucuya ulaşılamıyor. Tekrar deneyin."));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <p role="status">{shared ? t("Zichtbaar voor collega’s", "Çalışma arkadaşlarına görünür") : t("Privé", "Özel")}</p>
      <button className="secondary-action" type="button" onClick={changeVisibility} disabled={pending}>
        {shared ? t("Delen uitschakelen", "Paylaşımı kapat") : t("Delen met collega’s", "Çalışma arkadaşlarıyla paylaş")}
      </button>
      {error ? <p className="error-message" role="alert">{error}</p> : null}
    </>
  );
}
