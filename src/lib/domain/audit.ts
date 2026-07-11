// Audit trail helper (PRD section 9: "Rekod audit adalah tambah-sahaja
// dan tidak boleh dipadam" -- the audit trail is append-only and must
// never be deleted). Writes one row into the existing audit_events
// table (supabase/migrations/202607110001_initial_qstar_schema.sql)
// using the plain query() helper, following the same convention as
// src/lib/db/queries.ts (Task 3).

import { query } from "../db/client";

export type RecordAuditEventInput = {
  cycleId: string;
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

export async function recordAuditEvent(input: RecordAuditEventInput): Promise<void> {
  await query(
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
