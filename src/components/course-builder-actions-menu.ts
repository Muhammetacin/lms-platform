"use client";

import { interfaceText } from "../lib/interface-language.ts";
import { useInterfaceLanguage } from "./interface-language-context.ts";
import { useCloseOutside } from "./use-close-outside.ts";
import { useMenuOnTop } from "./use-menu-on-top.ts";

import { createElement as h, useRef, type ReactNode } from "react";

export function CourseBuilderActionsMenu({
  label,
  children,
}: {
  label: string;
  children?: ReactNode;
}) {
  const t = interfaceText(useInterfaceLanguage());
  const menu = useRef<HTMLDetailsElement>(null);
  useCloseOutside(menu);
  useMenuOnTop(menu, "end");
  // eslint-disable-next-line react-hooks/refs -- valse melding: createElement geeft de ref alleen door, net als JSX.
  return h("details", {
    ref: menu,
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
    h("div", { className: "course-builder-actions-menu__items", popover: "manual", role: "group", "aria-label": t(`Acties voor ${label}`, `${label} için işlemler`) }, children),
  );
}
