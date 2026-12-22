import { randomInt } from "node:crypto";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { VISUAL_CLIENT_IP_HEADER, VISUAL_FROZEN_TIME } from "./support/environment.ts";
import { visualPages } from "./support/pages.ts";

/**
 * Kademe 2.0, mobiel (#217): elke pagina uit de schermafbeeldingstests op 320 en 390 px breed (telefoon)
 * en op 768 en 1024 px (tablet/iPad staand en liggend, wens Muhammet 22-12).
 * - Niets steekt opzij uit (geen horizontaal scrollen).
 * - Elke knop, link en elk veld is minstens 24 x 24 px (WCAG 2.2 AA, 2.5.8), behalve links midden in een zin.
 */
const sizes = [
  { device: "mobiel", width: 320, height: 844 },
  { device: "mobiel", width: 390, height: 844 },
  { device: "tablet", width: 768, height: 1024 },
  { device: "tablet", width: 1024, height: 768 },
] as const;

type Problem = { kind: "overflow" | "target"; detail: string };

async function findProblems(page: Page): Promise<Problem[]> {
  return page.evaluate(() => {
    const problems: Array<{ kind: "overflow" | "target"; detail: string }> = [];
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

for (const screen of visualPages) {
  test.describe(screen.name, () => {
    test.use({
      storageState: screen.role === "publiek" ? { cookies: [], origins: [] } : resolve("tests/visual/.auth", `${screen.role}.json`),
    });
    for (const { device, width, height } of sizes) {
      test(`${device} ${width}px`, async ({ page, context, baseURL }) => {
        await context.setExtraHTTPHeaders({ [VISUAL_CLIENT_IP_HEADER]: `10.${randomInt(1, 250)}.${randomInt(1, 250)}.${randomInt(1, 250)}` });
        const { hostname } = new URL(baseURL!);
        await context.addCookies([{ name: "lms-interface-language", value: "nl", domain: hostname, path: "/" }]);
        await page.clock.install({ time: new Date(VISUAL_FROZEN_TIME) });
        await page.setViewportSize({ width, height });
        const path = typeof screen.path === "string" ? screen.path : await screen.path(page);
        await page.goto(path, { waitUntil: "networkidle" });
        if (screen.prepare) await screen.prepare(page);
        await page.evaluate(() => document.fonts.ready);
        const problems = await findProblems(page);
        expect(problems, `${screen.name} op ${width}px`).toEqual([]);
      });
    }
  });
}
