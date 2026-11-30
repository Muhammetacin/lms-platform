"use client";

import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceText } from "@/lib/interface-language";

import { useInterfaceLanguage } from "@/components/interface-language";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { courseApiErrorMessage, deleteCourseRequest } from "@/lib/course-management-core";
import { CourseDeleteControlView } from "@/components/course-delete-control-view";

async function responseBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function CourseDeleteControl({ courseId, allowDelete }: { courseId: string; allowDelete: boolean }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const pendingRef = useRef(false);

  async function deleteCourse() {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setErrorMessage(null);
    try {
      const response = await tenantFetch(
        `/api/organizations/courses/${encodeURIComponent(courseId)}`,
        deleteCourseRequest(),
      );
      const body = await responseBody(response);
      if (response.status === 401) {
        router.replace("/login");
        router.refresh();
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
      confirming={confirming}
      pending={pending}
      errorMessage={errorMessage}
      onRequestDelete={() => {
        setErrorMessage(null);
        setConfirming(true);
      }}
      onCancel={() => setConfirming(false)}
      onConfirm={deleteCourse}
    />
  );
}
