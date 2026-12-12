// Playwright Test configuration for per-site end-to-end tests.
//
// Each site can keep its own tests in sites/<slug>/tests/*.spec.mjs.
// Run all:      npx playwright test
// Run one site: npx playwright test sites/<slug>/
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT || 8123);

export default defineConfig({
  testDir: "sites",
  testMatch: "*/tests/*.spec.mjs",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 30_000,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `python3 scripts/sites.py serve --quiet --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 15_000,
  },
});
