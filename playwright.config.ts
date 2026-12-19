import { defineConfig } from "@playwright/test"

/**
 * End-to-end tests against the local app and local Supabase (with the seed's people).
 *
 *   pnpm test:e2e
 *
 * Uses the installed Google Chrome, so there is no browser to download. Starts `pnpm dev`
 * unless the app is already running on port 3000. Each run adds a new ad to the local
 * database; nothing touches the cloud.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 4 * 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    channel: "chrome",
    viewport: { width: 1280, height: 860 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:3000/login",
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
