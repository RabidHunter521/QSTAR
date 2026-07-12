// Direct-DB helpers for the e2e suite (tests/e2e/qstar-workflow.spec.ts).
//
// These talk to the SAME live Supabase/Postgres instance the app under
// test uses, via the app's own query() helper (src/lib/db/client.ts) --
// not a second connection pool -- so there is only ever one notion of
// "the database" in this test run. Used for two things a UI-driven test
// cannot practically do:
//   1. resetting a specific criterion's workflow state between suite
//      runs, so the suite is repeatable (the app's own state machine
//      guards -- assertCriterionIsEditable -- would otherwise reject a
//      second run's Peneraju steps against a criterion a previous run
//      already pushed past 'draft').
//   2. the bulk "fill 13 other criteria + publish" setup for the
//      published-state assertions (test block 5 of the brief), which
//      would be impractical to drive through the UI (13 criteria x 71
//      PTJ score inputs).
//
// Every write here bypasses the app's Server Actions/state-machine
// guards on purpose (it's test setup, not something a real user does),
// but every read/query goes through the exact same `criteria`/`ptjs`/
// `scores`/`criterion_submissions` tables the app itself reads, so the
// UI ends up rendering real rows, not fixtures.

import { query } from "../../../src/lib/db/client";

export type TestCycle = { id: string; name: string };
export type TestCriterion = { id: string; code: string; name: string; maxScore: number };
export type TestPtj = { id: string; name: string };

export async function getActiveCycleForTest(): Promise<TestCycle> {
  const rows = await query<{ id: string; name: string }>(
    `select id, name from cycles where status = 'active' order by created_at limit 1`,
  );
  const cycle = rows[0];
  if (!cycle) {
    throw new Error(
      "No active cycle found -- run `npm run seed:qstar` against this database before the e2e suite.",
    );
  }
  return cycle;
}

export async function getAllCriteriaForCycle(cycleId: string): Promise<TestCriterion[]> {
  const rows = await query<{ id: string; code: string; name: string; max_score: string }>(
    `select id, code, name, max_score from criteria where cycle_id = $1 order by sort_order`,
    [cycleId],
  );
  return rows.map((r) => ({ id: r.id, code: r.code, name: r.name, maxScore: Number(r.max_score) }));
}

export async function getCriterionByCode(cycleId: string, code: string): Promise<TestCriterion> {
  const criteria = await getAllCriteriaForCycle(cycleId);
  const match = criteria.find((c) => c.code === code);
  if (!match) {
    throw new Error(`Criterion code ${code} not found in cycle ${cycleId}.`);
  }
  return match;
}

export async function getAllActivePtjs(): Promise<TestPtj[]> {
  const rows = await query<{ id: string; name: string }>(
    `select id, name from ptjs where is_active order by display_order, name`,
  );
  return rows;
}

export async function getUserIdByEmail(email: string): Promise<string> {
  const rows = await query<{ id: string }>(`select id from qstar_users where email = $1`, [email]);
  const user = rows[0];
  if (!user) {
    throw new Error(`qstar_users row not found for ${email}.`);
  }
  return user.id;
}

// Wipes ONE criterion's workflow state back to "never touched" (no
// criterion_submissions row, no scores, no evidence) so a Peneraju
// e2e run can start from a clean 'draft' state every time the suite
// runs, regardless of what a previous run left behind.
export async function resetCriterionWorkflowState(cycleId: string, criterionId: string): Promise<void> {
  await query(`delete from evidence_files where cycle_id = $1 and criterion_id = $2`, [cycleId, criterionId]);
  await query(`delete from scores where cycle_id = $1 and criterion_id = $2`, [cycleId, criterionId]);
  await query(`delete from criterion_submissions where cycle_id = $1 and criterion_id = $2`, [
    cycleId,
    criterionId,
  ]);
}

// Deletes every publication_snapshots row for a cycle. published_files/
// published_ptj_results/published_criterion_results all cascade off
// snapshot_id (supabase/migrations/202607110001_initial_qstar_schema.sql),
// so this alone clears every downstream published_* row too. Does NOT
// delete the underlying Storage objects (evidence/published-file
// buckets) -- upsert:true on re-generation makes that harmless, and
// cleaning up orphaned Storage objects is out of scope for this test
// helper.
export async function resetPublications(cycleId: string): Promise<void> {
  await query(`delete from publication_snapshots where cycle_id = $1`, [cycleId]);
}

// Force-sets a criterion's status directly, bypassing the app's own
// return/approve/lock state machine (src/lib/db/commands.ts) --
// acceptable here because this helper exists ONLY to stage bulk test
// data for the published-state assertions (test block 5), not to
// exercise the workflow itself (test blocks 2-3 already do that
// end-to-end through the real UI + Server Actions).
export async function forceCriterionStatus(
  cycleId: string,
  criterionId: string,
  status: "approved" | "locked",
): Promise<void> {
  await query(
    `insert into criterion_submissions (cycle_id, criterion_id, status)
     values ($1, $2, $3)
     on conflict (cycle_id, criterion_id) do update set status = excluded.status, updated_at = now()`,
    [cycleId, criterionId, status],
  );
}

// Upserts every PTJ's score for ONE criterion in a single multi-row
// statement, rather than one round trip per PTJ. This is test-setup-only
// code (tests/e2e/helpers/seed-published-cycle.ts, staging the 13
// criteria this suite doesn't drive through the Peneraju UI) -- against
// a live remote Supabase instance, 71 sequential awaited round trips per
// criterion (923 for all 13) was observed to take minutes; one 71-row
// statement per criterion takes a fraction of a second.
export async function upsertScoresBatch(
  cycleId: string,
  criterionId: string,
  scores: { ptjId: string; score: number }[],
  actorUserId: string,
): Promise<void> {
  if (scores.length === 0) return;

  const values: string[] = [];
  const params: unknown[] = [cycleId, criterionId];
  scores.forEach((s) => {
    const ptjParam = params.push(s.ptjId);
    const scoreParam = params.push(s.score);
    const actorParam = params.push(actorUserId);
    values.push(`($1, $2, $${ptjParam}, $${scoreParam}, $${actorParam})`);
  });

  await query(
    `insert into scores (cycle_id, criterion_id, ptj_id, raw_score, updated_by)
     values ${values.join(", ")}
     on conflict (cycle_id, criterion_id, ptj_id)
     do update set raw_score = excluded.raw_score, updated_by = excluded.updated_by, updated_at = now()`,
    params,
  );
}
