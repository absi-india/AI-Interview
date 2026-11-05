/**
 * How an interview's questions become one score and one label.
 *
 * Kept apart from rateTest, which reads the database and calls the model, so
 * the arithmetic a hiring decision rests on can be checked on its own. It was
 * previously inline inside that async function and could not be tested at all.
 */

/** Lower bound of each band, highest first. Scores run 0–10. */
const RATING_LABELS: Array<[number, string]> = [
  [9, "Excellent"],
  [8, "Good"],
  [6, "Average"],
  [4, "Below Average"],
  [0, "Poor"],
];

/** Shown when every question was left unanswered — distinct from scoring 0. */
export const NO_ANSWERS_LABEL = "No Answers";

export function getRatingLabel(score: number): string {
  for (const [threshold, label] of RATING_LABELS) {
    if (score >= threshold) return label;
  }
  return "Poor";
}

export interface OverallResult {
  /** Mean of the answered questions, to one decimal place. */
  overallScore: number;
  overallRating: string;
  /** How many questions carried a score; 0 means nothing was answered. */
  counted: number;
}

/**
 * The overall score for an interview.
 *
 * Only questions that were actually scored count. Treating an unanswered
 * question as a zero would quietly punish a candidate for a recording that
 * failed to upload, so they are left out of the mean, and an interview with
 * nothing scored is reported as having no answers rather than as a zero.
 */
export function overallFromQuestionScores(scores: (number | null | undefined)[]): OverallResult {
  const counted = scores.filter((s): s is number => typeof s === "number" && Number.isFinite(s));

  if (counted.length === 0) {
    return { overallScore: 0, overallRating: NO_ANSWERS_LABEL, counted: 0 };
  }

  const mean = counted.reduce((a, b) => a + b, 0) / counted.length;
  const overallScore = Math.round(mean * 10) / 10;
  return { overallScore, overallRating: getRatingLabel(overallScore), counted: counted.length };
}
