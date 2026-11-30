"use client";

import { interfaceText } from "../lib/interface-language.ts";
import { useInterfaceLanguage } from "./interface-language-context.ts";

import { createElement as h, type ReactNode } from "react";

export function CourseBuilderActionsMenu({
  label,
  children,
}: {
  label: string;
  children?: ReactNode;
}) {
  const t = interfaceText(useInterfaceLanguage());
  return h("details", {
    className: "course-builder-actions-menu",
    onClick: (event: { target: EventTarget | null; currentTarget: EventTarget & { open: boolean } }) => {
      if (event.target instanceof HTMLElement && event.target.closest("button")) {
        event.currentTarget.open = false;
      }
    },
  },
    h("summary", { role: "button", "aria-label": t(`Meer acties voor ${label}`, `${label} için daha fazla işlem`) },
      h("span", { "aria-hidden": "true" }, "•••"),
    ),
    h("div", { className: "course-builder-actions-menu__items", role: "group", "aria-label": t(`Acties voor ${label}`, `${label} için işlemler`) }, children),
  );
}
