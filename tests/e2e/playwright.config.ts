import { defineConfig, devices } from "@playwright/test";

/**
 * These tests create candidates and interviews, so they must never point at
 * production. BASE_URL has to be a preview or local instance with its own
 * database.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

if (/tip\.absi-usa\.net/i.test(baseURL)) {
  throw new Error(
    "Refusing to run: these tests write data. Point E2E_BASE_URL at a preview or local instance.",
  );
}

export default defineConfig({
  testDir: ".",
  // An interview involves media capture and model calls; the defaults are too tight.
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false, // a shared database; parallel runs fight over state
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { outputFolder: "../../playwright-report", open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    video: "retain-on-failure",
    // Grant camera and microphone so the pre-interview checks can pass.
    permissions: ["camera", "microphone"],
    launchOptions: {
      args: [
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream", // a synthetic camera and mic
        "--allow-file-access-from-files",
      ],
    },
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], storageState: "tests/e2e/.auth/recruiter.json" },
      dependencies: ["setup"],
    },
  ],
});
