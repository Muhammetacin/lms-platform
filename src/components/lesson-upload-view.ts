import { createElement as h } from "react";
import { lessonFilePath, type LessonUploadInfo } from "../lib/lesson-upload-core.ts";

export function LessonUploadView({ courseId, lessonId, upload }: { courseId: string; lessonId: string; upload: LessonUploadInfo }) {
  const source = lessonFilePath(courseId, lessonId);
  const downloadable = upload.mediaType.startsWith("application/");
  return h("figure", { className: "lesson-upload-view" },
    upload.mediaType.startsWith("image/")
      ? h("img", { src: source, alt: upload.altText ?? "", loading: "lazy" })
      : upload.mediaType.startsWith("video/")
        ? h("video", { src: source, controls: true, preload: "metadata", "aria-label": upload.name })
        : upload.mediaType === "application/pdf"
          ? h("object", { data: source, type: upload.mediaType, "aria-label": upload.name },
              h("p", null, "Open het document via de downloadknop."))
          : null,
    h("figcaption", null, h("span", null, upload.name),
      downloadable
        ? h("a", { className: "secondary-action", href: `${source}?download=1`, download: upload.name }, "Document downloaden")
        : null),
  );
}
