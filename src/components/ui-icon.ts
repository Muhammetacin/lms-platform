import { createElement as h } from "react";

const paths = {
  dashboard: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  courses: "M12 6a9 9 0 0 0-8-2v14a9 9 0 0 1 8 2 9 9 0 0 1 8-2V4a9 9 0 0 0-8 2zm0 0v14",
  employees: "M16 20v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm6 4a4 4 0 0 1 4 4v2m-5-16a3 3 0 0 1 0 6",
  teams: "M4 10h16v10H4zm4 0V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4M4 14h16",
  organizations: "M3 21h18m-16 0V7l7-4 7 4v14m-9 0v-4h4v4M8 9h1m6 0h1m-8 4h1m6 0h1",
  reports: "M4 4v16h16M8 16v-4m4 4V8m4 8v-6m4 6V5",
  logout: "M10 4H5v16h5m5-12 4 4-4 4m4-4H9",
  filter: "M4 5h16l-6 7v5l-4 2v-7z",
  reset: "M4 12a8 8 0 1 0 2-5m-2-3v5h5",
  previous: "m14 6-6 6 6 6",
  next: "m10 6 6 6-6 6",
  search: "M20 20l-4-4m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0z",
  view: "M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  upload: "M12 16V4m-5 5 5-5 5 5M5 16v4h14v-4",
  trash: "M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5",
  pencil: "m14 6 4 4M5 19l4-1 10-10a2.8 2.8 0 0 0-4-4L5 14z",
  pause: "M9 5v14m6-14v14",
  play: "m9 5 11 7-11 7z",
  plus: "M12 5v14M5 12h14",
};

export type UiIconName = keyof typeof paths;

export function UiIcon({ name }: { name: UiIconName }) {
  return h("svg", {
    className: "ui-icon", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
    strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false,
  }, h("path", { d: paths[name] }));
}
