"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";

export function LearnerLessonProgress({ courseId, lessonId, completed }: {
  courseId: string;
  lessonId: string;
  completed: boolean;
}) {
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
      const result = await fetch(`/api/learn/courses/${courseId}/lessons/${lessonId}/completion`, {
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

  if (completed || status === "saved") return <p ref={statusText} className="learner-lesson-completed" role="status" tabIndex={-1}>Les afgerond</p>;
  return (
    <div className="learner-lesson-action">
      <button ref={completionButton} className="secondary-action" type="button" disabled={status === "pending"} onClick={completeLesson}>
        {status === "pending" ? "Afronding opslaan…" : "Markeer als afgerond"}
      </button>
      {status === "error" ? <p role="alert">Afronding kon niet worden opgeslagen. Probeer opnieuw.</p> : null}
    </div>
  );
}
