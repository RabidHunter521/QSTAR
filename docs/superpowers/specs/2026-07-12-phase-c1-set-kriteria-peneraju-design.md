# Phase C1 — Set Kriteria dan Peneraju

**Date:** 2026-07-12
**Branch:** `pentadbir-structure-charts`
**Status:** Approved design (item 7a, first of four Phase C sub-features)

## Context

Phase C restructures the Pentadbir area into four buttons: **Set Kriteria dan
Peneraju** (C1), **Set Akses Pengguna Peneraju** (C2), **Semakan** (C3),
**Kelulusan dan Pengesahan** (C4). C1 is the foundation: it owns the criteria
structure that every other page reads.

Locked decisions (from brainstorming):
- Draft→Activate via a per-criterion `is_active` flag.
- New per-criterion PENERAJU short-code, set here.
- Peneraju **account** CRUD (name/PTJ/email) lives in C2; C1 only assigns
  existing peneraju to criteria.
- **Sub-criteria are scrapped** — the `sub_criteria` table is left unused; no
  UI, no reads.
- "Delete" is a **soft delete** (see below), because immutable `audit_events`
  make hard deletion impossible.

Existing assets on this branch: `createCriterion` / `updateCriterion` /
`deleteCriterion` commands (commands.ts), structure read queries
(`getCriteriaForStructure`, `getComponentsForCycle`,
`getCriteriaWithAssignmentsForCycle`), `validateComponentTotals` /
`isCycleStructureEditable` (criteria-structure.ts), and the existing
`/pentadbir/criteria` page (per-criterion assignment) which C1 supersedes.

## Data model changes

Migration `202607120002_qstar_criteria_activation.sql`:

```sql
alter table criteria
  add column peneraju_code text,
  add column is_active boolean not null default true,
  add column deleted_at timestamptz;
```

- `peneraju_code` — the FORMAT sheet's per-column PENERAJU tag (e.g. "BAD",
  "iDEC"). Nullable; shown in C4's Excel/on-screen FORMAT display.
- `is_active` — Draft→Activate gate. Default `true` so existing seeded
  criteria stay live. Peneraju/scoring/publish read only `is_active = true and
  deleted_at is null`.
- `deleted_at` — soft-delete tombstone. A deleted criterion is excluded from
  **every** read (including the Pentadbir list) but its row + audit history
  survive.

## Why soft delete

A prior session established (and escalated) that hard-deleting a criterion is
impossible under the current schema: `audit_events.criterion_id` has a
NO-ACTION FK and an append-only trigger, so (a) a criterion with prior audit
rows can't be deleted, and (b) even one with none can't, because
`deleteCriterion` records a delete audit event whose insert references the
now-deleted parent. `ON DELETE SET NULL` doesn't help either — nulling the
audit row is an UPDATE the append-only trigger rejects.

Resolution: `deleteCriterion` becomes a soft delete — set `deleted_at = now()`,
record a normal (append-only-safe) audit event against the still-present row,
and exclude `deleted_at is not null` everywhere. Delete is blocked once the
cycle is locked/published (same `isCycleStructureEditable` gate as other
structural edits) and once any submission/score exists for that criterion in
the active cycle (a deleted criterion mid-evaluation would silently drop marks
— block it with a clear message instead).

## Commands (src/lib/db/commands.ts)

All re-check the `pentadbir` role, operate only when
`isCycleStructureEditable`, and write an `audit_events` row.

- `createCriterion` — extend to accept `penerajuCode`. New criteria are
  created `is_active = false` (draft) so they don't propagate until activated.
- `updateCriterion` — extend to accept `penerajuCode`; may edit `code`, `name`,
  `maxScore`, `sortOrder`, `penerajuCode`. Editing an already-active criterion
  applies live.
- `deleteCriterion` — convert to soft delete (above).
- `setCriterionActive(cycleId, criterionId, active)` — NEW. Activating runs
  `validateComponentTotals` for the criterion's component over the set of
  active+not-deleted criteria *including* this one; rejects with a clear
  message if the component would not sum to its max (A=60/B=30/C=10).
  Deactivating just flips the flag.
