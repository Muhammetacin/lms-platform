"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useInterfaceLanguage } from "@/components/interface-language";
import { UiIcon } from "@/components/ui-icon";
import { interfaceText } from "@/lib/interface-language";
import { tenantFetch } from "@/lib/tenant-fetch";

/**
 * v1.4.11 (#210): hoofdknop van het lesscherm. Slaat de les op als afgerond (zelfde API als voorheen) en gaat
 * door naar de volgende les, of terug naar de cursus na de laatste les.
 */
export function LessonCompleteButton({ courseId, lessonId, completed, nextHref, label }: {
  courseId: string;
  lessonId: string;
  completed: boolean;
  nextHref: string;
  label: string;
}) {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "pending" | "error">("idle");

  async function complete() {
    if (completed) {
      router.push(nextHref);
      return;
    }
    setStatus("pending");
    try {
      const result = await tenantFetch(`/api/learn/courses/${courseId}/lessons/${lessonId}/completion`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!result.ok) {
        setStatus("error");
        return;
      }
      router.push(nextHref);
      router.refresh();
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="lesson-complete">
      <button className="primary-action ui-action-with-icon" type="button" disabled={status === "pending"} onClick={complete}>
        {status === "pending" ? t("Opslaan…", "Kaydediliyor…") : label}<UiIcon name="arrow" />
      </button>
      {status === "error" ? <p className="lesson-complete-error" role="alert">{t("Dit lukte niet. Probeer het opnieuw.", "Bu olmadı. Tekrar dene.")}</p> : null}
    </div>
  );
}
