# Design: Pentadbir criteria/sub-kriteria CRUD, component-level peneraju, dashboard charts

**Status:** Approved for planning
**Date:** 12 July 2026
**Owner:** Sistem Q-STAR UPM
**Scope:** Requirements #1, #2, #5 from the Pentadbir requirement list.

## 1. Background

The Q-STAR system shipped with criteria/components seeded via a one-off script
(`scripts/seed-qstar.ts`) rather than a Pentadbir-facing UI. PRD §4 and §8.2
always listed criteria/sub-kriteria/weightage administration as in scope; this
design closes that gap and adds two related Pentadbir capabilities:

1. **Criteria / sub-kriteria / weightage CRUD** (fill, update, delete).
2. **Component-level peneraju assignment** (assign a leader to a whole component).
3. **Dashboard Keseluruhan charts + PTJ group comparison** (visual score
   achievement by component; comparative analysis across PTJ groups).

The scoring model is fixed by PRD §6 (A = 60, B = top 3 of 5 = 30, C = 10) and
is **not** changed by this work.

## 2. Decisions (locked during brainstorming)

| # | Decision | Choice |
|---|----------|--------|
| D1 | Sub-kriteria depth | **Descriptive breakdown only** — sub-kriteria are named text rows under a criterion. Marks stay at criterion level. Peneraju input, submit validation, scoring engine, snapshot, Excel and PDF are all **unchanged**. |
| D2 | Weightage editability | Edit each criterion's `max_score` and component membership. Component weight percentages (60/30/10) and the B "top-N" rule stay **fixed constants**. |
| D3 | Structure edit guard | Full CRUD only while the cycle has **no published snapshot** and status is `draft`/`active`. Once locked/published → frozen; history stays read-only (PRD §7). |
| D4 | Peneraju level | **Component-level shortcut + keep per-criterion.** Add "assign to whole component" without removing per-criterion assignment. |
| D5 | PTJ grouping | Add nullable `category` to `ptjs`, editable by Pentadbir. Group charts join the PTJ's **current** category (not snapshotted). |
| D6 | Structure UI location | New dedicated **`/pentadbir/structure`** page. |

## 3. Feature 1 — Criteria / sub-kriteria / weightage CRUD

### 3.1 Schema (new migration in repo, PRD §11)

New migration file: `supabase/migrations/202607120001_qstar_structure_and_ptj_category.sql`.

```sql
create table sub_criteria (
  id uuid primary key default gen_random_uuid(),
  criterion_id uuid not null references criteria(id) on delete cascade,
  name text not null,
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sub_criteria_criterion_id_idx on sub_criteria(criterion_id);
```

- **No marks column** on `sub_criteria` (D1). It is a descriptive layer only.
- `criteria` needs no schema change — it already has `name, description,
  component_code, max_score, sort_order`.

### 3.2 Domain module `src/lib/domain/criteria-structure.ts` (pure, unit-tested)

- `type ComponentValidity = { componentCode: "A"|"B"|"C"; configuredMax: number; requiredMax: number; valid: boolean }`
- `validateComponentTotals(component, criteria): ComponentValidity` — computes the
  component's *effective configured max* using its own aggregation rule:
  - **A, C (plain sum):** `configuredMax = Σ criteria.max_score`.
  - **B (top-N):** `configuredMax = Σ of the top counts_top_n criteria max_scores`.
  - `valid = configuredMax === component.max_score` (requiredMax).
- `isCycleStructureEditable(cycleStatus, hasPublishedSnapshot): boolean` — `true`
  only when `!hasPublishedSnapshot && (status === "draft" || status === "active")`.

These are pure functions reused by the UI (live badges), the mutating commands
(guard), and the publish gate.

### 3.3 Commands (`src/lib/db/commands.ts`)

All new commands: re-derive session + re-check `pentadbir` role at the action
layer, call `isCycleStructureEditable` and throw a BM error if frozen, and write
an append-only audit record (PRD §9).

- `createCriterion({ cycleId, componentCode, code, name, description, maxScore, sortOrder, actorUserId })`
- `updateCriterion({ criterionId, name?, description?, componentCode?, maxScore?, sortOrder?, reason, actorUserId })`
  - Rejects a `maxScore` reduction if any existing score for that criterion in
    the cycle exceeds the new max (BM error; no silent invalidation).
- `deleteCriterion({ criterionId, actorUserId })`
  - Cascades the criterion's (pre-publication, still-draft) `criterion_assignments`,
    `scores`, `criterion_submissions`, and evidence rows.
  - Audit records the count of affected scores/rows.
- `createSubCriterion({ criterionId, name, description, sortOrder, actorUserId })`
- `updateSubCriterion({ subCriterionId, name?, description?, sortOrder?, actorUserId })`
- `deleteSubCriterion({ subCriterionId, actorUserId })`

### 3.4 UI — new page `/pentadbir/structure`

- Route: `src/app/(app)/pentadbir/structure/page.tsx` + `actions.ts` +
  reuse the existing `ActionForm` client wrapper (useActionState → BM
  error/success messages next to the control).
- Independently re-checks `pentadbir` role and redirects (PRD §8.1), same as
  every other Pentadbir page.
