"use server";

import { redirect } from "next/navigation";
import { isUpmEmail } from "@/lib/auth/qstar-session";
import { createSupabaseAuthProvider } from "@/lib/auth/supabase-auth-provider";

export type LoginActionState = {
  error?: string;
};

const NON_UPM_DOMAIN_ERROR = "Sila log masuk menggunakan e-mel rasmi UPM (@upm.edu.my).";
const INVALID_CREDENTIALS_ERROR = "E-mel atau kata laluan tidak sah.";
const MISSING_FIELDS_ERROR = "Sila masukkan e-mel dan kata laluan.";

export async function loginAction(
  _previousState: LoginActionState,
  formData: FormData
): Promise<LoginActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: MISSING_FIELDS_ERROR };
  }

  // Server-side re-validation: the login page also checks the domain
  // client-side before submitting, but that check runs in the
  // browser and must never be trusted on its own -- this action can be
  // invoked directly (e.g. with JavaScript disabled, or a crafted
  // request), so the domain is re-checked here before any auth call.
  if (!isUpmEmail(email)) {
    return { error: NON_UPM_DOMAIN_ERROR };
  }

  const authProvider = createSupabaseAuthProvider();
  const result = await authProvider.signInWithPassword(email, password);

  if (!result.ok) {
    return {
      error: result.reason === "invalid_domain" ? NON_UPM_DOMAIN_ERROR : INVALID_CREDENTIALS_ERROR,
    };
  }

  redirect("/dashboard");
}
