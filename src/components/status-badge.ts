import { createElement as h, type ReactNode } from "react";

type StatusTone = "positive" | "neutral" | "warning" | "negative" | "info";

export function StatusBadge({ children, tone }: { children?: ReactNode; tone: StatusTone }) {
  return h("span", { className: `status-badge status-badge--${tone}` }, children);
}
