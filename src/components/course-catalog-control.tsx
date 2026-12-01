"use client";

import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceText } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import { StatusBadge } from "@/components/status-badge";
import { useState } from "react";

export function CourseCatalogControl({ courseId, initialListing }: { courseId: string; initialListing: boolean }) {
  const t = interfaceText(useInterfaceLanguage());
  const [listed, setListed] = useState(initialListing);
  const [status, setStatus] = useState<"idle" | "pending" | "error">("idle");

  async function changeListing() {
    setStatus("pending");
    try {
      const result = await tenantFetch(`/api/organizations/courses/${courseId}/catalog`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ catalogListed: !listed }),
      });
      if (!result.ok) {
        setStatus("error");
        return;
      }
      setListed(!listed);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  return (
    <section className="course-description-panel" aria-labelledby="course-catalog-heading">
      <h2 id="course-catalog-heading">{t("Catalogus", "Katalog")}</h2>
      <p role="status"><StatusBadge tone={listed ? "positive" : "neutral"}>{listed ? t("Zichtbaar in de catalogus", "Katalogda görünür") : t("Verborgen in de catalogus", "Katalogda gizli")}</StatusBadge></p>
      <button className="secondary-action" type="button" disabled={status === "pending"} onClick={changeListing}>
        {status === "pending" ? t("Opslaan…", "Kaydediliyor…") : listed ? t("Verberg in catalogus", "Katalogda gizle") : t("Toon in catalogus", "Katalogda göster")}
      </button>
      {status === "error" ? <p role="alert">{t("De instelling kon niet worden opgeslagen. Probeer opnieuw.", "Ayar kaydedilemedi. Tekrar deneyin.")}</p> : null}
    </section>
  );
}
