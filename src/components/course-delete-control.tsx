"use client";

import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceText } from "@/lib/interface-language";

import { useInterfaceLanguage } from "@/components/interface-language";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { courseApiErrorMessage, deleteCourseRequest } from "@/lib/course-management-core";
import { learnerHistoryFromBody, type LearnerHistoryBlock } from "@/lib/learner-history-core";
import { CourseDeleteControlView } from "@/components/course-delete-control-view";

async function responseBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function CourseDeleteControl({ courseId, courseTitle, allowDelete }: { courseId: string; courseTitle: string; allowDelete: boolean }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const pendingRef = useRef(false);
  const [learnerHistory, setLearnerHistory] = useState<LearnerHistoryBlock | null>(null);
  const [typedTitle, setTypedTitle] = useState("");

  async function deleteCourse() {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setErrorMessage(null);
    try {
      const response = await tenantFetch(
        `/api/organizations/courses/${encodeURIComponent(courseId)}`,
        deleteCourseRequest(learnerHistory ? typedTitle : undefined),
      );
      const body = await responseBody(response);
      if (response.status === 401) {
        router.replace("/login");
        router.refresh();
        return;
      }
      const history = learnerHistoryFromBody(body);
      if (history) {
        setLearnerHistory(history);
        if (history.code === "course_title_mismatch") {
          setErrorMessage(t("De naam klopt niet. Typ de naam van de cursus precies over.", "Ad eşleşmiyor. Kursun adını aynen yazın."));
        }
        return;
      }
      if (!response.ok) {
        setErrorMessage(courseApiErrorMessage(response.status, body, "delete", language));
        if (response.status === 404) setConfirming(false);
        if (response.status === 409) router.refresh();
        return;
      }
      router.replace("/admin/courses");
      router.refresh();
    } catch {
      setErrorMessage(t("De cursus kon niet worden verwijderd. Probeer opnieuw.", "Kurs silinemedi. Tekrar deneyin."));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <CourseDeleteControlView language={language}
      allowDelete={allowDelete}
      learnerHistory={learnerHistory}
      courseTitle={courseTitle}
      typedTitle={typedTitle}
      onTypedTitleChange={setTypedTitle}
      confirming={confirming}
      pending={pending}
      errorMessage={errorMessage}
      onRequestDelete={() => {
        setErrorMessage(null);
        setLearnerHistory(null);
        setTypedTitle("");
        setConfirming(true);
      }}
      onCancel={() => {
        setConfirming(false);
        setLearnerHistory(null);
        setTypedTitle("");
        setErrorMessage(null);
      }}
      onConfirm={deleteCourse}
    />
  );
}
