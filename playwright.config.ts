import path from "node:path";
import { defineConfig } from "@playwright/test";

// The Playwright test runner process (this config, the spec file, and
// tests/e2e/helpers/*) needs the live Supabase/Postgres credentials
// directly -- unlike `npm run dev`, which Next.js loads .env.local into
// automatically, nothing loads them into `npx playwright test`'s own
// process by default. Node 20.6+/22+ ships process.loadEnvFile() for
// exactly this; it's a no-op-safe best-effort load so a missing
// .env.local (e.g. a CI box with real env vars already exported) does
// not crash config loading.
try {
  process.loadEnvFile(path.resolve(__dirname, ".env.local"));
} catch {
  // No .env.local on disk -- assume the shell environment already has
  // the required vars (DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, etc.).
}

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false, // these tests share one DB and mutate global state
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3000", trace: "on-first-retry" },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
