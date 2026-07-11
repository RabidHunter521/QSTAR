// Audit trail helper (PRD section 9: "Rekod audit adalah tambah-sahaja
// dan tidak boleh dipadam" -- the audit trail is append-only and must
// never be deleted). Writes one row into the existing audit_events
// table (supabase/migrations/202607110001_initial_qstar_schema.sql)
// using the plain query() helper, following the same convention as
// src/lib/db/queries.ts (Task 3).

import { query } from "../db/client";

export type RecordAuditEventInput = {
  // Nullable (widened from Task 5's original `string`, Task 6 fix
  // round 1): user/role/deactivation events (createQstarUser,
  // assignRole, deactivateQstarUser) are genuinely cycle-independent --
  // there is no cycle to attach them to, and guessing "whichever cycle
  // happens to be active" would misrepresent the audit trail.
  // audit_events.cycle_id is now a nullable column to match (see the
  // migration), so this only relaxes the TS boundary to fit -- existing
  // callers passing a definite cycleId are unaffected.
  cycleId: string | null;
  criterionId?: string;
  // Nullable (widened from Task 5's original `string`): Task 6's
  // createQstarUser is also called for a bootstrap Pentadbir account
  // that has no prior actor (Task 9's seed script). audit_events.
  // actor_user_id is already a nullable column, so this only relaxes
  // the TS boundary to match the DB schema -- existing callers passing
  // a definite actorUserId are unaffected.
  actorUserId: string | null;
  action: string;
  beforeValue?: unknown;
  afterValue?: unknown;
  reason?: string;
  status?: string;
};

// The pool-based query() and a transaction's tx (src/lib/db/client.ts's
// withTransaction, Task 7) both satisfy this shape, so publishCycle can
// pass its tx through to have the audit row commit/rollback atomically
// with the rest of the publish writes. Every existing caller passes no
// executor and keeps today's pool-based behavior unchanged.
export type AuditExecutor = { query<T>(sql: string, params?: unknown[]): Promise<T[]> };

export async function recordAuditEvent(
  input: RecordAuditEventInput,
  executor?: AuditExecutor,
): Promise<void> {
  const run = executor ? executor.query.bind(executor) : query;
  await run(
    `insert into audit_events (cycle_id, criterion_id, actor_user_id, action, before_value, after_value, reason, status)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      input.cycleId,
      input.criterionId ?? null,
      input.actorUserId,
      input.action,
      input.beforeValue === undefined ? null : JSON.stringify(input.beforeValue),
      input.afterValue === undefined ? null : JSON.stringify(input.afterValue),
      input.reason ?? null,
      input.status ?? null,
    ],
  );
}
