"use client";

import { createElement as h, Fragment, useEffect, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";

type CourseSection = { id: string; label: string; content: ReactNode };
// Koppen die binnen een ander tabblad staan: de link opent dat tabblad en springt naar de kop.
const nestedHeadings: Record<string, string> = {
  "#course-publishing-heading": "course-content-heading",
  "#danger-zone-heading": "course-settings-heading",
};

function subscribeToSection(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("course-section-change", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("course-section-change", onChange);
  };
}

export function CourseSectionTabs({ label, sections }: { label: string; sections: CourseSection[] }) {
  const hash = useSyncExternalStore(subscribeToSection, () => window.location.hash, () => "");
  const requested = nestedHeadings[hash] ?? hash.slice(1);
  const selected = sections.find(({ id }) => id === requested) ?? sections[0];

  useEffect(() => {
    if (!(hash in nestedHeadings)) return;
    const heading = document.getElementById(hash.slice(1));
    heading?.focus();
    heading?.scrollIntoView({ block: "start" });
  }, [hash]);

  function activate(id: string) {
    const nextHash = `#${id}`;
    if (window.location.hash === nextHash) return;
    window.history.pushState(null, "", nextHash);
    window.dispatchEvent(new Event("course-section-change"));
  }

  function handleKeys(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = sections.length - 1;
    const targets = new Map([
      ["ArrowLeft", index === 0 ? last : index - 1],
      ["ArrowRight", index === last ? 0 : index + 1],
      ["Home", 0],
      ["End", last],
    ]);
    const next = targets.get(event.key);
    if (next === undefined) return;
    event.preventDefault();
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
    activate(sections[next].id);
  }

  return h(Fragment, null,
    h("div", { className: "course-section-nav course-section-tabs", role: "tablist", "aria-label": label },
      sections.map(({ id, label }, index) => h("button", {
        key: id, type: "button", role: "tab", id: `${id}-tab`, "aria-controls": `${id}-panel`,
        "aria-selected": selected.id === id, tabIndex: selected.id === id ? 0 : -1,
        onClick: () => activate(id), onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => handleKeys(event, index),
      }, label)),
    ),
    sections.map(({ id, content }) => h("div", {
      key: id, role: "tabpanel", id: `${id}-panel`, "aria-labelledby": `${id}-tab`,
      hidden: selected.id !== id, tabIndex: 0,
    }, content)),
  );
}
