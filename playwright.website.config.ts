import { defineConfig, devices } from "@playwright/test";

/** Volledige controle van de website (docs/website.md), op de gebouwde bestanden. Geen database nodig. */
const baseURL = "http://127.0.0.1:3301";

export default defineConfig({
  testDir: "./tests/website",
  fullyParallel: true,
  timeout: 60_000,
  expect: { timeout: 5_000 },
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["html", { outputFolder: "playwright-website-report", open: "never" }], ["line"]] : [["list"]],
  outputDir: "website-test-results",
  use: { ...devices["Desktop Chrome"], baseURL, trace: "retain-on-failure", screenshot: "only-on-failure", actionTimeout: 10_000 },
  webServer: { command: "node tests/website/serve.mjs", url: baseURL, reuseExistingServer: false, env: { PORT: "3301" } },
});
