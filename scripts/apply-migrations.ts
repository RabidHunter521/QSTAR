// Applies the SQL migrations in supabase/migrations/ in filename order,
// against the DATABASE_URL Postgres connection. Intended for local/dev
// bring-up of a fresh Supabase (or plain Postgres) instance without the
// Supabase CLI. Each file is run as a single batch; re-running is safe
// only if the individual migrations are idempotent (the storage-bucket
// ones use "on conflict do nothing"; the schema/RLS ones are not, so run
// this against a FRESH database).
//
// Run: npx tsx --env-file=.env.local scripts/apply-migrations.ts

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

async function main(): Promise<void> {
  const connectionString = process.env["DATABASE_URL"];
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set (load .env.local via --env-file).");
  }

  const dir = join(process.cwd(), "supabase", "migrations");
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const client = new Client({
    connectionString,
    ssl: connectionString.includes("supabase.co") ? { rejectUnauthorized: false } : undefined,
  });
  await client.connect();

  try {
    for (const file of files) {
      const sql = readFileSync(join(dir, file), "utf8");
      process.stdout.write(`Applying ${file} ... `);
      await client.query(sql);
      process.stdout.write("ok\n");
    }
    console.log(`\nApplied ${files.length} migration(s).`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
