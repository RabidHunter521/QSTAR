-- supabase/migrations/202607120002_qstar_criteria_activation.sql
-- Phase C1 (Set Kriteria dan Peneraju), 2026-07-12.
--
-- Adds the criteria authoring fields for the Pentadbir "Set Kriteria dan
-- Peneraju" page:
--   * peneraju_code -- the FORMAT sheet's per-column PENERAJU short-code
--     (e.g. "BAD", "iDEC"), shown in the C4 Excel / on-screen FORMAT display.
--   * is_active     -- Draft->Activate gate. Peneraju, scoring and publish
--     read only is_active = true criteria; a newly created criterion starts
--     inactive (draft) and propagates only when the Pentadbir activates it.
--     DEFAULT true so existing seeded criteria stay live after this migration.
--   * deleted_at    -- soft-delete tombstone. Hard deletion is impossible
--     under the append-only audit_events trail (see commands.ts deleteCriterion
--     write-up), so "delete" excludes a criterion from every read while its
--     row + audit history survive.
--
-- Idempotent (ADD COLUMN IF NOT EXISTS) so it can be applied as a one-off
-- against the live database without disturbing the other, non-idempotent
-- schema migrations.

alter table criteria
  add column if not exists peneraju_code text,
  add column if not exists is_active boolean not null default true,
  add column if not exists deleted_at timestamptz;

-- Partial index for the hot path: reading a cycle's live (active, not
-- deleted) criteria for the Peneraju/scoring/publish reads.
create index if not exists criteria_cycle_active_idx
  on criteria (cycle_id)
  where is_active = true and deleted_at is null;
