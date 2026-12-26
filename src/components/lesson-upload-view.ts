"use client";

import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { createElement as h, lazy, Suspense, useState } from "react";
import { CourseBuilderDialog } from "./course-builder-dialog.ts";
import { UiIcon } from "./ui-icon.ts";
import { lessonFilePath, type LessonUploadInfo } from "../lib/lesson-upload-core.ts";

const PdfViewer = lazy(() => import("./pdf-viewer.tsx").then((module) => ({ default: module.PdfViewer })));

export function LessonUploadView({ courseId, lessonId, upload, language = "nl" }: { courseId: string; lessonId: string; upload: LessonUploadInfo; language?: InterfaceLanguage }) {
  const t = interfaceText(language);
  const [open, setOpen] = useState(false);
  const source = lessonFilePath(courseId, lessonId);
  const downloadable = upload.mediaType.startsWith("application/") && (upload.downloadable || upload.mediaType !== "application/pdf");
  return h("figure", { className: "lesson-upload-view" },
    upload.mediaType.startsWith("image/")
      ? h("img", { src: source, alt: upload.altText ?? "", loading: "lazy" })
      : upload.mediaType.startsWith("video/")
        ? h("video", { src: source, controls: true, preload: "metadata", "aria-label": upload.name })
        : null,
    h("figcaption", null, h("span", null, upload.name),
      upload.mediaType === "application/pdf"
        ? h("button", { type: "button", className: "secondary-action ui-action-with-icon", onClick: () => setOpen(true) },
            h(UiIcon, { name: "view" }), t("Document bekijken", "Belgeyi görüntüle"))
        : null,
      downloadable
        ? h("a", { className: "secondary-action", href: `${source}?download=1`, download: upload.name }, t("Document downloaden", "Belgeyi indir"))
        : null),
    h(CourseBuilderDialog, { open, title: upload.name, size: "document", onClose: () => setOpen(false), children: h(Suspense, null, h(PdfViewer, { source, language })) }),
  );
}
