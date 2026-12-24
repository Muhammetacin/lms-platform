import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { defineConfig, devices } from "@playwright/test";
import dotenv from "dotenv";
import { readVisualEnvironment, VISUAL_CLIENT_IP_HEADER, VISUAL_FROZEN_TIME, VISUAL_TIME_ZONE } from "./tests/visual/support/environment.ts";

/**
 * Kademe op alle browsers: elke pagina en de belangrijkste handelingen in Chrome, Edge, Firefox en Safari,
 * op computer, tablet en telefoon. Draait tegen een productiebuild met de demoschool, achter https zoals live.
 * Safari, iPhone en iPad horen op een Mac te draaien: alleen daar krijgt een aangeklikte knop geen focus,
 * net als in het echte Safari. Zie docs/browsertests.md.
 */
dotenv.config({ path: ".env.browsers.local" });
process.env.VISUAL_BASE_URL ??= "https://127.0.0.1:3200";
const environment = readVisualEnvironment(process.env);
const frozenClock = pathToFileURL(resolve("tests/visual/support/frozen-clock.mjs")).href;
const upstreamPort = environment.port + 1;

export default defineConfig({
  testDir: "./tests/browsers",
  fullyParallel: true,
  workers: 3,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["html", { outputFolder: "playwright-browsers-report", open: "never" }], ["list"]]
    : [["list"]],
  outputDir: "browsers-test-results",
  globalSetup: "./tests/visual/global-setup.ts",
  use: {
    baseURL: environment.baseURL,
    ignoreHTTPSErrors: true,
    locale: "nl-BE",
    timezoneId: VISUAL_TIME_ZONE,
    actionTimeout: 15_000,
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chrome", use: { ...devices["Desktop Chrome"] } },
    { name: "edge", use: { ...devices["Desktop Edge"], channel: "msedge" } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "safari", use: { ...devices["Desktop Safari"] } },
    { name: "iphone", use: { ...devices["iPhone 15"] } },
    { name: "ipad", use: { ...devices["iPad (gen 7)"] } },
    { name: "android", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: `pnpm start --hostname ${environment.hostname} --port ${upstreamPort}`,
      url: `http://${environment.hostname}:${upstreamPort}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        DATABASE_URL: environment.databaseUrl,
        NEXT_PUBLIC_APP_URL: environment.baseURL,
        NODE_ENV: "production",
        TZ: VISUAL_TIME_ZONE,
        VISUAL_FROZEN_CLOCK: "1",
        KADEME_SHOWCASE: "1",
        VISUAL_FROZEN_TIME,
        NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import=${frozenClock}`.trim(),
        LOGIN_RATE_LIMIT_SECRET: "browser-test-fixture-secret-not-for-real-deployments",
        LOGIN_TRUSTED_CLIENT_IP_HEADER: VISUAL_CLIENT_IP_HEADER,
      },
    },
    {
      command: "node tests/browsers/support/https-proxy.mjs",
      url: `${environment.baseURL}/api/health`,
      ignoreHTTPSErrors: true,
      reuseExistingServer: false,
      env: { BROWSERS_PROXY_PORT: String(environment.port), BROWSERS_UPSTREAM_PORT: String(upstreamPort) },
    },
  ],
});
