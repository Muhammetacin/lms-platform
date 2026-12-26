import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { createElement as h, type ReactNode } from "react";
import { displayDate } from "./course-management-view.ts";
import type { CourseBuilderData } from "../lib/course-builder-core.ts";

export function CourseBuilderView({
  language = "nl",
  builder,
  children,
}: {
  language?: InterfaceLanguage;
  builder: CourseBuilderData;
  children: ReactNode;
}) {
  const t = interfaceText(language);
  const publishedDate = builder.publishedAt
    ? displayDate(new Date(builder.publishedAt), language)
    : null;
  return h("section", { className: "course-builder", "aria-labelledby": "course-content-heading" },
    h("div", { className: "course-builder-header" },
      h("h2", { id: "course-content-heading", tabIndex: -1 }, t("Cursusinhoud", "Kurs içeriği")),
    ),
    builder.status === "PUBLISHED"
      ? h("div", { className: "builder-published-banner", role: "status" },
          h("strong", null, t("Cursus gepubliceerd", "Kurs yayımlandı")),
          h("p", null, t("Titels en lestekst kun je nog verbeteren; leerlingen zien dat meteen. De rest staat vast.", "Başlıkları ve ders metnini hâlâ düzeltebilirsiniz; öğrenciler bunu hemen görür. Diğer içerik kilitlidir.")),
          publishedDate ? h("p", null, t("Gepubliceerd op ", "Yayınlanma tarihi"), h("time", { dateTime: builder.publishedAt! }, publishedDate)) : null,
        )
      : null,
    h("div", { className: "course-builder-content" }, children),
  );
}
