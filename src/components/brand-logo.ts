import { createElement as h } from "react";

/** Kademe-merk: drie stijgende treden met een gouden ster, zoals levels die je beklimt. */
export function KademeMark() {
  return h("svg", { className: "kademe-mark", viewBox: "0 0 64 64", "aria-hidden": true, focusable: "false" },
    h("rect", { x: 6, y: 40, width: 14, height: 18, rx: 3, fill: "currentColor", opacity: 0.55 }),
    h("rect", { x: 25, y: 27, width: 14, height: 31, rx: 3, fill: "currentColor", opacity: 0.8 }),
    h("rect", { x: 44, y: 14, width: 14, height: 44, rx: 3, fill: "currentColor" }),
    h("circle", { cx: 51, cy: 6, r: 4.5, fill: "#fbbf24" }),
  );
}
