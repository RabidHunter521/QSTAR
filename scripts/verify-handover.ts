import { query } from "../src/lib/db/client";

// Hardcoded allowlist — these identifiers are NOT user input, so interpolating
// them into the count query below is safe (no injection surface).
const expectedTables = [
  "qstar_users", "qstar_user_roles", "cycles", "ptjs", "components", "criteria",
  "criterion_assignments", "ptj_assignments", "criterion_submissions", "scores",
  "evidence_files", "audit_events", "publication_snapshots", "published_ptj_results",
  "published_criterion_results", "published_files",
] as const;

async function main(): Promise<void> {
  for (const table of expectedTables) {
    const rows = await query<{ count: string }>(`select count(*)::text as count from ${table}`);
    const count = rows[0]?.count ?? "MISSING";
    console.log(`${table}: ${count}`);
    if (count === "MISSING") {
      throw new Error(`Table ${table} returned no count row — schema may be incomplete.`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
