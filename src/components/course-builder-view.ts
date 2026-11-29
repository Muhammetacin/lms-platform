import { createElement as h, type ReactNode } from "react";
import { displayDate } from "./course-management-view.ts";
import type { CourseBuilderData } from "../lib/course-builder-core.ts";

export function CourseBuilderView({
  builder,
  children,
}: {
  builder: CourseBuilderData;
  children: ReactNode;
}) {
  const publishedDate = builder.publishedAt
    ? displayDate(new Date(builder.publishedAt))
    : null;
  return h("section", { className: "course-builder", "aria-labelledby": "course-content-heading" },
    h("div", { className: "course-builder-header" },
      h("h2", { id: "course-content-heading", tabIndex: -1 }, "Cursusinhoud"),
    ),
    builder.status === "PUBLISHED"
      ? h("div", { className: "builder-published-banner", role: "status" },
          h("strong", null, "Cursus gepubliceerd"),
          h("p", null, "De cursusinhoud is vergrendeld na publicatie."),
          publishedDate ? h("p", null, "Gepubliceerd op ", h("time", { dateTime: builder.publishedAt! }, publishedDate)) : null,
        )
      : null,
    h("div", { className: "course-builder-content" }, children),
  );
}
