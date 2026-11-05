import { test } from "node:test";
import assert from "node:assert/strict";
import { canSeePayroll, canSeeRecruiting, homePathFor, isRole } from "../../src/lib/roles";

test("payroll is limited to admins and the accounts team", () => {
  assert.equal(canSeePayroll("ADMIN"), true);
  assert.equal(canSeePayroll("ACCOUNTS"), true);
  assert.equal(canSeePayroll("RECRUITER"), false);
  assert.equal(canSeePayroll(undefined), false);
  assert.equal(canSeePayroll(""), false);
  // Payslips carry salary, PAN and bank details: an unknown role gets nothing.
  assert.equal(canSeePayroll("SOMETHING_ELSE"), false);
});

test("an unrecognised role still lands somewhere instead of being bounced", () => {
  // Two guards that each exclude unknown roles send a legacy account into an
  // endless redirect between /dashboard and /payroll. Every role must have a
  // home, which is why this is "not accounts" rather than a list.
  for (const role of ["RECRUITER", "ADMIN", "LEGACY", "", undefined]) {
    assert.equal(canSeeRecruiting(role), true, `role ${String(role)} must have a home`);
    assert.equal(homePathFor(role), "/dashboard");
  }
  assert.equal(canSeeRecruiting("ACCOUNTS"), false);
  assert.equal(homePathFor("ACCOUNTS"), "/payroll");
});

test("every role resolves to a page, so no one can be locked out", () => {
  for (const role of ["ADMIN", "RECRUITER", "ACCOUNTS", "UNKNOWN", "", undefined]) {
    assert.ok(["/dashboard", "/payroll"].includes(homePathFor(role)));
  }
});

test("role validation refuses anything not on the list", () => {
  assert.equal(isRole("ADMIN"), true);
  assert.equal(isRole("admin"), false); // case matters; no silent coercion
  assert.equal(isRole("SUPERUSER"), false);
  assert.equal(isRole(null), false);
  assert.equal(isRole(123), false);
});
