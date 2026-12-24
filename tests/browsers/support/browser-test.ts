import { randomInt } from "node:crypto";
import { resolve } from "node:path";
import { test as base, expect } from "@playwright/test";
import { VISUAL_CLIENT_IP_HEADER, VISUAL_FROZEN_TIME } from "../../visual/support/environment.ts";
import type { VisualRole } from "../../visual/support/pages.ts";

/** Start in het Nederlands, met de klok van de demoschool, en faalt bij een scriptfout of geblokkeerd bestand op de pagina. */
export const test = base.extend<{ pageErrors: string[] }>({
  pageErrors: [async ({ page, context, baseURL }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      // Een 401 of 404 die bij het scherm hoort, meldt de browser als "Failed to load resource".
      if (message.type() === "error" && !/failed to load resource/i.test(message.text())) errors.push(message.text());
    });
    await context.setExtraHTTPHeaders({ [VISUAL_CLIENT_IP_HEADER]: `10.${randomInt(1, 250)}.${randomInt(1, 250)}.${randomInt(1, 250)}` });
    await context.addCookies([{ name: "lms-interface-language", value: "nl", domain: new URL(baseURL!).hostname, path: "/" }]);
    await page.clock.install({ time: new Date(VISUAL_FROZEN_TIME) });
    const provideErrors = use;
    await provideErrors(errors);
    expect(errors, "fouten in de console van de browser").toEqual([]);
  }, { auto: true }],
});

export { expect };

export function signedInAs(role: VisualRole) {
  return role === "publiek" ? { cookies: [], origins: [] } : resolve("tests/visual/.auth", `${role}.json`);
}
