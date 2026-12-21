import { randomInt } from "node:crypto";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { VISUAL_CLIENT_IP_HEADER, VISUAL_FROZEN_TIME } from "./support/environment.ts";
import { visualCombos, visualPages } from "./support/pages.ts";

/**
 * Kademe 2.0 (LMS-168, #207): nulmeting van de sleutelpagina's. Elke latere designwijziging
 * laat hier zien welke schermen veranderen. Bijwerken: `pnpm test:visual:update`
 * (of de CI-job "Schermafbeeldingen", die ontbrekende basisbeelden als artefact levert).
 */
for (const screen of visualPages) {
  test.describe(screen.name, () => {
    test.use({
      storageState: screen.role === "publiek" ? { cookies: [], origins: [] } : resolve("tests/visual/.auth", `${screen.role}.json`),
    });

    for (const combo of visualCombos) {
      if (combo.keyOnly && !screen.key) continue;

      test(combo.name, async ({ page, context, baseURL }) => {
        await context.setExtraHTTPHeaders({ [VISUAL_CLIENT_IP_HEADER]: `10.${randomInt(1, 250)}.${randomInt(1, 250)}.${randomInt(1, 250)}` });
        const { hostname } = new URL(baseURL!);
        await context.addCookies([
          { name: "lms-interface-theme", value: combo.theme, domain: hostname, path: "/" },
          { name: "lms-interface-mode", value: combo.mode, domain: hostname, path: "/" },
          { name: "lms-interface-language", value: combo.language, domain: hostname, path: "/" },
        ]);
        await page.clock.install({ time: new Date(VISUAL_FROZEN_TIME) });
        await page.setViewportSize({ width: combo.width, height: combo.width < 640 ? 844 : 800 });

        const path = typeof screen.path === "string" ? screen.path : await screen.path(page);
        const response = await page.goto(path, { waitUntil: "networkidle" });
        if (screen.status) expect(response?.status(), `${path} answers`).toBe(screen.status);
        else expect(response?.status(), `${path} answers`).toBeLessThan(400);
        if (screen.prepare) await screen.prepare(page);
        await page.evaluate(() => document.fonts.ready);

        await expect(page).toHaveScreenshot(`${screen.name}--${combo.name}.png`, {
          fullPage: !screen.viewportOnly,
          animations: "disabled",
          caret: "hide",
          stylePath: resolve("tests/visual/support/screenshot.css"),
        });
      });
    }
  });
}
