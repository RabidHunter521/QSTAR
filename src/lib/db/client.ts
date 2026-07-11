import { Pool, type PoolClient } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes("supabase.co") ? { rejectUnauthorized: false } : undefined,
});

export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const result = await pool.query(sql, params);
  return result.rows as T[];
}

// A minimal executor with the same query<T>() shape as the module-level
// query(), backed by a single pooled client running inside BEGIN/COMMIT.
export type Tx = {
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
};

// Runs fn inside a single database transaction. Commits if fn resolves,
// rolls back if it throws (and always releases the client). publishCycle
// (Task 7) uses this so the lock updates + snapshot rows + audit event
// are all-or-nothing.
export async function withTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const client: PoolClient = await pool.connect();
  try {
    await client.query("BEGIN");
    const tx: Tx = {
      async query<R>(sql: string, params: unknown[] = []): Promise<R[]> {
        const result = await client.query(sql, params);
        return result.rows as R[];
      },
    };
    const out = await fn(tx);
    await client.query("COMMIT");
    return out;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
