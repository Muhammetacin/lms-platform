import { createElement as h, type ReactNode } from "react";

export function PageHeader({
  title,
  eyebrow,
  description,
}: {
  title: string;
  eyebrow?: string;
  description?: ReactNode;
}) {
  return h("header", { className: "admin-page-header" },
    h("div", null,
      eyebrow ? h("p", { className: "admin-eyebrow" }, eyebrow) : null,
      h("h1", null, title),
      description ? h("p", { className: "page-header-description" }, description) : null,
    ),
  );
}

