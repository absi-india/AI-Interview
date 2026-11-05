import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

const SECRET = "unit-test-secret";
process.env.AUTH_SECRET = SECRET;

// Loaded inside the tests: this file is transformed to CommonJS, where a
// top-level await is not allowed.
let cached: typeof import("../../src/lib/captcha") | undefined;
const captcha = async () => (cached ??= await import("../../src/lib/captcha"));

test("the captcha stays off unless both keys are configured", async () => {
  const c = await captcha();
  delete process.env.TURNSTILE_SITE_KEY;
  delete process.env.TURNSTILE_SECRET_KEY;
  assert.equal(c.captchaEnabled(), false);

  // A secret with no site key would demand a proof the page cannot produce.
  process.env.TURNSTILE_SECRET_KEY = "secret";
  assert.equal(c.captchaEnabled(), false);

  process.env.TURNSTILE_SITE_KEY = "site";
  assert.equal(c.captchaEnabled(), true);
});

test("a proof verifies more than once within its lifetime", async () => {
  const c = await captcha();
  // Signing in calls the credentials provider twice; a single-use proof would
  // reject a correct password on the second call.
  const proof = c.issueCaptchaProof();
  assert.equal(c.verifyCaptchaProof(proof), true);
  assert.equal(c.verifyCaptchaProof(proof), true);
});

test("forged, tampered and malformed proofs are refused", async () => {
  const c = await captcha();
  const proof = c.issueCaptchaProof();
  const [expiry, nonce, sig] = proof.split(".");

  assert.equal(c.verifyCaptchaProof(""), false);
  assert.equal(c.verifyCaptchaProof(null), false);
  assert.equal(c.verifyCaptchaProof(undefined), false);
  assert.equal(c.verifyCaptchaProof("a.b.c"), false);
  assert.equal(c.verifyCaptchaProof(proof.slice(0, -1) + "0"), false);
  // Extending the expiry invalidates the signature.
  assert.equal(c.verifyCaptchaProof(`${Number(expiry) + 9e6}.${nonce}.${sig}`), false);
});

test("a correctly signed but expired proof is refused", async () => {
  const c = await captcha();
  const payload = `${Date.now() - 1000}.abc`;
  const sig = createHmac("sha256", SECRET).update(payload).digest("hex");
  assert.equal(c.verifyCaptchaProof(`${payload}.${sig}`), false);
});

test("an unreachable verification service does not take sign-in down with it", async () => {
  const c = await captcha();
  const original = globalThis.fetch;
  globalThis.fetch = (() => Promise.reject(new Error("network down"))) as typeof fetch;
  try {
    assert.equal((await c.verifyTurnstileToken("tok")).ok, true);
  } finally {
    globalThis.fetch = original;
  }
});

test("a missing token is refused while the captcha is on", async () => {
  const c = await captcha();
  assert.equal((await c.verifyTurnstileToken(undefined)).ok, false);
});
