# Phase C4 — Kelulusan dan Pengesahan

**Date:** 2026-07-13
**Branch:** `pentadbir-structure-charts`
**Status:** Proposed design (item 7d, last of four Phase C sub-features)

## Context

Final Phase C page. C4 owns the **publish half** carved out of the old
`/pentadbir/review`: a global **Luluskan Semua**, an on-screen **FORMAT
display**, a separate **Terbitkan** (publish), and the resulting Excel/PDF
download links. It also replaces today's flat cycle Excel
(`src/lib/export/excel.ts`) with a **FORMAT-style** sheet modelled on the
reference workbook's `FORMAT 20252026` sheet.

The publish machinery already exists and is reused unchanged:
`publishCycle` (gates on `canPublishCycle` — every criterion approved or
locked — then locks, computes the immutable snapshot, writes
`published_*` rows) and `generateCycleOutputs` (writes the Excel/PDF
`published_files` against that snapshot).

Decisions (from item-7 clarification):
- **FORMAT fidelity: faithful, from existing data.** Reproduce the
  multi-row header (title, A/B/C component-group headers, per-criterion
  sub-headers, the PENERAJU-code row from `peneraju_code`), BIL + Nama PTJ,
  per-criterion raw scores, per-component subtotals, Peratus Keseluruhan,
  Penarafan (star), Kedudukan (rank). **Omit** the reference's ENTITI
  column and per-criterion weight row — neither has a source in the current
  data model (no PTJ category field, no per-criterion weight field).
- **Luluskan Semua = bulk-approve only.** It approves every still-`submitted`
  criterion (`submitted → approved`, reusing `approveCriterion`'s transition
  + audit per criterion). A **separate Terbitkan** button then does the
  existing lock + snapshot + generate. Two steps, matching today's feel.
  (Per-criterion Perakukan in C3 stays available for granular review.)
- **New route `/pentadbir/kelulusan`, retire `/pentadbir/review`.** The
  review half already moved to `/semakan` (C3); `/review` is now orphaned
  and is deleted.

## Data model

No migration. Uses existing `criteria.peneraju_code` (added in C1) and the
existing snapshot tables.

## Shared FORMAT builder (src/lib/export/format-sheet.ts) — NEW, pure

A dependency-free builder consumed by BOTH the Excel generator and the
on-screen display, so they cannot drift (same split as Phase B's
`buildPtjSlipContent`). Unit-tested directly (`tests/export/format-sheet.test.ts`).

```ts
export type FormatColumn = {
  group: string;          // component-group header, "" for meta columns
  header: string;         // criterion name, subtotal label, or meta label
  penerajuCode: string | null; // peneraju-code row; null for meta/subtotal
};
export type FormatRow = { values: (string | number | null)[] }; // aligned to columns
export type FormatSheet = {
  title: string;          // "SISTEM PENARAFAN BINTANG ... — <cycleName>"
  columns: FormatColumn[];
  rows: FormatRow[];
};
export function buildFormatSheet(view: PublishedSnapshotView): FormatSheet;
```

Column order: `BIL.`, `NAMA PTJ`, then for each component in A,B,C: its
criteria columns (view order = component_code, code) each carrying its
`penerajuCode`, followed by a per-component **subtotal** column (`SKOR`);
then `PERATUS KESELURUHAN`, `PENARAFAN`, `KEDUDUKAN PTJ`. Group labels:
`A. KOMPONEN PENGURUSAN`, `B. KOMPONEN TRANSFORMASI`,
`C. KOMPONEN PENGURUSAN PELANGGAN`.

