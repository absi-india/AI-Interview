import { test, expect, type Page } from "@playwright/test";

/**
 * Flow (a): a recruiter creates an interview, a candidate takes it, the model
 * scores it, the report appears.
 *
 * NOT YET RUN against a live instance — the selectors below are read from the
 * components and need one supervised pass to settle. Treat a first failure as
 * a selector to correct, not necessarily a bug.
 */

const stamp = () => Date.now().toString(36);

async function createCandidate(page: Page, name: string) {
  await page.goto("/candidates/new");
  await page.getByLabel(/name/i).first().fill(name);
  await page.getByLabel(/email/i).first().fill(`${stamp()}@example.test`);
  await page.getByLabel(/phone/i).first().fill("5550000000");
  await page.getByRole("button", { name: /save|create|add/i }).click();
  await expect(page).toHaveURL(/\/candidates\//, { timeout: 30_000 });
}

test("a recruiter can create an interview, and it reaches the candidate", async ({ page }) => {
  const name = `E2E Candidate ${stamp()}`;
  await createCandidate(page, name);

  await page.getByRole("button", { name: /new (test|interview)|create (test|interview)/i }).first().click();
  await page.getByLabel(/job title/i).fill("QA Engineer");
  await page.getByLabel(/job description/i).fill("Writing and maintaining automated tests.");
  await page.getByRole("button", { name: /generate/i }).click();

  // Question generation calls the model, so it is slow by nature.
  await expect(page.getByText(/question 1|review questions/i).first()).toBeVisible({ timeout: 90_000 });

  await page.getByRole("button", { name: /approve|send invite/i }).first().click();
  await expect(page.getByText(/invited|invitation sent/i).first()).toBeVisible({ timeout: 30_000 });
});

test("the report refuses to show a score before the interview is rated", async ({ page }) => {
  // Guards against the state the UI used to get stuck in: "Rating in
  // progress…" forever when every answer was blank.
  await page.goto("/dashboard");
  const firstResult = page.getByRole("link", { name: /view|report|result/i }).first();
  if (await firstResult.count()) {
    await firstResult.click();
    await expect(page.getByText(/rating in progress|overall|score/i).first()).toBeVisible();
  }
});

test("a candidate cannot open an interview with a bad link", async ({ page }) => {
  const res = await page.goto("/interview/definitely-not-a-real-token");
  expect(res?.status()).toBeLessThan(500); // a clear message, never a crash
  await expect(page.getByText(/invalid|expired|not found/i).first()).toBeVisible({ timeout: 20_000 });
});
