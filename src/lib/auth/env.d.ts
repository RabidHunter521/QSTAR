// Ambient declaration for the environment variable(s) read by
// src/lib/auth/supabase-auth-provider.ts. Declared explicitly (rather
// than relying on NodeJS.ProcessEnv's index signature) because this
// project's tsconfig.json sets noPropertyAccessFromIndexSignature,
// which forbids process.env.NEXT_PUBLIC_SUPABASE_URL-style dot access
// to undeclared env keys.
export {};

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      NEXT_PUBLIC_SUPABASE_URL?: string;
      NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
    }
  }
}
