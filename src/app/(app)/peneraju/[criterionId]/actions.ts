"use server";

// Server Actions backing the Peneraju criterion detail page
// (./page.tsx + ./criterion-form.tsx). Every action independently
// re-derives the session and re-checks both the "peneraju" role and
// the specific criterionId assignment (PRD 8.1 / this task's
// resolution #4: "menyembunyikan item menu sahaja tidak mencukupi" --
// hiding a menu item alone is not enough) before touching any data,
// exactly like the page itself does for rendering. Client-side state
// (src/components/score-table.tsx, criterion-form.tsx) is a UX
// convenience only and must never be trusted on its own.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import type { QstarSession } from "@/lib/auth/qstar-session";
import { getActiveCycle, getActivePtjs, getCriterionDetail } from "@/lib/db/queries";
import { saveCriterionDraft, submitCriterion, saveCriterionEvidence } from "@/lib/db/commands";
import { validateScoreValue } from "@/lib/domain/score-validation";

export type CriterionActionState = {
  error?: string;
  success?: string;
};

// Note: a "use server" module may only export async functions (plus
// type-only exports, which are erased at compile time) -- the shared
// initial state value lives in criterion-form.tsx instead.

async function authorizeCriterionAccess(
  criterionId: string
): Promise<{ session: QstarSession; cycleId: string }> {
  const session = await getQstarSession();

  if (!session) {
    redirect("/login");
  }

  if (!session.roles.includes("peneraju") || !session.criterionIds.includes(criterionId)) {
    redirect("/peneraju");
  }

  const activeCycle = await getActiveCycle();
  if (!activeCycle) {
    redirect("/peneraju");
  }

  return { session, cycleId: activeCycle.id };
}

export async function saveDraftAction(
  criterionId: string,
  _previousState: CriterionActionState,
  formData: FormData
): Promise<CriterionActionState> {
  const { session, cycleId } = await authorizeCriterionAccess(criterionId);

  const criterion = await getCriterionDetail(cycleId, criterionId);
  if (!criterion) {
    redirect("/peneraju");
  }

  const ptjs = await getActivePtjs();
  const scores: { ptjId: string; score: number }[] = [];

  for (const ptj of ptjs) {
    const rawValue = String(formData.get(`score-${ptj.id}`) ?? "");
    const error = validateScoreValue(rawValue, criterion.maxScore);

    if (error) {
      return { error: `${ptj.name}: ${error}` };
    }

    scores.push({ ptjId: ptj.id, score: Number(rawValue) });
  }

  try {
    await saveCriterionDraft({
      cycleId,
      criterionId,
      actorUserId: session.qstarUserId,
      scores,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menyimpan draf." };
  }

  revalidatePath(`/peneraju/${criterionId}`);
  revalidatePath("/peneraju");

  return { success: "Draf berjaya disimpan." };
}

export async function submitCriterionAction(
  criterionId: string,
  _previousState: CriterionActionState,
  _formData: FormData
): Promise<CriterionActionState> {
  const { session, cycleId } = await authorizeCriterionAccess(criterionId);

  try {
    await submitCriterion({ cycleId, criterionId, actorUserId: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menghantar kriteria." };
  }

  revalidatePath(`/peneraju/${criterionId}`);
  revalidatePath("/peneraju");

  return { success: "Kriteria berjaya dihantar untuk semakan." };
}

export async function uploadEvidenceAction(
  criterionId: string,
  _previousState: CriterionActionState,
  formData: FormData
): Promise<CriterionActionState> {
  const { session, cycleId } = await authorizeCriterionAccess(criterionId);

  const file = formData.get("evidence");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Sila pilih fail bukti untuk dimuat naik." };
  }

  const bytes = await file.arrayBuffer();

  try {
    await saveCriterionEvidence({
      cycleId,
      criterionId,
      uploadedByUserId: session.qstarUserId,
      originalName: file.name,
      contentType: file.type || "application/octet-stream",
      bytes,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal memuat naik fail bukti." };
  }

  revalidatePath(`/peneraju/${criterionId}`);

  return { success: "Fail bukti berjaya dimuat naik." };
}
