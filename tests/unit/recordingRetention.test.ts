import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_RETENTION_DAYS,
  describeRetention,
  maxAmountFor,
  parseRetention,
} from "../../src/lib/recordingRetention";

test("days and months are turned into days, a month counting as thirty", () => {
  assert.deepEqual(parseRetention(10, "days"), { ok: true, value: { amount: 10, unit: "days", days: 10 } });
  assert.deepEqual(parseRetention("1", "months"), { ok: true, value: { amount: 1, unit: "months", days: 30 } });
  assert.deepEqual(parseRetention(" 30 ", "days"), { ok: true, value: { amount: 30, unit: "days", days: 30 } });
});

test("nothing longer than one month is accepted", () => {
  assert.equal(parseRetention(31, "days").ok, false);
  assert.equal(parseRetention(2, "months").ok, false);
  assert.equal(maxAmountFor("days"), 30);
  assert.equal(maxAmountFor("months"), 1);
});

test("only whole numbers of one or more, in a known unit, are accepted", () => {
  for (const amount of [0, -3, 1.5, "", "abc", null, undefined, Number.NaN]) {
    assert.equal(parseRetention(amount, "days").ok, false, `amount ${String(amount)}`);
  }
  assert.equal(parseRetention(5, "weeks").ok, false);
  assert.equal(parseRetention(5, undefined).ok, false);
});

test("without a choice, recordings are kept for the full month", () => {
  assert.equal(DEFAULT_RETENTION_DAYS, 30);
});

test("a retention reads naturally", () => {
  assert.equal(describeRetention({ amount: 1, unit: "months" }), "1 month");
  assert.equal(describeRetention({ amount: 1, unit: "days" }), "1 day");
  assert.equal(describeRetention({ amount: 14, unit: "days" }), "14 days");
});
