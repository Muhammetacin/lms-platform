import { spawnSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { readVisualEnvironment, VISUAL_CLIENT_IP_HEADER, VISUAL_FROZEN_TIME, VISUAL_TIME_ZONE } from "./support/environment.ts";
import { dutchStorageState } from "../e2e/support/language.ts";
import { visualPlatformAdmin, visualRoles } from "./support/pages.ts";

export const authDirectory = resolve("tests/visual/.auth");

/** Bouwt de demoschool met de bevroren klok en meldt elke rol één keer aan. */
export default async function globalSetup() {
  const environment = readVisualEnvironment(process.env);
  const frozenClock = pathToFileURL(resolve("tests/visual/support/frozen-clock.mjs")).href;
  const seed = spawnSync("pnpm", ["demo:seed"], {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: environment.databaseUrl,
      DEMO_SEED_CONFIRM: "demo-weekendschool-yildiz",
      DEMO_SEED_PASSWORD: environment.password,
      VISUAL_FROZEN_CLOCK: "1",
      VISUAL_FROZEN_TIME,
      TZ: VISUAL_TIME_ZONE,
      NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import=${frozenClock}`.trim(),
    },
  });
  if (seed.status !== 0) throw new Error("Demo seed for the visual tests failed.");
  // v1.4.9: de directeur van de demoschool is in deze tests ook platformbeheerder (schermen Platform).
  const admin = spawnSync("node", ["--experimental-strip-types", "scripts/configure-platform-admin.mjs"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: environment.databaseUrl, LMS_PLATFORM_ADMIN_EMAIL: visualPlatformAdmin },
  });
  if (admin.status !== 0) throw new Error("Configuring the platform administrator for the visual tests failed.");

  mkdirSync(authDirectory, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const [role, email] of Object.entries(visualRoles)) {
      if (!email) continue;
      const context = await browser.newContext({
        baseURL: environment.baseURL,
        // De browsertests (tests/browsers) draaien achter https met een eigen testcertificaat.
        ignoreHTTPSErrors: environment.baseURL.startsWith("https:"),
        storageState: dutchStorageState(environment.baseURL),
        extraHTTPHeaders: { [VISUAL_CLIENT_IP_HEADER]: `10.${randomInt(1, 250)}.${randomInt(1, 250)}.${randomInt(1, 250)}` },
      });
      const page = await context.newPage();
      await page.goto("/login");
      await page.getByLabel("E-mailadres").fill(email);
      await page.getByLabel("Wachtwoord").fill(environment.password);
      await page.getByRole("button", { name: "Aanmelden" }).click();
      await page.waitForURL((url) => url.pathname !== "/login", { timeout: 20_000 });
      // LMS-179: demo accounts confirm the privacy statement once, like every new account.
      // Open the screen directly: the first URL after /login can still be "/" before its redirect.
      await page.goto("/privacy/accept");
      if (new URL(page.url()).pathname === "/privacy/accept") {
        await page.getByRole("checkbox", { name: /privacyverklaring gelezen/ }).check();
        await page.getByRole("button", { name: "Akkoord en verder" }).click();
        await page.waitForURL((url) => url.pathname !== "/privacy/accept", { timeout: 20_000 });
      }
      await context.storageState({ path: resolve(authDirectory, `${role}.json`) });
      await context.close();
    }
  } finally {
    await browser.close();
  }
}
