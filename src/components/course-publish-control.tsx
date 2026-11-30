"use client";

import { useState } from "react";
import type { CourseBuilderData } from "@/lib/course-builder-core";
import { knownBuilderError, mapPublishIssues, publishCourseRequest, unpublishCourseRequest } from "@/lib/course-builder-ui-core";
import { CoursePublishControlView } from "@/components/course-publish-control-view";
import { useCourseBuilderMutation } from "@/components/use-course-builder-mutation";

export function CoursePublishControl({ builder }: { builder: CourseBuilderData }) {
  const published = builder.status === "PUBLISHED";
  const mutation = useCourseBuilderMutation(published ? "unpublish" : "publish");
  const [confirming, setConfirming] = useState(false);
  const [issues, setIssues] = useState<string[]>([]);
  const [truncated, setTruncated] = useState(false);

  async function changePublication() {
    setIssues([]);
    setTruncated(false);
    const result = await mutation.run(
      `/api/organizations/courses/${encodeURIComponent(builder.courseId)}/publish`,
      published ? unpublishCourseRequest() : publishCourseRequest(),
    );
    if (result?.ok) {
      setConfirming(false);
      return;
    }
    if (result?.status === 409 && knownBuilderError(result.body) === "course_not_publishable") {
      const mapped = mapPublishIssues(result.body, builder);
      setIssues(mapped.messages);
      setTruncated(mapped.truncated);
    }
  }

  return (
    <CoursePublishControlView
      published={published}
      confirming={confirming}
      pending={mutation.pending}
      errorMessage={mutation.errorMessage}
      issues={issues}
      truncated={truncated}
      onRequestChange={() => {
        mutation.setErrorMessage(null);
        setIssues([]);
        setTruncated(false);
        setConfirming(true);
      }}
      onCancel={() => setConfirming(false)}
      onConfirm={() => void changePublication()}
    />
  );
}
