import { defineConfig } from "vitest/config";

// Task 12 added tests/e2e/ (Playwright specs, run via `npm run test:e2e` /
// playwright.config.ts). Vitest's default include glob
// (**/*.{test,spec}.*) would otherwise also pick up
// tests/e2e/qstar-workflow.spec.ts and fail the `npm run test` (vitest)
// run, since it imports Playwright's test runner and requires
// SEED_PENTADBIR_PASSWORD/a running app -- neither of which `vitest run`
// provides. Excluding tests/e2e keeps the two runners cleanly separated.
export default defineConfig({
  test: {
    exclude: ["node_modules/**", "dist/**", ".next/**", "tests/e2e/**"],
  },
});
