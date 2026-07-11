"use server";

// Server Actions backing the Pentadbir setup page (./page.tsx +
// ./create-user-form.tsx). Every action independently re-derives the
// session and re-checks the "pentadbir" role (PRD 8.1 / this task's
// resolution #4: "menyembunyikan item menu sahaja tidak mencukupi" --
// hiding a menu item alone is not enough) before touching any data,
// exactly like src/app/(app)/peneraju/[criterionId]/actions.ts does.

import { redirect } from "next/navigation";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import type { QstarSession } from "@/lib/auth/qstar-session";
import {
  assignCriterion,
  assignPtjUser,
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

  return { success: "Pengguna berjaya dicipta." };
}

// Bound with the target userId (React/Next's documented pattern for
// passing extra arguments to a Server Action used as a plain <form
// action={...}>): deactivateUserAction.bind(null, userId) yields a
// (formData) => Promise<void> the form can call directly, no
// useActionState needed since there is nothing to report back beyond
// the page re-rendering with the user's new status.
export async function deactivateUserAction(userId: string): Promise<void> {
  const session = await authorizePentadbir();

  await deactivateQstarUser({ userId, actorUserId: session.qstarUserId });
}

export async function assignCriterionAction(criterionId: string, formData: FormData): Promise<void> {
  const session = await authorizePentadbir();

  const userId = String(formData.get(`peneraju-${criterionId}`) ?? "");
  if (!userId) {
    return;
  }

  await assignCriterion({ criterionId, userId, assignedBy: session.qstarUserId });
}

export async function assignPtjUserAction(
  cycleId: string,
  ptjId: string,
  formData: FormData
): Promise<void> {
  const session = await authorizePentadbir();

  const userId = String(formData.get(`ptj-user-${ptjId}`) ?? "");
  if (!userId) {
    return;
  }

  await assignPtjUser({ cycleId, ptjId, userId, assignedBy: session.qstarUserId });
}
