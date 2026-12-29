"use client";

import { useEffect, type RefObject } from "react";

const GAP = 8;

/**
 * Toont de lijst van een uitklapmenu (<details>) boven alles en altijd volledig binnen het scherm, ook in een
 * tabel die afsnijdt wat buiten haar rand valt. De lijst is het laatste kind van <details> en heeft
 * `popover="manual"`; de stijl staat in globals.css. Een browser zonder popover houdt de gewone plek onder de knop.
 */
export function useMenuOnTop(ref: RefObject<HTMLDetailsElement | null>, align: "start" | "end") {
  useEffect(() => {
    const menu = ref.current;
    const list = menu?.lastElementChild;
    if (!menu || !(list instanceof HTMLElement) || !list.togglePopover) return;
    let above = false;

    const place = () => {
      if (!menu.open) return;
      const button = menu.getBoundingClientRect();
      const { clientWidth, clientHeight } = document.documentElement;
      // Is de knop uit beeld gescrold, dan hoort het menu nergens meer bij.
      if (button.bottom < 0 || button.top > clientHeight) {
        menu.open = false;
        return;
      }
      const within = (value: number, size: number, screen: number) => Math.max(GAP, Math.min(value, screen - size - GAP));
      const top = above ? button.top - GAP - list.offsetHeight : button.bottom + GAP;
      const left = align === "end" ? button.right - list.offsetWidth : button.left;
      list.style.top = `${within(top, list.offsetHeight, clientHeight)}px`;
      list.style.left = `${within(left, list.offsetWidth, clientWidth)}px`;
    };
    const onToggle = () => {
      list.togglePopover(menu.open);
      if (!menu.open) return;
      const button = menu.getBoundingClientRect();
      list.style.setProperty("--menu-button-width", `${button.width}px`);
      // Eén keer kiezen bij het openen, zodat de lijst niet verspringt terwijl iemand zoekt of scrolt.
      const roomBelow = document.documentElement.clientHeight - button.bottom;
      above = roomBelow < list.offsetHeight + 2 * GAP && button.top > roomBelow;
      place();
    };

    // Pas in het volgende beeld: verplaatsen tijdens de meting zelf geeft in Safari een foutmelding.
    const resized = new ResizeObserver(() => requestAnimationFrame(place));
    resized.observe(menu);
    resized.observe(list);
    // capture: vóór onToggle van React, dat de focus in de lijst kan zetten.
    menu.addEventListener("toggle", onToggle, true);
    window.addEventListener("scroll", place, { capture: true, passive: true });
    window.addEventListener("resize", place);
    // Al geopend voordat de pagina klaar was met laden.
    if (menu.open) onToggle();
    return () => {
      resized.disconnect();
      menu.removeEventListener("toggle", onToggle, true);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [ref, align]);
}
