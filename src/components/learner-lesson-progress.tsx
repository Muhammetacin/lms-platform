"use client";

import { StatusBadge } from "@/components/status-badge";
import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceText } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";

export function LearnerLessonProgress({ courseId, lessonId, completed }: {
  courseId: string;
  lessonId: string;
  completed: boolean;
}) {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "pending" | "saved" | "error">("idle");
  const restoreFocus = useRef(false);
  const statusText = useRef<HTMLParagraphElement>(null);
  const completionButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!restoreFocus.current || (status !== "saved" && status !== "error")) return;
    restoreFocus.current = false;
    if (document.activeElement === document.body) {
      (status === "saved" ? statusText.current : completionButton.current)?.focus({ preventScroll: true });
    }
  }, [status]);

  async function completeLesson(event: MouseEvent<HTMLButtonElement>) {
    restoreFocus.current = document.activeElement === event.currentTarget;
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
      setStatus("saved");
      router.refresh();
    } catch {
      setStatus("error");
    }
  }

  if (completed || status === "saved") return <p ref={statusText} className="learner-lesson-completed" role="status" tabIndex={-1}><StatusBadge tone="positive">{t("Les afgerond", "Ders tamamlandı")}</StatusBadge></p>;
  return (
    <div className="learner-lesson-action">
      <button ref={completionButton} className="secondary-action" type="button" disabled={status === "pending"} onClick={completeLesson}>
        {status === "pending" ? t("Afronding opslaan…", "İlerleme kaydediliyor…") : t("Markeer als afgerond", "Tamamlandı olarak işaretle")}
      </button>
      {status === "error" ? <p role="alert">{t("Afronding kon niet worden opgeslagen. Probeer opnieuw.", "İlerleme kaydedilemedi. Tekrar deneyin.")}</p> : null}
    </div>
  );
}
