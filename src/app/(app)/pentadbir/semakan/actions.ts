"use server";

// Server Actions backing the Pentadbir Semakan page (./page.tsx) -- the
// review half of the old /pentadbir/review page (Phase C3, item 7c).
// Every action independently re-derives the session and re-checks the
// "pentadbir" role (PRD 8.1 / Task 6's resolution #4: "menyembunyikan
// item menu sahaja tidak mencukupi" -- hiding a menu item alone is not
// enough) before touching any data, same pattern as the sibling
// ../kelulusan/actions.ts. Publishing lives in C4 (Kelulusan), not here.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import type { QstarSession } from "@/lib/auth/qstar-session";
import { adminEditScore, approveCriterion, returnCriterion } from "@/lib/db/commands";

export type SemakanActionState = {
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
// pattern the Phase C review/publish actions established): each yields a
// (previousState, formData) => Promise<SemakanActionState> the
// ./action-form.tsx client wrapper drives via useActionState, so a
// thrown status-gate error is caught and surfaced as a Bahasa-Melayu
// message instead of crashing to Next.js's default error boundary.
export async function returnCriterionAction(
  cycleId: string,
  criterionId: string,
  _previousState: SemakanActionState,
  formData: FormData,
): Promise<SemakanActionState> {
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

  revalidatePath("/pentadbir/semakan");

  return { success: "Kriteria berjaya dipulangkan." };
}

// "Perakukan" is the per-criterion certify: it reuses approveCriterion
// (submitted -> approved). The final global "Luluskan Semua" + lock +
// publish is C4's job, not this page's.
export async function perakukanCriterionAction(
  cycleId: string,
  criterionId: string,
  _previousState: SemakanActionState,
  _formData: FormData,
): Promise<SemakanActionState> {
  const session = await authorizePentadbir();

  try {
    await approveCriterion({ cycleId, criterionId, actorUserId: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal memperakukan kriteria." };
  }

  revalidatePath("/pentadbir/semakan");

  return { success: "Kriteria berjaya diperakukan." };
}

export async function adminEditScoreAction(
  cycleId: string,
  criterionId: string,
  _previousState: SemakanActionState,
  formData: FormData,
): Promise<SemakanActionState> {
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

  revalidatePath("/pentadbir/semakan");

  return { success: "Markah berjaya disunting." };
}
