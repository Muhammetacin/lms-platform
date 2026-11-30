"use client";

import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceText } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function StartCatalogCourse({ courseId }: { courseId: string }) {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "pending" | "closed" | "error">("idle");

  async function start() {
    setStatus("pending");
    try {
      const result = await tenantFetch(`/api/learn/courses/${courseId}/enrollment`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!result.ok) {
        setStatus(result.status === 404 ? "closed" : "error");
        return;
      }
      router.push(`/learn/courses/${courseId}`);
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="learner-lesson-action">
      <button className="primary-action" type="button" onClick={start} disabled={status === "pending" || status === "closed"}>
        {status === "pending" ? t("Cursus starten…", "Kurs başlatılıyor…") : t("Start cursus", "Kursa başla")}
      </button>
      {status === "closed" ? <p role="alert">{t("Deze cursus staat niet meer open voor inschrijving.", "Bu kurs artık kayda açık değil.")}</p> : null}
      {status === "error" ? <p role="alert">{t("De cursus kon niet worden gestart. Probeer opnieuw.", "Kurs başlatılamadı. Tekrar deneyin.")}</p> : null}
    </div>
  );
}
