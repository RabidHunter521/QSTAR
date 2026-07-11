// Auth-provider boundary (PRD section 11: "Aplikasi mesti mempunyai
// sempadan penyedia pengesahan. Supabase Auth digunakan pada fasa awal,
// tetapi ia mesti boleh diganti dengan SSO/LDAP/Azure AD/penyedia UPM
// lain..."). This interface is the swap point: it only handles
// authenticating an email/password credential and reporting who is
// currently authenticated. It intentionally knows nothing about Q-STAR
// roles, criteria, or PTJs -- those are looked up separately from the
// app's own database (see src/lib/auth/qstar-session.ts), keyed by the
// email this interface returns, so a future SSO/LDAP/Azure AD provider
// can be dropped in here without changing how roles are resolved.

export type AuthUser = {
  /** Identifier assigned by the auth provider (e.g. Supabase auth.users.id). */
  id: string;
  email: string;
};

export type SignInFailureReason = "invalid_domain" | "invalid_credentials";

export type SignInResult =
  | { ok: true; user: AuthUser }
  | { ok: false; reason: SignInFailureReason };

export interface AuthProvider {
  /**
   * Authenticates an email/password credential. Implementations must
   * reject non-UPM-domain emails themselves (belt-and-suspenders with
   * the caller's own server-side check) before contacting the backing
   * auth service.
   */
  signInWithPassword(email: string, password: string): Promise<SignInResult>;

  /** Returns the currently authenticated user for this request, or null. */
  getCurrentAuthUser(): Promise<AuthUser | null>;

  /** Ends the current session. */
  signOut(): Promise<void>;

  /**
   * Creates a new auth-provider account for a UPM staff member with a
   * Pentadbir-set temporary password. Implementations must reject
   * non-UPM-domain emails themselves, same as signInWithPassword.
   */
  createUser(email: string, password: string): Promise<AuthUser>;
}
