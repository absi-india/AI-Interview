import { test } from "node:test";
import assert from "node:assert/strict";
import { getRatingLabel, overallFromQuestionScores, NO_ANSWERS_LABEL } from "../../src/lib/scoring";

test("rating bands sit on their boundaries", () => {
  assert.equal(getRatingLabel(10), "Excellent");
  assert.equal(getRatingLabel(9), "Excellent");
  assert.equal(getRatingLabel(8.9), "Good");
  assert.equal(getRatingLabel(8), "Good");
  assert.equal(getRatingLabel(7.9), "Average");
  assert.equal(getRatingLabel(6), "Average");
  assert.equal(getRatingLabel(5.9), "Below Average");
  assert.equal(getRatingLabel(4), "Below Average");
  assert.equal(getRatingLabel(3.9), "Poor");
  assert.equal(getRatingLabel(0), "Poor");
});

test("a negative score cannot escape the lowest band", () => {
  assert.equal(getRatingLabel(-1), "Poor");
});

test("the overall score is the mean to one decimal", () => {
  const r = overallFromQuestionScores([8, 7, 9]);
  assert.equal(r.overallScore, 8);
  assert.equal(r.counted, 3);
  assert.equal(r.overallRating, "Good");
});

test("rounding is to one decimal, not to an integer", () => {
  assert.equal(overallFromQuestionScores([7, 8]).overallScore, 7.5);
  assert.equal(overallFromQuestionScores([1, 2, 2]).overallScore, 1.7);
});

test("unanswered questions are left out of the mean rather than counted as zero", () => {
  // A recording that failed to upload must not drag a good interview down.
  const r = overallFromQuestionScores([8, null, undefined, 8]);
  assert.equal(r.overallScore, 8);
  assert.equal(r.counted, 2);
});

test("an interview with nothing scored reads as no answers, not as a zero", () => {
  const r = overallFromQuestionScores([null, undefined]);
  assert.equal(r.overallScore, 0);
  assert.equal(r.counted, 0);
  assert.equal(r.overallRating, NO_ANSWERS_LABEL);
  assert.notEqual(r.overallRating, "Poor"); // a real distinction for a recruiter
});

test("an empty interview does not divide by zero", () => {
  assert.equal(overallFromQuestionScores([]).overallScore, 0);
});

test("NaN and Infinity from a malformed model response are discarded", () => {
  const r = overallFromQuestionScores([8, NaN, Infinity, 6]);
  assert.equal(r.counted, 2);
  assert.equal(r.overallScore, 7);
});
