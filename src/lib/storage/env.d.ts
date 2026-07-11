// Ambient declaration for the environment variable(s) read by
// src/lib/storage/supabase-evidence-storage.ts. Declared explicitly
// (rather than relying on NodeJS.ProcessEnv's index signature) because
// this project's tsconfig.json sets noPropertyAccessFromIndexSignature,
// which forbids process.env.SUPABASE_SERVICE_ROLE_KEY-style dot access
// to undeclared env keys.
export {};

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      NEXT_PUBLIC_SUPABASE_URL?: string;
      SUPABASE_SERVICE_ROLE_KEY?: string;
    }
  }
}