- Peneraju↔criterion assignment commands already exist
  (`assignCriterionAction` / the underlying command); reused.

## Reads to gate on `is_active` / `deleted_at`

Add `and deleted_at is null` everywhere criteria are read, and additionally
`and is_active = true` for the consumer-facing reads:

- **Consumer-facing (active only):** the Peneraju criteria list + criterion
  detail (peneraju pages / their queries), and the scoring/snapshot read that
  feeds publish (so only active criteria are scored and published).
- **Pentadbir-facing (all non-deleted):** `getCriteriaForStructure`,
  `getCriteriaWithAssignmentsForCycle`, `getComponentsForCycle` consumers on
  C1/C2 — show active and inactive, with status, but never deleted.

`getPtjCriterionBreakdown` and other **published** reads are unaffected: they
read frozen snapshot data, so past results never change when the live
structure is edited.

## UI — `/pentadbir/kriteria-peneraju` (new route)

Replaces `/pentadbir/criteria`'s criteria half. Server component, re-checks
`pentadbir` role. Sections:

1. **Per component (A, B, C):** a table of that component's criteria
   (non-deleted), ordered by `sort_order` then `code`, columns: Kod, Nama,
   Markah maksimum, Kod Peneraju, Peneraju ditugaskan, Status
   (Aktif/Draf), actions. Live component-total check shown (configured vs
   required max) reusing `validateComponentTotals`, so the pentadbir sees when
   a component doesn't sum to 60/30/10.
2. **Add criterion** (per component): form → `createCriterion` (starts draft).
3. **Row actions:** edit (inline form → `updateCriterion`), Aktifkan/
   Nyahaktifkan (`setCriterionActive`), Padam (soft delete), assign peneraju
   (dropdown of existing peneraju users → assignment command).

All mutations are Server Actions in a co-located `actions.ts`, each
re-checking role + editability server-side (the established two-layer pattern),
then `revalidatePath` so the change propagates immediately on activate.

The old `/pentadbir/criteria` and `/pentadbir/peneraju` pages: the criteria/
assignment concerns move here; the Pentadbir landing page's four buttons
(`/pentadbir`) link to the new routes. The user-account half of the old
criteria page moves to C2. Any now-orphaned routes are removed in the C2 step
to avoid dead links mid-phase; for C1 the landing page links to the new C1
route.

## Pentadbir landing page (`/pentadbir`)

Replace the current three `nav` links with the four Phase C buttons:
Set Kriteria dan Peneraju (C1, this route), Set Akses Pengguna Peneraju (C2),
Semakan (C3), Kelulusan dan Pengesahan (C4). C2–C4 routes are wired as they
land; until then their buttons may point at placeholders. (Kept minimal here;
the full four-button layout is finalized when C4 lands.)

## Testing

- **Domain unit tests:** extend `criteria-structure.test.ts` for the
  activation gate — activating a criterion that makes its component sum
  correctly is allowed; one that doesn't is rejected; deactivate/soft-delete
  change the active set used by the gate.
- **Command tests / live-DB checks:** follow the branch's established pattern
  (throwaway `tsx` scripts against the live DB, not committed) to verify
  `setCriterionActive`, soft `deleteCriterion` (row persists, `deleted_at`
  set, audit row written, blocked when submissions exist), and `createCriterion`
  defaulting to draft.
- **Build** clean; **full suite** green (modulo the pre-existing
  `access.test.ts` failure tracked separately).
- **Visual** (needs pentadbir login in the preview pane): add a draft criterion
  → confirm it's absent from the Peneraju page → Aktifkan → confirm it appears.

## Out of scope (later C-steps)

- C2: peneraju account CRUD (name/PTJ/email) + per-peneraju criteria access.
- C3: Semakan (review, Tarikh & Masa Penghantaran, numbering/sort, Perakukan).
- C4: Kelulusan (FORMAT on-screen display, global Luluskan Semua, FORMAT-style
  Excel using `peneraju_code`).
