import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_RETENTION,
  isRetentionUnit,
  parseRetention,
  type RecordingRetention,
} from "@/lib/recordingRetention";

let ensured = false;

/**
 * Each interview's recording retention, chosen by the recruiter while
 * preparing its questions. An interview with no row keeps the default.
 *
 * The table is created on first use rather than by a migration, the way
 * StoredFile is. Production migrations are run by hand, separately from the
 * deploy; a new column on Test would break every query of that table for as
 * long as the two were out of step.
 */
async function ensureTestSettingTable() {
  if (ensured) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "TestSetting" (
      "testId" TEXT NOT NULL PRIMARY KEY,
      "recordingRetentionAmount" INTEGER NOT NULL,
      "recordingRetentionUnit" TEXT NOT NULL,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  ensured = true;
}

type Row = { testId: string; recordingRetentionAmount: number | bigint; recordingRetentionUnit: string };

/** A stored row read back through the same rules, so a bad row falls back to the default. */
function fromRow(row: Row | undefined): RecordingRetention {
  if (!row || !isRetentionUnit(row.recordingRetentionUnit)) return DEFAULT_RETENTION;
  const parsed = parseRetention(Number(row.recordingRetentionAmount), row.recordingRetentionUnit);
  return parsed.ok ? parsed.value : DEFAULT_RETENTION;
}

export async function getRecordingRetention(testId: string): Promise<RecordingRetention> {
  await ensureTestSettingTable();
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT "testId", "recordingRetentionAmount", "recordingRetentionUnit"
    FROM "TestSetting" WHERE "testId" = ${testId}
  `;
  return fromRow(rows[0]);
}

export async function setRecordingRetention(testId: string, retention: RecordingRetention) {
  await ensureTestSettingTable();
  await prisma.$executeRaw`
    INSERT INTO "TestSetting" ("testId", "recordingRetentionAmount", "recordingRetentionUnit", "updatedAt")
    VALUES (${testId}, ${retention.amount}, ${retention.unit}, CURRENT_TIMESTAMP)
    ON CONFLICT("testId") DO UPDATE SET
      "recordingRetentionAmount" = excluded."recordingRetentionAmount",
      "recordingRetentionUnit" = excluded."recordingRetentionUnit",
      "updatedAt" = CURRENT_TIMESTAMP
  `;
}

/** Retention in days for each of these interviews, the default for any without a choice. */
export async function getRetentionDaysFor(testIds: string[]): Promise<Map<string, number>> {
  const result = new Map(testIds.map((id) => [id, DEFAULT_RETENTION.days]));
  if (testIds.length === 0) return result;

  await ensureTestSettingTable();
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT "testId", "recordingRetentionAmount", "recordingRetentionUnit"
    FROM "TestSetting" WHERE "testId" IN (${Prisma.join(testIds)})
  `;
  for (const row of rows) result.set(row.testId, fromRow(row).days);
  return result;
}
