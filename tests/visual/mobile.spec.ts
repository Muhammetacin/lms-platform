import { randomInt } from "node:crypto";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { VISUAL_CLIENT_IP_HEADER, VISUAL_FROZEN_TIME } from "./support/environment.ts";
import { findLayoutProblems } from "./support/layout.ts";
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
        const problems = await findLayoutProblems(page);
        expect(problems, `${screen.name} op ${width}px`).toEqual([]);
      });
    }
  });
}
