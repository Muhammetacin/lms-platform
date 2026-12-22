"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useInterfaceLanguage } from "@/components/interface-language";
import { UiIcon } from "@/components/ui-icon";
import { interfaceText } from "@/lib/interface-language";
import { tenantFetch } from "@/lib/tenant-fetch";

/**
 * v1.6.1: shown above a builder that opened an AI proposal from the AI-werkplek or "Eerder gemaakt".
 * The proposal is reviewed with the normal builder; saving adds it as a concept. Weggooien throws it away.
 */
export function AiProposalBanner({ generationId, returnHref, subject }: { generationId: string; returnHref: string; subject: string }) {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function discard() {
    setPending(true);
    setError("");
    try {
      const response = await tenantFetch(`/api/organizations/ai-generations/${generationId}/discard`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
      });
      if (response.status === 401) router.replace("/login");
      else if (!response.ok) setError(t("Weggooien is niet gelukt. Vernieuw de pagina.", "Silinemedi. Sayfayı yenileyin."));
      else router.replace(returnHref);
    } catch {
      setError(t("De server is niet bereikbaar. Probeer opnieuw.", "Sunucuya ulaşılamıyor. Tekrar deneyin."));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="k-card ai-proposal-banner" aria-labelledby="ai-proposal-banner-title">
      <div>
        <h2 id="ai-proposal-banner-title"><UiIcon name="sparkle" />{t("Voorstel van de AI nakijken", "Yapay zekâ önerisini kontrol et")}</h2>
        <p className="k-muted">{t(
          `Controleer ${subject} hieronder, pas aan wat je wilt en sla op. Dan komt het als concept in deze les. Een cursus met AI-inhoud keurt de directeur of schoolbeheerder goed voor ze live gaat.`,
          `Aşağıdaki ${subject} kontrol edin, istediğinizi değiştirin ve kaydedin. Böylece bu derse taslak olarak eklenir. Yapay zekâ içerikli bir kursu yayına girmeden önce müdür veya okul yöneticisi onaylar.`,
        )}</p>
        {error ? <p className="error-message" role="alert">{error}</p> : null}
      </div>
      <div className="ai-proposal-banner-actions">
        <button type="button" className="secondary-action ui-action-with-icon" disabled={pending} onClick={discard}>
          <UiIcon name="trash" />{pending ? t("Bezig…", "Siliniyor…") : t("Weggooien", "Sil")}
        </button>
        <Link className="secondary-action ui-action-with-icon" href="/admin/ai?tab=eerder"><UiIcon name="clock" />{t("Eerder gemaakt", "Daha önce oluşturulanlar")}</Link>
      </div>
    </section>
  );
}
