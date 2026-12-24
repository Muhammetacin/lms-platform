"use client";

import { useEffect, type RefObject } from "react";

/**
 * Sluit een uitklapmenu (<details>) bij een tik of focus erbuiten.
 *
 * Gebruik dit in plaats van `onBlur` met `relatedTarget`: Safari (Mac, iPhone, iPad) geeft een aangeklikte
 * knop geen focus. `relatedTarget` is dan leeg en het menu klapt dicht vóór de klik aankomt.
 */
export function useCloseOutside(ref: RefObject<HTMLDetailsElement | null>) {
  useEffect(() => {
    const closeUnlessInside = (target: EventTarget | null) => {
      const element = ref.current;
      if (element?.open && target instanceof Node && !element.contains(target)) element.open = false;
    };
    const onPointerDown = (event: PointerEvent) => closeUnlessInside(event.target);
    const onFocusIn = (event: FocusEvent) => {
      // Een klik op tekst in het menu (bv. een label) geeft de focus aan <main tabindex="-1"> eromheen:
      // dat is geen focus buiten het menu.
      if (event.target instanceof Node && ref.current && event.target.contains(ref.current)) return;
      closeUnlessInside(event.target);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [ref]);
}