- Layout: criteria grouped by component. Each component header shows a **live
  total badge** from `validateComponentTotals`, e.g. `Komponen A: 60 / 60 ✓`
  or `Komponen A: 50 / 60 ✗`.
- Each criterion row: edit form (name, description, component, max score, sort)
  + delete + an expandable **sub-kriteria** sublist with its own add/edit/delete.
- Per-component "Tambah kriteria" form.
- When the cycle is frozen (D3), all forms are replaced by a read-only notice
  ("Kitaran telah diterbitkan/dikunci; struktur tidak boleh diubah.").
- Add a link to this page from the Pentadbir overview (`/pentadbir`).

### 3.5 Publish gate

`canPublishCycle` (Task 7) gains an additional check: every component must be
structurally valid (`validateComponentTotals(...).valid` for A, B, C). If not,
`publishCycle` throws a BM rejection reason. This is additive to the existing
"all criteria approved/locked" gate.

## 4. Feature 2 — Component-level peneraju assignment

- New command `assignPenerajuToComponent({ cycleId, componentCode, userId, actorUserId })`:
  loads all criteria in the component and calls the existing `assignCriterion`
  for each (idempotent: unique `(criterion_id, user_id)`, on conflict do
  nothing). One audit record for the batch action.
- UI: a per-component "Tugaskan Peneraju untuk seluruh komponen" control (user
  dropdown + button) on the structure page's component header (or the existing
  `/pentadbir/criteria` assignment section — final placement decided in the
  plan; the per-criterion assignment table stays unchanged either way).

## 5. Feature 5 — Dashboard charts + PTJ group comparison

### 5.1 Schema

Same migration as §3.1 adds:

```sql
alter table ptjs add column category text;
```

Nullable; free-text-with-suggested-values (Fakulti / Pusat / Bahagian / Kolej).

### 5.2 Pentadbir UI — category editing

- New command `setPtjCategory({ ptjId, category, actorUserId })` (audited).
- Inline "Kategori" edit control on the PTJ table (currently rendered on
  `/pentadbir/criteria`). A blank value clears the category.

### 5.3 Charts on Dashboard Keseluruhan (`src/app/(app)/dashboard/page.tsx`)

New `src/components/charts/` with small, **dependency-free**, theme-aware,
accessible SVG/CSS components (no new npm package — matches the current
zero-chart-library codebase). Each chart carries an `aria-label` and a visually
available or `sr-only` data-table fallback.

- `BarChart` (the one reusable primitive) drives all three:
  1. **Purata markah mengikut komponen** — average A / B / C across all ranked
     PTJ (data already available via `componentSummary`).
  2. **Agihan bintang** — count of PTJ per 1–5★ band (augments the existing
     list, does not remove the legend).
  3. **Analisis Perbandingan Kumpulan PTJ** — average total score per PTJ
     `category`. Rendered only when at least one category is present; otherwise
     an empty-state note.

### 5.4 Data path

`getGlobalRanking`'s published query already `join ptjs p on p.id = r.ptj_id`;
add `p.category` to the select and surface it on the returned row type. Group
chart #3 aggregates average `total` by `category` client-side in the Server
Component. (D5: reads current category; re-categorization later shifts
historical group charts — acceptable, category is stable admin data and the
group chart is a view-aid, not an official scored output.)

"Laporan keseluruhan penarafan PTJ" is already satisfied by the existing full
ranking table + official Excel export; no new report is built.

## 6. Testing

- **Domain unit tests** (`tests/domain/criteria-structure.test.ts`):
  `validateComponentTotals` for A/C sum and B top-N (including too-few and
  wrong-max cases); `isCycleStructureEditable` truth table.
- **Command/e2e tests:** criteria + sub-kriteria CRUD happy paths; max-score
  reduction guard; frozen-cycle guard; component-level assign; publish gate
  rejecting a structurally invalid cycle; `setPtjCategory`.
- **Chart tests:** light render + data-table fallback presence for `BarChart`.

## 7. Out of scope

- Sub-kriteria carrying their own marks / rolling up (explicitly rejected, D1).
- Editing component weight percentages or the B top-N rule (D2).
- Snapshotting PTJ category into published results (D5).
- Any change to the Peneraju scoring input, scoring engine, snapshot pipeline,
  Excel, or PDF number columns.

## 8. Files touched (summary)

- **New:** `supabase/migrations/202607120001_qstar_structure_and_ptj_category.sql`,
  `src/lib/domain/criteria-structure.ts`,
  `src/app/(app)/pentadbir/structure/{page.tsx,actions.ts,action-form.tsx}`,
  `src/components/charts/bar-chart.tsx`,
  `tests/domain/criteria-structure.test.ts`.
- **Modified:** `src/lib/db/commands.ts` (new commands + publish gate),
  `src/lib/db/queries.ts` (structure reads, `category` in ranking),
  `src/app/(app)/dashboard/page.tsx` (charts),
  `src/app/(app)/pentadbir/page.tsx` (link),
  `src/app/(app)/pentadbir/criteria/{page.tsx,actions.ts}` (PTJ category edit).
