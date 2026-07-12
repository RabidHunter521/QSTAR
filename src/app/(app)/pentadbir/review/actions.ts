"use server";

// Server Actions backing the Pentadbir review page (./page.tsx). Every
// action independently re-derives the session and re-checks the
// "pentadbir" role (PRD 8.1 / Task 6's resolution #4: "menyembunyikan
// item menu sahaja tidak mencukupi" -- hiding a menu item alone is not
// enough) before touching any data, same pattern as
// ../criteria/actions.ts.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import type { QstarSession } from "@/lib/auth/qstar-session";
import {
  adminEditScore,
  approveCriterion,
  generateCycleOutputs,
  publishCycle,
  returnCriterion,
} from "@/lib/db/commands";

export type ReviewActionState = {
  error?: string;
  success?: string;
};

// Note: a "use server" module may only export async functions (plus
// type-only exports, which are erased at compile time).

async function authorizePentadbir(): Promise<QstarSession> {
  const session = await getQstarSession();

  if (!session) {
    redirect("/login");
  }

  if (!session.roles.includes("pentadbir")) {
    redirect("/dashboard");
  }

  return session;
}

// Bound with the target cycleId/criterionId (same .bind(null, ...)
// pattern ../criteria/actions.ts established): returnCriterionAction.
// bind(null, cycleId, criterionId) yields a
// (previousState, formData) => Promise<ReviewActionState> the
// ./action-form.tsx client wrapper drives via useActionState, so a
// thrown error (e.g. returnCriterion's "only 'submitted' may be
// returned" guard) is caught and surfaced as a Malay-language message
// instead of crashing to Next.js's default error boundary.
export async function returnCriterionAction(
  cycleId: string,
  criterionId: string,
  _previousState: ReviewActionState,
  formData: FormData,
): Promise<ReviewActionState> {
  const session = await authorizePentadbir();

  const reason = String(formData.get("reason") ?? "").trim();
  if (!reason) {
    return { error: "Sila nyatakan sebab pemulangan." };
  }

  try {
    await returnCriterion({ cycleId, criterionId, actorUserId: session.qstarUserId, reason });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal memulangkan kriteria." };
  }

  revalidatePath("/pentadbir/review");

  return { success: "Kriteria berjaya dipulangkan." };
}

export async function approveCriterionAction(
  cycleId: string,
  criterionId: string,
  _previousState: ReviewActionState,
  _formData: FormData,
): Promise<ReviewActionState> {
  const session = await authorizePentadbir();

  try {
    await approveCriterion({ cycleId, criterionId, actorUserId: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal meluluskan kriteria." };
  }

  revalidatePath("/pentadbir/review");

  return { success: "Kriteria berjaya diluluskan." };
}

export async function adminEditScoreAction(
  cycleId: string,
  criterionId: string,
  _previousState: ReviewActionState,
  formData: FormData,
): Promise<ReviewActionState> {
  const session = await authorizePentadbir();

  const ptjId = String(formData.get("ptjId") ?? "");
  const newScoreRaw = String(formData.get("newScore") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();

  if (!ptjId) {
    return { error: "Sila pilih PTJ." };
  }

  const newScore = Number(newScoreRaw);
  if (newScoreRaw.trim() === "" || Number.isNaN(newScore)) {
    return { error: "Sila masukkan markah yang sah." };
  }

  if (!reason) {
    return { error: "Sila nyatakan sebab penyuntingan." };
  }

  try {
    await adminEditScore({
      cycleId,
      criterionId,
      ptjId,
      actorUserId: session.qstarUserId,
      newScore,
      reason,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menyunting markah." };
  }

  revalidatePath("/pentadbir/review");

  return { success: "Markah berjaya disunting." };
}

// Terbitkan: calls Task 7's publishCycle (gates on canPublishCycle, and
// throws a Bahasa-Melayu rejection reason if not every criterion is
// approved/locked), then, only on success, this task's
// generateCycleOutputs against the SAME snapshotId (acceptance
// criterion 8: one snapshot ID drives Excel/PDF/dashboard). Both calls
// are inside the try block so either failure surfaces as this action's
// error message rather than crashing to the default error boundary.
export async function publishCycleAction(
  cycleId: string,
  _previousState: ReviewActionState,
  _formData: FormData,
): Promise<ReviewActionState> {
  const session = await authorizePentadbir();

  try {
    const { snapshotId } = await publishCycle({ cycleId, actorUserId: session.qstarUserId });
    await generateCycleOutputs({ snapshotId, actorUserId: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menerbitkan sesi penilaian." };
  }

  // Publishing changes what the review page shows (a new snapshot,
  // download links) AND what the global/PTJ dashboards show (a cycle
  // that was previously hidden/empty becomes visible) -- revalidate all
  // three so nobody needs a manual reload to see the just-published
  // result.
  revalidatePath("/pentadbir/review");
  revalidatePath("/dashboard");
  revalidatePath("/ptj");

  return { success: "Sesi penilaian berjaya diterbitkan." };
}
