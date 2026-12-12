import { createElement as h } from "react";

/** Kademe-merk: drie stijgende treden met een gouden ster, zoals levels die je beklimt. */
export function KademeMark() {
  return h("svg", { className: "kademe-mark", viewBox: "0 0 64 64", "aria-hidden": true, focusable: "false" },
    h("rect", { x: 6, y: 40, width: 14, height: 18, rx: 3, fill: "currentColor", opacity: 0.55 }),
    h("rect", { x: 25, y: 27, width: 14, height: 31, rx: 3, fill: "currentColor", opacity: 0.8 }),
    h("rect", { x: 44, y: 14, width: 14, height: 44, rx: 3, fill: "currentColor" }),
    h("path", { d: "M51 0.5L52.53 4.4L56.71 4.65L53.47 7.3L54.53 11.35L51 9.1L47.47 11.35L48.53 7.3L45.29 4.65L49.47 4.4Z", fill: "#fbbf24", stroke: "#fbbf24", strokeWidth: 0.8, strokeLinejoin: "round" }),
  );
}
