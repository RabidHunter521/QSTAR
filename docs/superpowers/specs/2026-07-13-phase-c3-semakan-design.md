# Phase C3 — Semakan

**Date:** 2026-07-13
**Branch:** `pentadbir-structure-charts`
**Status:** Proposed design (item 7c, third of four Phase C sub-features)

## Context

Phase C splits the Pentadbir area into four pages: **Set Kriteria dan
Peneraju** (C1, done), **Set Akses Pengguna Peneraju** (C2, done),
**Semakan** (C3, this doc), **Kelulusan dan Pengesahan** (C4).

Today a single page — `/pentadbir/review` — does everything: the review
half (status table, per-criterion scores/evidence, Pulangkan / Sunting
markah / Luluskan) *and* the publish half (Penerbitan: publish snapshot +
Excel/PDF download links). Item 7 splits that page in two: **Semakan** (C3)
owns review, and **Kelulusan dan Pengesahan** (C4) owns publish/FORMAT/Excel.

C3 builds a **new** `/pentadbir/semakan` page holding only the review half,
plus the two item-7 additions: a **Tarikh & Masa Penghantaran** column and
**alphabetical numbering** of the 71 PTJ rows. `/pentadbir/review` is left
untouched for now (it still holds the publish half); C4 will later replace
it with `/pentadbir/kelulusan`.

Decisions (from the C-phase brainstorming + item-7 clarification):
- **New route** `/pentadbir/semakan`, not an in-place gut of `/review`.
  Mirrors how C1 got its own purpose-built route; keeps the working publish
  flow undisturbed until C4 lands.
- **Perakukan = per-criterion approve.** It is a relabel of the existing
  per-criterion approve transition (`submitted → approved`, reusing
  `approveCriterion` + its audit event). No schema change, no new status.
  The final global **Luluskan Semua** + lock + publish stays in C4.
- **Alphabetical numbering applies to the 71 PTJ rows** in each criterion's
  score table: a `Bil.` column 1–71, rows sorted alphabetically by PTJ name
  (matching the PRD ranking tie-break, "nama PTJ secara abjad menaik"). The
  criteria status table keeps its existing order.

## Data model

No migration. `criterion_submissions.submitted_at` and `submitted_by`
already exist (written by `submitCriterion`); C3 only surfaces
`submitted_at` for display.

## Queries (src/lib/db/queries.ts)

- Extend `CriterionReviewSummary` (returned by `getCriteriaWithStatusForCycle`)
  with `submittedAt: string | null`, and add `cs.submitted_at` to that
  query's select. Additive — `/pentadbir/review`, the only other consumer,
  ignores the new field. This feeds the status table's new **Tarikh & Masa
  Penghantaran** column.
- `getCriterionScoresWithPtjNames` is reused as-is. The Semakan page sorts
  the returned rows alphabetically by `ptjName` (ms-MY locale) and renders
  the `Bil.` index in the component, so the shared query (also used by
  `/review`) is not changed.

## Server Actions (src/app/(app)/pentadbir/semakan/actions.ts) — NEW

A self-contained actions module (same shape as `/review/actions.ts`), each
action re-deriving the session and re-checking the `pentadbir` role, each
revalidating `/pentadbir/semakan`:

- `returnCriterionAction(cycleId, criterionId, prev, formData)` — wraps
  `returnCriterion` (requires a `reason`). Unchanged behaviour.
- `perakukanCriterionAction(cycleId, criterionId, prev, formData)` — wraps
  `approveCriterion` (`submitted → approved`). Success message:
  "Kriteria berjaya diperakukan."
- `adminEditScoreAction(cycleId, criterionId, prev, formData)` — wraps
  `adminEditScore` (PTJ + newScore + reason). Unchanged behaviour.

No `publishCycleAction` here — publishing is C4.

## UI

### `/pentadbir/semakan/page.tsx` (NEW)

Pentadbir role re-check (PRD 8.1) + active-cycle guard, same as `/review`.
Reuses the existing `pentadbir-*` CSS classes. Sections:

1. **Status kriteria** table — columns: Kod, Nama, Komponen, **Tarikh & Masa
   Penghantaran** (`submittedAt` formatted `toLocaleString("ms-MY")`, or "—"
   when not yet submitted), Status (+ returned reason). Same
   `REVIEWABLE_STATUSES` filter (`submitted`/`approved`/`returned`) drives
   which criteria get a detail section below, same mount-stability handling
   the current page documents (keep sections/ActionForms mounted across the
   status transition they trigger).
2. **Per-criterion detail** (one section each) — evidence link (signed URL)
   + score table. Score table gains a leading **Bil.** column; PTJ rows
   sorted alphabetically by name. Per-criterion actions:
   - **Pulangkan** (reason + submit) — when `submitted`.
   - **Perakukan** (submit) — when `submitted`. (was "Luluskan")
   - **Sunting markah** (PTJ + markah baharu + sebab) — when `submitted` or
     `approved`.

No **Penerbitan** section (moved to C4).

### `/pentadbir/semakan/action-form.tsx` (NEW)

Copy of `/review/action-form.tsx`, typed to this module's
`SemakanActionState` — generic `useActionState` wrapper surfacing thrown
Bahasa-Melayu errors next to each control.

### `/pentadbir/page.tsx`

Point the **Semakan** button at `/pentadbir/semakan` (was `/review`). Leave
**Kelulusan dan Pengesahan** pointing at `/review` until C4 lands. Update the
explanatory comment.

## Testing / Verification

- Build clean; full suite green (modulo the pre-existing `access.test.ts`).
- Live browser (pentadbir): open Semakan; confirm the status table shows
  Tarikh & Masa Penghantaran; open a submitted criterion; confirm the score
  table numbers PTJ rows 1–71 alphabetically; exercise Pulangkan, Perakukan
  (verify criterion flips to Diluluskan), and Sunting markah; confirm
  `/pentadbir/review` still shows the publish half untouched.

## Out of scope

- C4 (Kelulusan dan Pengesahan): FORMAT on-screen display, global Luluskan
  Semua, lock, FORMAT-style Excel using `peneraju_code`, publish + downloads.
  `/pentadbir/review` keeps the current publish flow until then.
