import { test as setup, expect } from "@playwright/test";

/**
 * Sign in once and reuse the session, so each test does not re-authenticate.
 *
 * Needs a recruiter account on the target environment:
 *   E2E_EMAIL=... E2E_PASSWORD=... npx playwright test
 */
const FILE = "tests/e2e/.auth/recruiter.json";

setup("authenticate as a recruiter", async ({ page }) => {
  const email = process.env.E2E_EMAIL;
  const password = process.env.E2E_PASSWORD;
  if (!email || !password) throw new Error("Set E2E_EMAIL and E2E_PASSWORD");

  await page.goto("/login");
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);

  // With a captcha configured this cannot pass unattended. Turnstile has test
  // keys that always pass; set those on the environment under test.
  await page.click('button[type="submit"]');

  await expect(page).toHaveURL(/\/(dashboard|payroll)/, { timeout: 30_000 });
  await page.context().storageState({ path: FILE });
});
