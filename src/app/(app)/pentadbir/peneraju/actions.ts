"use server";

// Server Actions for the per-Peneraju criteria access page (./page.tsx
// + ./access-form.tsx). Every action independently re-derives the
// session and re-checks the "pentadbir" role before touching data,
// same as src/app/(app)/pentadbir/criteria/actions.ts.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import type { QstarSession } from "@/lib/auth/qstar-session";
import {
  assignCriterion,
  createQstarUser,
  deactivateQstarUser,
  unassignCriterion,
  updatePenerajuInfo,
} from "@/lib/db/commands";

export type PenerajuActionState = { error?: string; success?: string };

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

// Creates a new Peneraju account by name + email in one step (the
// role is fixed to "peneraju" -- use the "Tambah peranan" control on
// /pentadbir/criteria if an existing account needs the role added
// instead).
export async function createPenerajuAction(
  _previousState: PenerajuActionState,
  formData: FormData,
): Promise<PenerajuActionState> {
  const session = await authorizePentadbir();

  const email = String(formData.get("email") ?? "").trim();
  const fullName = String(formData.get("fullName") ?? "").trim();
  const temporaryPassword = String(formData.get("temporaryPassword") ?? "");
  const homePtjId = String(formData.get("homePtjId") ?? "").trim() || null;

  if (!email || !fullName || !temporaryPassword) {
    return { error: "Sila lengkapkan emel, nama penuh dan kata laluan sementara." };
  }

  try {
    await createQstarUser({
      email,
      fullName,
      temporaryPassword,
      initialRole: "peneraju",
      homePtjId,
      actorUserId: session.qstarUserId,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal mencipta Peneraju." };
  }

  revalidatePath("/pentadbir/peneraju");
  return { success: "Peneraju berjaya dicipta." };
}

// Updates a Peneraju's name + home PTJ (email stays read-only -- it is tied
// to the auth-provider login). Bound with the target penerajuId.
export async function updatePenerajuAction(
  penerajuId: string,
  _previousState: PenerajuActionState,
  formData: FormData,
): Promise<PenerajuActionState> {
  const session = await authorizePentadbir();

  const fullName = String(formData.get("fullName") ?? "").trim();
  const homePtjId = String(formData.get("homePtjId") ?? "").trim() || null;

  if (!fullName) {
    return { error: "Sila lengkapkan nama penuh." };
  }

  try {
    await updatePenerajuInfo({
      userId: penerajuId,
      fullName,
      homePtjId,
      actorUserId: session.qstarUserId,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal mengemaskini Peneraju." };
  }

  revalidatePath("/pentadbir/peneraju");
  return { success: "Maklumat Peneraju berjaya dikemaskini." };
}

// "Remove" a Peneraju = deactivate the account (no hard delete, consistent
// with the append-only audit trail). Bound with the target penerajuId.
export async function removePenerajuAction(
  penerajuId: string,
  _previousState: PenerajuActionState,
  _formData: FormData,
): Promise<PenerajuActionState> {
  const session = await authorizePentadbir();

  try {
    await deactivateQstarUser({ userId: penerajuId, actorUserId: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal membuang Peneraju." };
  }

  revalidatePath("/pentadbir/peneraju");
  return { success: "Peneraju berjaya dibuang (dinyahaktifkan)." };
}

// Saves the full set of criteria a given Peneraju may see/submit in
// one submit: every criterion checked in the form is assigned, every
// criterion NOT checked (out of the full "allCriterionIds" universe
// the form was rendered with) is unassigned. Both underlying commands
// are idempotent, so re-saving an unchanged checklist is a no-op.
export async function saveAccessAction(
  penerajuId: string,
  _previousState: PenerajuActionState,
  formData: FormData,
): Promise<PenerajuActionState> {
  const session = await authorizePentadbir();

  const allCriterionIds = String(formData.get("allCriterionIds") ?? "")
    .split(",")
    .filter((id) => id.length > 0);
  const checkedIds = new Set(formData.getAll("criterionId").map(String));

  try {
    for (const criterionId of allCriterionIds) {
      if (checkedIds.has(criterionId)) {
        await assignCriterion({ criterionId, userId: penerajuId, assignedBy: session.qstarUserId });
      } else {
        await unassignCriterion({ criterionId, userId: penerajuId, actorUserId: session.qstarUserId });
      }
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menyimpan akses kriteria." };
  }

  revalidatePath("/pentadbir/peneraju");
  revalidatePath("/pentadbir/criteria");
  return { success: "Akses kriteria Peneraju berjaya disimpan." };
}
