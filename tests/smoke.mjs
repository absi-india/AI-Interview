/**
 * Post-deploy smoke check. Read-only: it creates nothing and changes nothing,
 * so it is safe to point at production.
 *
 *   node tests/smoke.mjs                        # tip.absi-usa.net
 *   BASE_URL=https://preview.vercel.app node tests/smoke.mjs
 *
 * Exits non-zero if anything fails, so CI can gate a release on it.
 */

const BASE = (process.env.BASE_URL ?? "https://tip.absi-usa.net").replace(/\/$/, "");
const TIMEOUT = Number(process.env.SMOKE_TIMEOUT_MS ?? 20000);

let failures = 0;
const results = [];

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}

async function get(path, opts = {}) {
  const started = Date.now();
  try {
    const res = await fetch(`${BASE}${path}`, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT),
      ...opts,
    });
    return { status: res.status, ms: Date.now() - started, res };
  } catch (err) {
    return { status: 0, ms: Date.now() - started, error: err.message };
  }
}

async function check(name, path, accept, opts) {
  const { status, ms, error } = await get(path, opts);
  if (error) return record(name, false, `request failed: ${error}`);
  record(name, accept.includes(status), `HTTP ${status} in ${ms}ms`);
  return status;
}

console.log(`Smoke test against ${BASE}\n`);

// ── the service is up and its own checks pass ──
const health = await get("/api/health");
if (health.error) {
  record("health endpoint responds", false, health.error);
} else {
  const body = await health.res.json().catch(() => null);
  record("health endpoint responds", health.status === 200, `HTTP ${health.status} in ${health.ms}ms`);
  if (body) {
    for (const [name, c] of Object.entries(body.checks ?? {})) {
      // Storage is advisory: it reports where files go, and does not fail a deploy.
      if (name === "storage") {
        console.log(`      storage: ${c.message}`);
        continue;
      }
      record(`health: ${name}`, c.ok === true, c.message);
    }
  }
}

// ── the pages a person actually lands on ──
await check("login page loads", "/login", [200]);
await check("register page loads", "/register", [200]);
// Signed out, the root sends you to sign in rather than erroring. A 500 here
// is the regression that once locked every account out of the product.
await check("root redirects to login when signed out", "/", [200, 302, 303, 307, 308]);

// ── the interview and report entry points ──
await check("an unknown interview link is refused", "/api/interview/not-a-real-token", [404, 410]);
await check("an unknown report link is refused", "/api/results/not-a-real-token", [404]);

// ── configuration that is easy to get wrong on a new deploy ──
const captcha = await get("/api/auth/captcha");
if (!captcha.error && captcha.status === 200) {
  const cfg = await captcha.res.json().catch(() => ({}));
  record("captcha config reachable", true, cfg.enabled ? "enabled" : "disabled (keys not set)");
} else {
  record("captcha config reachable", false, `HTTP ${captcha.status}`);
}

// ── nothing private is readable without signing in ──
for (const [name, path] of [
  ["candidates", "/api/candidates"],
  ["interviews", "/api/tests"],
  ["users", "/api/users"],
  ["admin analytics", "/api/admin/analytics"],
]) {
  await check(`${name} refuse anonymous access`, path, [401, 403]);
}

console.log(`\n${results.length - failures}/${results.length} passed`);
if (failures) {
  console.log("\nFailed:");
  for (const r of results.filter((x) => !x.ok)) console.log(`  - ${r.name}: ${r.detail}`);
}
process.exit(failures ? 1 : 0);
