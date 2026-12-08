"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useInterfaceLanguage } from "@/components/interface-language";
import { StatusBadge } from "@/components/status-badge";
import { interfaceLocale, interfaceText } from "@/lib/interface-language";
import { tenantFetch } from "@/lib/tenant-fetch";

export type CourseAiApprovalProps = {
  courseId: string;
  published: boolean;
  approvedAt: string | null;
  approvedByName: string | null;
  canApprove: boolean;
};

/** Shown only for courses with AI-generated content. */
export function CourseAiApprovalControl({ courseId, published, approvedAt, approvedByName, canApprove }: CourseAiApprovalProps) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const approved = approvedAt !== null;
  const date = approvedAt
    ? new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Brussels" }).format(new Date(approvedAt))
    : "";

  async function change(approve: boolean) {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const response = await tenantFetch(`/api/organizations/courses/${encodeURIComponent(courseId)}/ai-approval`, {
        method: approve ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        setError(t("De goedkeuring kon niet worden aangepast. Vernieuw de pagina.", "Onay güncellenemedi. Sayfayı yenileyin."));
        return;
      }
      router.refresh();
    } catch {
      setError(t("De goedkeuring kon niet worden aangepast. Probeer het opnieuw.", "Onay güncellenemedi. Tekrar deneyin."));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="course-ai-approval" aria-labelledby="course-ai-approval-heading">
      <h3 id="course-ai-approval-heading">{t("AI-inhoud", "Yapay zekâ içeriği")}</h3>
      <p>
        <StatusBadge tone={approved ? "positive" : "warning"}>
          {approved ? t("Goedgekeurd", "Onaylandı") : t("Wacht op goedkeuring", "Onay bekliyor")}
        </StatusBadge>
      </p>
      <p>
        {approved
          ? t(`Goedgekeurd door ${approvedByName ?? "een schoolbeheerder"} op ${date}.`, `${approvedByName ?? "Bir okul yöneticisi"} tarafından ${date} tarihinde onaylandı.`)
          : t(
            "Deze cursus bevat inhoud die met de AI-assistent is gemaakt. Een schoolbeheerder moet de cursus nakijken en goedkeuren voordat ze gepubliceerd kan worden. Nieuwe AI-inhoud trekt een goedkeuring weer in.",
            "Bu kurs yapay zekâ asistanıyla oluşturulmuş içerik barındırıyor. Yayımlanabilmesi için bir okul yöneticisinin kursu incelemesi ve onaylaması gerekir. Yeni yapay zekâ içeriği onayı geri alır.",
          )}
      </p>
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      {canApprove && !published ? (
        <div>
          <button type="button" className={approved ? "secondary-action" : "primary-action"} disabled={pending} onClick={() => void change(!approved)}>
            {pending ? t("Bezig…", "İşleniyor…") : approved ? t("Goedkeuring intrekken", "Onayı geri al") : t("AI-inhoud goedkeuren", "Yapay zekâ içeriğini onayla")}
          </button>
        </div>
      ) : null}
      {!canApprove && !approved ? (
        <p className="form-hint">{t("Vraag een schoolbeheerder of de directeur om de cursus goed te keuren.", "Kursu onaylaması için bir okul yöneticisine veya müdüre başvurun.")}</p>
      ) : null}
    </section>
  );
}
