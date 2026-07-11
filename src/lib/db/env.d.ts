// Ambient declaration for the environment variable(s) read by
// src/lib/db/client.ts. Declared explicitly (rather than relying on
// NodeJS.ProcessEnv's index signature) because this project's
// tsconfig.json sets noPropertyAccessFromIndexSignature, which forbids
// process.env.DATABASE_URL-style dot access to undeclared env keys.
export {};

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      DATABASE_URL?: string;
    }
  }
}
