"use server";

// Server Actions backing the Pentadbir Kelulusan dan Pengesahan page
// (./page.tsx) -- the publish half carved out of the old
// /pentadbir/review page (Phase C4, item 7d). Every action
// independently re-derives the session and re-checks the "pentadbir"
// role (PRD 8.1 / Task 6's resolution #4: "menyembunyikan item menu
// sahaja tidak mencukupi" -- hiding a menu item alone is not enough)
// before touching any data.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import type { QstarSession } from "@/lib/auth/qstar-session";
import {
  approveAllSubmittedCriteria,
  generateCycleOutputs,
  publishCycle,
} from "@/lib/db/commands";

export type KelulusanActionState = {
  error?: string;
  success?: string;
};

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

// "Luluskan Semua": bulk-approves every still-'submitted' criterion. The
// separate Terbitkan step then locks + publishes. Reports how many were
// approved (0 is a valid, non-error outcome -- nothing was pending).
export async function approveAllAction(
  cycleId: string,
  _previousState: KelulusanActionState,
  _formData: FormData,
): Promise<KelulusanActionState> {
  const session = await authorizePentadbir();

  let approvedCount: number;
  try {
    ({ approvedCount } = await approveAllSubmittedCriteria({ cycleId, actorUserId: session.qstarUserId }));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal meluluskan semua kriteria." };
  }

  revalidatePath("/pentadbir/kelulusan");

  return {
    success:
      approvedCount === 0
        ? "Tiada kriteria berstatus 'Dihantar' untuk diluluskan."
        : `${approvedCount} kriteria berjaya diluluskan.`,
  };
}

// Terbitkan: publishCycle (gates on canPublishCycle -- every criterion
// approved/locked -- and throws a Bahasa-Melayu rejection otherwise),
// then generateCycleOutputs against the SAME snapshotId (one snapshot ID
// drives Excel/PDF/dashboard). Both inside the try so either failure
// surfaces as this action's message. Same body as the old /review page's
// publish action.
export async function publishCycleAction(
  cycleId: string,
  _previousState: KelulusanActionState,
  _formData: FormData,
): Promise<KelulusanActionState> {
  const session = await authorizePentadbir();

  try {
    const { snapshotId } = await publishCycle({ cycleId, actorUserId: session.qstarUserId });
    await generateCycleOutputs({ snapshotId, actorUserId: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menerbitkan sesi penilaian." };
  }

  // Publishing changes what this page shows (a new snapshot, FORMAT
  // display, download links) AND what the global/PTJ dashboards show, so
  // revalidate all three -- nobody needs a manual reload to see the
  // just-published result.
  revalidatePath("/pentadbir/kelulusan");
  revalidatePath("/dashboard");
  revalidatePath("/ptj");

  return { success: "Sesi penilaian berjaya diterbitkan." };
}
