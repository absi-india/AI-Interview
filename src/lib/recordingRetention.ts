/**
 * How long interview recordings are kept, as a recruiter chooses it.
 *
 * The rules live here, apart from storage, so they can be tested without a
 * database. A month counts as thirty days, which is also the ceiling: these
 * recordings are stored as blobs in the database, and an unbounded choice
 * would let that grow without limit.
 */

export const RETENTION_UNITS = ["days", "months"] as const;
export type RetentionUnit = (typeof RETENTION_UNITS)[number];

export const DAYS_PER_MONTH = 30;
export const MIN_RETENTION_DAYS = 1;
export const MAX_RETENTION_DAYS = DAYS_PER_MONTH;
/** What applies to a recruiter who has never chosen. Unchanged from before the setting existed. */
export const DEFAULT_RETENTION_DAYS = 7;

export type RecordingRetention = { amount: number; unit: RetentionUnit; days: number };

export const DEFAULT_RETENTION: RecordingRetention = {
  amount: DEFAULT_RETENTION_DAYS,
  unit: "days",
  days: DEFAULT_RETENTION_DAYS,
};

export function isRetentionUnit(value: unknown): value is RetentionUnit {
  return typeof value === "string" && (RETENTION_UNITS as readonly string[]).includes(value);
}

/** The largest number that can be typed for a unit without going past the ceiling. */
export function maxAmountFor(unit: RetentionUnit): number {
  return unit === "months" ? MAX_RETENTION_DAYS / DAYS_PER_MONTH : MAX_RETENTION_DAYS;
}

/** Turn what was typed into a retention, or say what is wrong with it. */
export function parseRetention(
  amount: unknown,
  unit: unknown,
): { ok: true; value: RecordingRetention } | { ok: false; error: string } {
  if (!isRetentionUnit(unit)) return { ok: false, error: "Choose days or months." };

  const n = typeof amount === "string" ? Number(amount.trim()) : amount;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1) {
    return { ok: false, error: "Enter a whole number of 1 or more." };
  }

  const max = maxAmountFor(unit);
  if (n > max) {
    return {
      ok: false,
      error: `Recordings can be kept for at most 1 month (${MAX_RETENTION_DAYS} days), so enter ${max} ${unit} or fewer.`,
    };
  }

  const days = unit === "months" ? n * DAYS_PER_MONTH : n;
  return { ok: true, value: { amount: n, unit, days } };
}

export function describeRetention(r: Pick<RecordingRetention, "amount" | "unit">): string {
  const word = r.unit === "months" ? "month" : "day";
  return `${r.amount} ${word}${r.amount === 1 ? "" : "s"}`;
}
