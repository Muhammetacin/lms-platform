import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { createElement as h } from "react";
import { lessonFilePath, type LessonUploadInfo } from "../lib/lesson-upload-core.ts";

export function LessonUploadView({ courseId, lessonId, upload, language = "nl" }: { courseId: string; lessonId: string; upload: LessonUploadInfo; language?: InterfaceLanguage }) {
  const t = interfaceText(language);
  const source = lessonFilePath(courseId, lessonId);
  const downloadable = upload.mediaType.startsWith("application/");
  return h("figure", { className: "lesson-upload-view" },
    upload.mediaType.startsWith("image/")
      ? h("img", { src: source, alt: upload.altText ?? "", loading: "lazy" })
      : upload.mediaType.startsWith("video/")
        ? h("video", { src: source, controls: true, preload: "metadata", "aria-label": upload.name })
        : upload.mediaType === "application/pdf"
          ? h("object", { data: source, type: upload.mediaType, "aria-label": upload.name },
              h("p", null, t("Open het document via de downloadknop.", "Belgeyi indirme düğmesiyle açın.")))
          : null,
    h("figcaption", null, h("span", null, upload.name),
      downloadable
        ? h("a", { className: "secondary-action", href: `${source}?download=1`, download: upload.name }, t("Document downloaden", "Belgeyi indir"))
        : null),
  );
}