Rows: PTJ rows sorted **alphabetically by name** (ms-MY, consistent with
C3's item-7 numbering); `BIL.` is the 1-based running index; per-criterion
cell = that PTJ's `rawScore` or blank (`null`, not 0) when missing; subtotal
cells = `componentA/B/C`; `PERATUS` = `total`; `PENARAFAN` = `star`;
`KEDUDUKAN` = `rank`.

## View / query changes

- `PublishedSnapshotView.criteriaColumns` (published-view.ts) gains
  `criterionName: string` and `penerajuCode: string | null`.
- `getPublishedSnapshotView` (queries.ts) selects `name` and `peneraju_code`
  from `criteria` into `criteriaColumns`. Additive to the row shape; the PDF
  path (which reads only marks) is unaffected.

## Excel generator (src/lib/export/excel.ts)

Rewrite `generateExcel(view)` to render `buildFormatSheet(view)`: title row
(row 1), group-header row (row 2, merged per component group), sub-header
row (row 3, criterion names + subtotal/meta labels), PENERAJU-code row
(row 4), then data rows. Stays pure (no db/storage/next imports).

## Command (src/lib/db/commands.ts)

- `approveAllSubmittedCriteria({ cycleId, actorUserId })` — NEW. In one
  transaction, finds every `submitted` criterion for the cycle and applies
  the same `submitted → approved` transition + `criterion_approved` audit
  event `approveCriterion` uses. No-op safely when none are submitted.
  `approveCriterion` (single) stays for C3's Perakukan.

## Server Actions (src/app/(app)/pentadbir/kelulusan/actions.ts) — NEW

Self-contained, each re-deriving the session and re-checking `pentadbir`:
- `approveAllAction` — wraps `approveAllSubmittedCriteria`; revalidates
  `/pentadbir/kelulusan`.
- `publishCycleAction` — wraps `publishCycle` + `generateCycleOutputs`
  (same body as the old `/review` action), revalidates
  `/pentadbir/kelulusan`, `/dashboard`, `/ptj`.

## UI

### `/pentadbir/kelulusan/page.tsx` (NEW)

Pentadbir role re-check + active-cycle guard. Sections:
1. **Status kriteria** — reuse `getCriteriaWithStatusForCycle`; a compact
   status table + counts (how many submitted / approved / locked) so the
   Pentadbir sees whether Luluskan Semua / Terbitkan is warranted.
2. **Luluskan Semua** — button (with a short note it bulk-approves all
   submitted criteria).
3. **Terbitkan** — button (publishes; gated server-side on all-approved,
   surfacing the Bahasa-Melayu rejection if not).
4. **Paparan FORMAT** — the on-screen FORMAT table from the latest published
   snapshot (`getPublishedSnapshotView` → `buildFormatSheet`), rendered with
   the multi-row header via rowspan/colspan. Empty state before first
   publish.
5. **Muat turun** — Excel rasmi + per-PTJ PDF links from the latest snapshot
   (same `published_files` wiring the old `/review` page had).

### `/pentadbir/kelulusan/action-form.tsx` (NEW)

Copy of the generic `useActionState` wrapper, typed to this module's state.

### `/pentadbir/page.tsx`

Repoint **Kelulusan dan Pengesahan** at `/pentadbir/kelulusan`. All four
Phase C buttons now hit their own pages; update the comment.

### Retire `/pentadbir/review`

Delete `src/app/(app)/pentadbir/review/{page,actions,action-form}.tsx`
(review half → `/semakan`, publish half → `/kelulusan`). Update the e2e
spec + the two `/semakan` comment references that point at the old path.

## Testing / Verification

- NEW `tests/export/format-sheet.test.ts` — buildFormatSheet column order,
  peneraju-code row, per-component subtotals, alphabetical rows, blank vs 0.
- Update `tests/export/excel.test.ts` for the FORMAT layout; update the
  `criteriaColumns` fixtures in `pdf.test.ts` / `ptj-slip-content.test.ts`
  for the two new fields; update the e2e spec's `/review` navigation.
- Build clean; full suite green (modulo the pre-existing `access.test.ts`).
- Live (pentadbir): submit→Semakan leaves some `submitted`; on Kelulusan,
  Luluskan Semua flips them to Diluluskan; Terbitkan publishes; FORMAT
  display + downloads appear; the Excel opens with the multi-row FORMAT
  header + PENERAJU-code row.

## Out of scope

- ENTITI category + per-criterion weight (would need schema + Pentadbir UI).
- Pre-publish live FORMAT preview (display is from the published snapshot).
- Re-publish/versioning UX beyond what `publishCycle` already supports.
