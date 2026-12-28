// Copied from Emmenwood Designer, playwright.config.ts at 9e81b76, and changed.
import { defineConfig } from "@playwright/test";

/** End-to-end tests run against the production build served by `vite preview` [NFR-05]. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  // In CI [DEV-04]: no stray test.only, one retry for timing-sensitive tests on a shared
  // runner, and failures annotated on the commit.
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : [["list"]],
  use: {
    // A control that is missing fails soon, not at the end of the test's time.
    actionTimeout: 8000,
    baseURL: "http://localhost:4173",
    // Google Chrome, the target browser; new headless mode supports service workers.
    channel: "chrome",
  },
  webServer: {
    command: "bunx --bun vite preview --port 4173 --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
