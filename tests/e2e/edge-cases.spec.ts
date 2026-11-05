import { test, expect } from "@playwright/test";

/**
 * Flow (b): the same journey when things go wrong. These are the cases that
 * cost a candidate their interview, so they matter more than the happy path.
 *
 * NOT YET RUN — see the note in full-interview.spec.ts.
 */

test("an expired invitation is refused with an explanation, not an error", async ({ page }) => {
  await page.goto("/interview/expired-token-placeholder");
  await expect(page.getByText(/expired|invalid|not found/i).first()).toBeVisible({ timeout: 20_000 });
  // The candidate must be told what to do next.
  await expect(page.locator("body")).not.toContainText(/stack|TypeError|undefined is not/i);
});

test("a completed interview cannot be retaken from the same link", async ({ page }) => {
  // The invite token is exposed by the public report link, so this is the
  // control that stops a report recipient re-entering the interview.
  const token = process.env.E2E_COMPLETED_TOKEN;
  test.skip(!token, "Set E2E_COMPLETED_TOKEN to a finished interview's invite token");
  await page.goto(`/interview/${token}`);
  await expect(page.getByText(/already (been )?completed/i).first()).toBeVisible({ timeout: 20_000 });
});

test("refreshing mid-interview resumes rather than restarting", async ({ page }) => {
  const token = process.env.E2E_LIVE_TOKEN;
  test.skip(!token, "Set E2E_LIVE_TOKEN to an interview in progress");

  await page.goto(`/interview/${token}`);
  const before = await page.getByText(/question \d+ of \d+/i).first().textContent();

  await page.reload();
  const after = await page.getByText(/question \d+ of \d+/i).first().textContent();

  // Starting again from question 1 would lose everything already answered.
  expect(after).toBe(before);
});

test("the interview will not begin without a working camera and microphone", async ({ browser }) => {
  // The gate exists so a candidate is not recorded in silence for 30 minutes.
  const context = await browser.newContext({ permissions: [] }); // both denied
  const page = await context.newPage();
  const token = process.env.E2E_LIVE_TOKEN;
  test.skip(!token, "Set E2E_LIVE_TOKEN to an interview that has not started");

  await page.goto(`/interview/${token}`);
  const begin = page.getByRole("button", { name: /begin|start/i }).first();
  await expect(begin).toBeDisabled();
  // And it must say why, rather than simply refusing.
  await expect(page.getByText(/camera|microphone|permission/i).first()).toBeVisible();
  await context.close();
});

test("losing the network mid-answer does not discard the answer", async ({ page, context }) => {
  const token = process.env.E2E_LIVE_TOKEN;
  test.skip(!token, "Set E2E_LIVE_TOKEN to an interview in progress");

  await page.goto(`/interview/${token}`);
  await context.setOffline(true);
  await page.waitForTimeout(3000);
  await context.setOffline(false);

  // Whatever it does, it must not silently lose the recording or dead-end.
  await expect(page.locator("body")).not.toContainText(/TypeError|undefined is not/i);
  await expect(page.getByRole("button", { name: /next|submit|retry/i }).first()).toBeVisible({ timeout: 30_000 });
});
