import type { Page } from "@playwright/test";

/** Wat opzij uitsteekt (overflow), wat te klein is om aan te tikken (target, onder 24 x 24 px) en tekst die is weggedrukt (clipped). */
export type LayoutProblem = { kind: "overflow" | "target" | "clipped"; detail: string };

export async function findLayoutProblems(page: Page): Promise<LayoutProblem[]> {
  return page.evaluate(() => {
    const problems: Array<{ kind: "overflow" | "target" | "clipped"; detail: string }> = [];
    const viewport = document.documentElement.clientWidth;
    const describe = (element: Element) => {
      const name = (element.getAttribute("aria-label") ?? element.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
      const classes = typeof element.className === "string" && element.className ? `.${element.className.trim().split(/\s+/).slice(0, 2).join(".")}` : "";
      return `${element.tagName.toLowerCase()}${classes} "${name}"`;
    };
    if (document.documentElement.scrollWidth > viewport + 1) {
      const wide = [...document.querySelectorAll("body *")]
        .filter((element) => {
          const box = element.getBoundingClientRect();
          if (box.width === 0 || box.right <= viewport + 1) return false;
          const style = getComputedStyle(element);
          if (style.position === "fixed" || style.visibility === "hidden") return false;
          // Alleen het diepste element dat uitsteekt, niet al zijn ouders.
          return ![...element.children].some((child) => child.getBoundingClientRect().right > viewport + 1);
        })
        .slice(0, 3);
      problems.push({ kind: "overflow", detail: `${document.documentElement.scrollWidth}px > ${viewport}px: ${wide.map(describe).join(", ")}` });
    }
    // Tekst met "..." waarvan bijna niets meer te zien is, bv. een naam in een te smalle kolom.
    for (const element of document.querySelectorAll("main *")) {
      if (getComputedStyle(element).textOverflow !== "ellipsis" || !element.textContent?.trim()) continue;
      if (element.getClientRects().length === 0 || element.closest(".k-visually-hidden, .sr-only")) continue;
      if (element.clientWidth < 48 && element.scrollWidth > element.clientWidth) problems.push({ kind: "clipped", detail: `${element.clientWidth}px ${describe(element)}` });
    }
    const interactive = document.querySelectorAll("a[href], button, summary, input:not([type=hidden]), select, textarea, [role=button], [role=switch], [role=tab]");
    for (const element of interactive) {
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      const style = getComputedStyle(element);
      if (style.visibility === "hidden" || style.opacity === "0") continue;
      if (element.closest("[inert], [aria-hidden=true], .k-visually-hidden, .sr-only")) continue;
      // Een link die met ::after de hele kaart klikbaar maakt: het doel is de kaart.
      if (element.classList.contains("k-stretched-link")) continue;
      // Selectievakjes en keuzerondjes tellen mee via hun label.
      if (element instanceof HTMLInputElement && (element.type === "checkbox" || element.type === "radio") && element.closest("label")) continue;
      // Uitzondering 2.5.8: een link midden in een zin.
      if (element.tagName === "A" && style.display === "inline" && element.parentElement && /^(P|LI|SPAN|SMALL|TD|DD)$/.test(element.parentElement.tagName)) continue;
      if (box.width < 24 || box.height < 24) problems.push({ kind: "target", detail: `${Math.round(box.width)}x${Math.round(box.height)} ${describe(element)}` });
    }
    return problems;
  });
}
