import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { defineConfig, devices } from "@playwright/test";
import dotenv from "dotenv";
import { readVisualEnvironment, VISUAL_CLIENT_IP_HEADER, VISUAL_FROZEN_TIME, VISUAL_TIME_ZONE } from "./tests/visual/support/environment.ts";

/**
 * Kademe 2.0 (LMS-168, #207): schermafbeeldingstests tegen een productiebuild (`pnpm build` vooraf)
 * met de demoschool en een bevroren klok. Basisbeelden horen bij Linux (CI, ubuntu-latest).
 */
dotenv.config({ path: ".env.visual.local" });
const environment = readVisualEnvironment(process.env);
const frozenClock = pathToFileURL(resolve("tests/visual/support/frozen-clock.mjs")).href;

export default defineConfig({
  testDir: "./tests/visual",
  snapshotPathTemplate: "{testDir}/__screenshots__/{arg}{ext}",
  // Nodig om het ene testbestand in CI over delen te verdelen; met één worker blijft de volgorde gelijk.
  fullyParallel: true,
  workers: 1,
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI
    ? [["html", { outputFolder: "playwright-visual-report", open: "never" }], ["line"]]
    : [["list"], ["html", { outputFolder: "playwright-visual-report", open: "never" }]],
  outputDir: "visual-test-results",
  globalSetup: "./tests/visual/global-setup.ts",
  expect: {
    timeout: 10_000,
    // v1.4.6: vaste grens in pixels; een verhouding liet op lange pagina's een gewijzigde zijbalk door.
    toHaveScreenshot: { maxDiffPixels: 100, threshold: 0.2 },
  },
  use: {
    ...devices["Desktop Chrome"],
    baseURL: environment.baseURL,
    browserName: "chromium",
    locale: "nl-BE",
    timezoneId: VISUAL_TIME_ZONE,
    colorScheme: "light",
    deviceScaleFactor: 1,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  webServer: {
    command: `pnpm start --hostname ${environment.hostname} --port ${environment.port}`,
    url: `${environment.baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      DATABASE_URL: environment.databaseUrl,
      NEXT_PUBLIC_APP_URL: environment.baseURL,
      NODE_ENV: "production",
      TZ: VISUAL_TIME_ZONE,
      VISUAL_FROZEN_CLOCK: "1",
      // v1.4.9: staalkaart /onderdelen alleen in deze tests (elders 404).
      KADEME_SHOWCASE: "1",
      VISUAL_FROZEN_TIME,
      NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import=${frozenClock}`.trim(),
      LOGIN_RATE_LIMIT_SECRET: "visual-test-fixture-secret-not-for-real-deployments",
      LOGIN_TRUSTED_CLIENT_IP_HEADER: VISUAL_CLIENT_IP_HEADER,
    },
  },
});
