import { auth } from "@/auth";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildInviteLink, sendInterviewInvite } from "@/lib/mailer";
import { parseRetention } from "@/lib/recordingRetention";
import { setRecordingRetention } from "@/lib/recordingRetentionStore";

const VALIDITY_UNIT_MS: Record<string, number> = {
  minutes: 60 * 1000,
  hours: 60 * 60 * 1000,
  days: 24 * 60 * 60 * 1000,
};

function resolveInviteValidity(body: unknown) {
  const data = body as { inviteValidityAmount?: unknown; inviteValidityUnit?: unknown };
  const unit = typeof data.inviteValidityUnit === "string" ? data.inviteValidityUnit : "days";
  const unitMs = VALIDITY_UNIT_MS[unit] ?? VALIDITY_UNIT_MS.days;
  const rawAmount = Number(data.inviteValidityAmount ?? 7);
  const amount = Number.isFinite(rawAmount) ? Math.floor(rawAmount) : 7;
  const safeAmount = Math.max(1, Math.min(amount, unit === "days" ? 30 : unit === "hours" ? 720 : 43200));
  const normalizedUnit = unit === "minutes" || unit === "hours" || unit === "days" ? unit : "days";
  const singularUnit = normalizedUnit.slice(0, -1);
  const label = `${safeAmount} ${safeAmount === 1 ? singularUnit : normalizedUnit}`;

  return {
    expiresAt: new Date(Date.now() + safeAmount * unitMs),
    label,
  };
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { id } = await params;
    const test = await prisma.test.findUnique({
      where: { id },
      include: { candidate: true, questions: true, recruiter: { select: { name: true, email: true } } },
    });

    if (!test) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (session.user.role !== "ADMIN" && test.recruiterId !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (!["QUESTIONS_PENDING", "INVITED"].includes(test.status)) {
      return NextResponse.json({ error: "Test is not in an inviteable state" }, { status: 400 });
    }

    const body = await req.json();
    const { edits } = body as { edits: Record<string, string> };

    // Checked before anything is saved, so a bad value changes nothing. An
    // older page that does not send it leaves the current choice alone.
    const { recordingRetentionAmount, recordingRetentionUnit } = body as {
      recordingRetentionAmount?: unknown;
      recordingRetentionUnit?: unknown;
    };
    const retention =
      recordingRetentionAmount === undefined && recordingRetentionUnit === undefined
        ? null
        : parseRetention(recordingRetentionAmount, recordingRetentionUnit);
    if (retention && !retention.ok) {
      return NextResponse.json({ error: retention.error }, { status: 400 });
    }
    if (retention) await setRecordingRetention(id, retention.value);

    // Save any edited question text
    await Promise.all(
      Object.entries(edits ?? {}).map(([questionId, newText]) => {
        const original = test.questions.find((q) => q.id === questionId);
        if (!original || original.questionText === newText) return Promise.resolve();
        return prisma.question.update({
          where: { id: questionId },
          data: { questionText: newText, isModified: true },
        });
      })
    );

    const { expiresAt, label: inviteValidityLabel } = resolveInviteValidity(body);
    const inviteLink = buildInviteLink(test.inviteToken, req.nextUrl.origin);

    // Keep status in sync with invitation attempts and allow re-sending from review page.
    await prisma.test.update({
      where: { id },
      data: { status: "INVITED", inviteExpiresAt: expiresAt },
    });

    try {
      await sendInterviewInvite(
        test.candidate.name,
        test.candidate.email,
        test.jobTitle,
        test.inviteToken,
        inviteValidityLabel,
        test.recruiter.name,
        test.recruiter.email,
        req.nextUrl.origin,
      );
      return NextResponse.json({ ok: true, inviteLink });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to send invite";
      return NextResponse.json(
        {
          error: `${message} You can still copy and share the invite link manually.`,
          inviteLink,
        },
        { status: 502 },
      );
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to send invite";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
