import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e-local",
  workers: 1,
  timeout: 45000,
  expect: { timeout: 10000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report/local", open: "never" }],
  ],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://localhost:4200",
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node scripts/serve-demo.mjs",
    url: "http://localhost:4200",
    reuseExistingServer: !process.env["CI"],
    timeout: 30000,
  },
});
