"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { UiIcon } from "./ui-icon";
import { useMenuOnTop } from "./use-menu-on-top";

/**
 * Kademe 2.0 (v1.4.9): meer-menu voor minder gebruikte en gevaarlijke acties. Verwijderen staat altijd
 * in `danger`, onder een scheidingslijn, nooit naast Bewerken. Sluit met Escape, bij een klik erbuiten en
 * na het kiezen van een actie.
 */
export function KMoreMenu({ label, children, danger }: { label: string; children?: ReactNode; danger?: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useMenuOnTop(ref, "end");

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const onKey = (event: KeyboardEvent) => {
      if (!element.open || event.key !== "Escape") return;
      element.open = false;
      element.querySelector("summary")?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (element.open && event.target instanceof Node && !element.contains(event.target)) element.open = false;
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, []);

  return (
    <details
      ref={ref}
      className="k-more-menu"
      onClick={(event) => {
        if (event.target instanceof HTMLElement && event.target.closest(".k-more-menu-items a, .k-more-menu-items button")) {
          event.currentTarget.open = false;
        }
      }}
    >
      <summary className="k-more-menu-trigger" aria-label={label} title={label}><UiIcon name="dots" /></summary>
      <div className="k-more-menu-items" popover="manual" role="group" aria-label={label}>
        {children}
        {danger ? <div className="k-more-menu-danger">{danger}</div> : null}
      </div>
    </details>
  );
}
