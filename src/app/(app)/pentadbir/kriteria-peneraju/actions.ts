"use server";

// Server Actions backing the Pentadbir "Set Kriteria dan Peneraju" page
// (Phase C1, item 7a). Every action independently re-derives the session
// and re-checks the "pentadbir" role before touching any data, exactly
// like src/app/(app)/pentadbir/criteria/actions.ts does.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import type { QstarSession } from "@/lib/auth/qstar-session";
import {
  assignCriterion,
  createCriterion,
  deleteCriterion,
  setCriterionActive,
  unassignCriterion,
  updateCriterion,
} from "@/lib/db/commands";

export type KriteriaPenerajuActionState = {
  error?: string;
  success?: string;
};

const PAGE_PATH = "/pentadbir/kriteria-peneraju";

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

function isComponentCode(value: string): value is "A" | "B" | "C" {
  return value === "A" || value === "B" || value === "C";
}

export async function createCriterionAction(
  cycleId: string,
  componentCode: "A" | "B" | "C",
  _previousState: KriteriaPenerajuActionState,
  formData: FormData
): Promise<KriteriaPenerajuActionState> {
  const session = await authorizePentadbir();

  const code = String(formData.get("code") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const penerajuCode = String(formData.get("penerajuCode") ?? "").trim();
  const maxScoreRaw = String(formData.get("maxScore") ?? "").trim();
  const maxScore = Number(maxScoreRaw);

  if (!code || !name) {
    return { error: "Sila lengkapkan kod dan nama kriteria." };
  }
  if (!Number.isFinite(maxScore) || maxScore <= 0) {
    return { error: "Sila masukkan markah maksimum yang sah." };
  }

  try {
    await createCriterion({
      cycleId,
      componentCode,
      code,
      name,
      description: description || null,
      maxScore,
      sortOrder: 0,
      penerajuCode: penerajuCode || null,
      actorUserId: session.qstarUserId,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal mencipta kriteria." };
  }

  revalidatePath(PAGE_PATH);

  return { success: "Kriteria berjaya dicipta (draf). Aktifkan untuk menyebarkannya." };
}

export async function updateCriterionAction(
  criterionId: string,
  _previousState: KriteriaPenerajuActionState,
  formData: FormData
): Promise<KriteriaPenerajuActionState> {
  const session = await authorizePentadbir();

  const componentCodeRaw = String(formData.get("componentCode") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const penerajuCode = String(formData.get("penerajuCode") ?? "").trim();
  const sortOrderRaw = String(formData.get("sortOrder") ?? "0");
  const maxScoreRaw = String(formData.get("maxScore") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const maxScore = Number(maxScoreRaw);
  const sortOrder = Number(sortOrderRaw) || 0;

  if (!isComponentCode(componentCodeRaw)) {
    return { error: "Komponen tidak sah." };
  }
  if (!name) {
    return { error: "Sila lengkapkan nama kriteria." };
  }
  if (!Number.isFinite(maxScore) || maxScore <= 0) {
    return { error: "Sila masukkan markah maksimum yang sah." };
  }
  if (!reason) {
    return { error: "Sila nyatakan sebab perubahan." };
  }

  try {
    await updateCriterion({
      criterionId,
      name,
      description: description || null,
      componentCode: componentCodeRaw,
      maxScore,
      sortOrder,
      penerajuCode: penerajuCode || null,
      reason,
      actorUserId: session.qstarUserId,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal mengemaskini kriteria." };
  }

  revalidatePath(PAGE_PATH);

  return { success: "Kriteria berjaya dikemaskini." };
}

export async function deleteCriterionAction(
  criterionId: string,
  _previousState: KriteriaPenerajuActionState,
  _formData: FormData
): Promise<KriteriaPenerajuActionState> {
  const session = await authorizePentadbir();

  try {
    await deleteCriterion({ criterionId, actorUserId: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal memadam kriteria." };
  }

  revalidatePath(PAGE_PATH);

  return { success: "Kriteria berjaya dipadam." };
}

export async function setCriterionActiveAction(
  criterionId: string,
  active: boolean,
  _previousState: KriteriaPenerajuActionState,
  _formData: FormData
): Promise<KriteriaPenerajuActionState> {
  const session = await authorizePentadbir();

  try {
    await setCriterionActive({ criterionId, active, actorUserId: session.qstarUserId });
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : active
            ? "Gagal mengaktifkan kriteria."
            : "Gagal menyahaktifkan kriteria.",
    };
  }

  revalidatePath(PAGE_PATH);

  return { success: active ? "Kriteria berjaya diaktifkan." : "Kriteria berjaya dinyahaktifkan." };
}

export async function assignCriterionOwnerAction(
  criterionId: string,
  _previousState: KriteriaPenerajuActionState,
  formData: FormData
): Promise<KriteriaPenerajuActionState> {
  const session = await authorizePentadbir();

  const userId = String(formData.get(`peneraju-${criterionId}`) ?? "");
  if (!userId) {
    return { error: "Sila pilih Peneraju untuk ditugaskan." };
  }

  try {
    await assignCriterion({ criterionId, userId, assignedBy: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menugaskan Peneraju." };
  }

  revalidatePath(PAGE_PATH);

  return { success: "Peneraju berjaya ditugaskan." };
}

export async function unassignCriterionOwnerAction(
  criterionId: string,
  userId: string,
  _previousState: KriteriaPenerajuActionState,
  _formData: FormData
): Promise<KriteriaPenerajuActionState> {
  const session = await authorizePentadbir();

  try {
    await unassignCriterion({ criterionId, userId, actorUserId: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal membuang tugasan Peneraju." };
  }

  revalidatePath(PAGE_PATH);

  return { success: "Tugasan Peneraju berjaya dibuang." };
}
