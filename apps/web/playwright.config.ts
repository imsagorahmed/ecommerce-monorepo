import { defineConfig, devices } from "@playwright/test";

/** Needs the API and website running with freshly seeded demo data. See README. */
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_URL ?? "http://localhost:3000",
    screenshot: "only-on-failure",
    ...(process.env.E2E_CHROME && { launchOptions: { executablePath: process.env.E2E_CHROME } }),
  },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"] } }],
});
