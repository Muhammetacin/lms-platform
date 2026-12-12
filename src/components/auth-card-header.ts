import { createElement as h, type ReactNode } from "react";
import { KademeMark } from "./brand-logo.ts";

/** UI-audit 2026-12 (L6): vaste kop voor aanmeld-, activatie- en foutkaarten: logo links, taalkeuze rechts. */
export function AuthCardHeader({ languageControl }: { languageControl?: ReactNode }) {
  return h("div", { className: "auth-card-header" },
    h("div", { className: "auth-card-brand" },
      h("span", { className: "auth-brand-mark", "aria-hidden": true }, h(KademeMark)),
      h("span", { className: "auth-brand" }, "Kademe"),
    ),
    languageControl,
  );
}
