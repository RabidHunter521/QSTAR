"use server";

// Server Actions backing the Pentadbir setup page (./page.tsx +
// ./create-user-form.tsx). Every action independently re-derives the
// session and re-checks the "pentadbir" role (PRD 8.1 / this task's
// resolution #4: "menyembunyikan item menu sahaja tidak mencukupi" --
// hiding a menu item alone is not enough) before touching any data,
// exactly like src/app/(app)/peneraju/[criterionId]/actions.ts does.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import type { QstarSession } from "@/lib/auth/qstar-session";
import {
  assignCriterion,
  assignPtjUser,
  assignRole,
  createQstarUser,
  deactivateQstarUser,
} from "@/lib/db/commands";

export type PentadbirActionState = {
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

export async function createUserAction(
  _previousState: PentadbirActionState,
  formData: FormData
): Promise<PentadbirActionState> {
  const session = await authorizePentadbir();

  const email = String(formData.get("email") ?? "").trim();
  const fullName = String(formData.get("fullName") ?? "").trim();
  const temporaryPassword = String(formData.get("temporaryPassword") ?? "");
  const initialRole = String(formData.get("initialRole") ?? "");

  if (!email || !fullName || !temporaryPassword) {
    return { error: "Sila lengkapkan emel, nama penuh dan kata laluan sementara." };
  }

  if (initialRole !== "pentadbir" && initialRole !== "peneraju" && initialRole !== "ptj") {
    return { error: "Sila pilih peranan awal yang sah." };
  }

  try {
    await createQstarUser({
      email,
      fullName,
      temporaryPassword,
      initialRole,
      actorUserId: session.qstarUserId,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal mencipta pengguna." };
  }

  // Without this, the page's Server Component keeps its stale pre-mutation
  // data (Peneraju/PTJ dropdowns wouldn't list the just-created user) until
  // the next unrelated navigation -- caught live against a real database,
  // where "Pengguna berjaya dicipta." showed but the user list didn't
  // update until a manual reload.
  revalidatePath("/pentadbir/criteria");

  return { success: "Pengguna berjaya dicipta." };
}

// Bound with the target userId (same .bind(null, ...) pattern
// src/app/(app)/peneraju/[criterionId]/actions.ts already established
// for saveDraftAction/submitCriterionAction/uploadEvidenceAction):
// deactivateUserAction.bind(null, userId) yields a
// (previousState, formData) => Promise<PentadbirActionState> the
// ./action-form.tsx client wrapper drives via useActionState -- fix
// round 1 replaced the earlier plain <form action={...}> (which
// returned void and let any thrown error crash to Next.js's default
// error boundary) with this, so an error is caught and surfaced as a
// Malay-language message next to the control that triggered it,
// exactly like createUserAction already does. authorizePentadbir()'s
// own redirect() calls are deliberately left outside the try block,
// since redirect() works by throwing a special control-flow exception
// that must not be caught here.
export async function deactivateUserAction(
  userId: string,
  _previousState: PentadbirActionState,
  _formData: FormData
): Promise<PentadbirActionState> {
  const session = await authorizePentadbir();

  try {
    await deactivateQstarUser({ userId, actorUserId: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menyahaktifkan pengguna." };
  }

  revalidatePath("/pentadbir/criteria");

  return { success: "Pengguna berjaya dinyahaktifkan." };
}

// Grants an ADDITIONAL role to an existing user (PRD section 5: a user
// may hold more than one role). Bound with the target userId. The
// underlying assignRole command is idempotent (unique (user_id, role),
// on conflict do nothing), so re-granting a held role is a harmless
// no-op. The page only offers roles the user does not already hold.
export async function assignRoleAction(
  userId: string,
  _previousState: PentadbirActionState,
  formData: FormData
): Promise<PentadbirActionState> {
  const session = await authorizePentadbir();

  const role = String(formData.get(`role-${userId}`) ?? "");
  if (role !== "pentadbir" && role !== "peneraju" && role !== "ptj") {
    return { error: "Sila pilih peranan yang sah." };
  }

  try {
    await assignRole({ userId, role, actorUserId: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menambah peranan." };
  }

  revalidatePath("/pentadbir/criteria");

  return { success: "Peranan berjaya ditambah." };
}

export async function assignCriterionAction(
  criterionId: string,
  _previousState: PentadbirActionState,
  formData: FormData
): Promise<PentadbirActionState> {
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

  revalidatePath("/pentadbir/criteria");

  return { success: "Peneraju berjaya ditugaskan." };
}

export async function assignPtjUserAction(
  cycleId: string,
  ptjId: string,
  _previousState: PentadbirActionState,
  formData: FormData
): Promise<PentadbirActionState> {
  const session = await authorizePentadbir();

  const userId = String(formData.get(`ptj-user-${ptjId}`) ?? "");
  if (!userId) {
    return { error: "Sila pilih pengguna untuk ditugaskan." };
  }

  try {
    await assignPtjUser({ cycleId, ptjId, userId, assignedBy: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menugaskan pengguna PTJ." };
  }

  revalidatePath("/pentadbir/criteria");

  return { success: "Pengguna PTJ berjaya ditugaskan." };
}
