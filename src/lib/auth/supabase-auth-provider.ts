import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { AuthProvider, AuthUser, SignInResult } from "./auth-provider";
import { isUpmEmail } from "./qstar-session";

function getSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set to use the Supabase auth provider."
    );
  }

  return { url, anonKey };
}

// Service-role env accessor for admin-only operations (account
// provisioning). Mirrors src/lib/storage/supabase-evidence-storage.ts's
// getSupabaseEnv(): SUPABASE_SERVICE_ROLE_KEY is the same env var
// introduced by Task 5's evidence storage adapter, reused here rather
// than adding a second service-role variable.
function getSupabaseServiceRoleEnv(): { url: string; serviceRoleKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set to create auth-provider accounts."
    );
  }

  return { url, serviceRoleKey };
}

// Creates a fresh server-side Supabase client for the current request,
// backed by the Next.js cookie store. Per @supabase/ssr's guidance, a
// new client is created per request rather than shared/cached.
async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabaseEnv();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component render (e.g. getQstarSession
          // invoked from src/app/(app)/layout.tsx), where cookies are
          // read-only. Any refreshed session is instead persisted the
          // next time a Server Action / Route Handler runs in this
          // request lifecycle (e.g. the login/logout actions below).
        }
      },
    },
  });
}

export class SupabaseAuthProvider implements AuthProvider {
  async signInWithPassword(email: string, password: string): Promise<SignInResult> {
    const trimmedEmail = email.trim();

    // Belt-and-suspenders: reject non-UPM emails before ever calling
    // Supabase, in addition to the caller's own server-side check.
    if (!isUpmEmail(trimmedEmail)) {
      return { ok: false, reason: "invalid_domain" };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });

    if (error || !data.user || !data.user.email) {
      return { ok: false, reason: "invalid_credentials" };
    }

    return { ok: true, user: { id: data.user.id, email: data.user.email } };
  }

  async getCurrentAuthUser(): Promise<AuthUser | null> {
    const supabase = await createSupabaseServerClient();
    // getUser() (not getSession()) is used deliberately: it validates
    // the token against the Supabase Auth server rather than trusting
    // whatever is stored in cookies, since this result feeds
    // authorization decisions in getQstarSession().
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user || !data.user.email) {
      return null;
    }

    return { id: data.user.id, email: data.user.email };
  }

  async signOut(): Promise<void> {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }

  // Provisions a new auth-provider account for a Pentadbir-created
  // Q-STAR user. Uses the Admin API (service-role key) rather than the
  // request-scoped SSR client the other methods use, since this is not
  // a self-service signup -- there is no public signup page (PRD:
  // Pentadbir provisions accounts directly) and no email-confirmation
  // flow, hence email_confirm: true.
  async createUser(email: string, password: string): Promise<AuthUser> {
    const trimmedEmail = email.trim();

    // Belt-and-suspenders, same pattern as signInWithPassword: reject
    // non-UPM emails before ever calling Supabase.
    if (!isUpmEmail(trimmedEmail)) {
      throw new Error("Emel mesti menggunakan domain @upm.edu.my.");
    }

    const { url, serviceRoleKey } = getSupabaseServiceRoleEnv();
    const adminClient = createClient(url, serviceRoleKey);

    const { data, error } = await adminClient.auth.admin.createUser({
      email: trimmedEmail,
      password,
      email_confirm: true,
    });

    if (error || !data.user || !data.user.email) {
      throw new Error(
        `Gagal mencipta akaun pengguna: ${error?.message ?? "ralat tidak diketahui"}`
      );
    }

    return { id: data.user.id, email: data.user.email };
  }
}

export function createSupabaseAuthProvider(): AuthProvider {
  return new SupabaseAuthProvider();
}
