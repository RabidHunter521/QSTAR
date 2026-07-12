# Phase B — PDF Slip Mirrors the PTJ Dashboard

**Date:** 2026-07-12
**Branch:** `pentadbir-structure-charts`
**Status:** Approved design (item 4)

## Context

Second of three phases. Item 4: "the pdf slip, just take exactly the
dashboard. the score and Pecahan Kriteria." The per-PTJ decision slip
(`src/lib/export/pdf.ts`, `generatePtjPdf`) currently prints its own layout
(ranking / jumlah / star / "Pecahan komponen" as raw integers / "Pecahan
kriteria" as one line each). It should instead mirror what the PTJ dashboard
(`src/app/(app)/ptj/page.tsx`) shows for that PTJ: the score cards and the
"Pecahan Kriteria" table — nothing else (no benchmarking list).

The generator is a pure function (no db/storage/next imports) tested by
parsing the produced bytes with pdf-lib. pdf-lib cannot extract text back
out, so today's test only asserts "parses as a valid non-trivial PDF". To
make the dashboard-parity requirement actually testable, we split the pure
content model out from the drawing.

## Design

### Extract a pure content builder

Add to `pdf.ts` (exported), or a sibling `ptj-slip-content.ts`:

```ts
export type PtjSlipScoreRow = { label: string; value: string };
export type PtjSlipCriterionRow = {
  code: string; name: string; component: "A" | "B" | "C";
  score: string; max: string; countedLabel: string;
};
export type PtjSlipContent = {
  ptjName: string;
  starLabel: string;      // e.g. "5 bintang"
  cycleName: string;
  scoreRows: PtjSlipScoreRow[];
  criteriaRows: PtjSlipCriterionRow[];
};

export function buildPtjSlipContent(
  view: PublishedSnapshotView, ptjId: string,
): PtjSlipContent
```

Behaviour — mirror the PTJ dashboard exactly:

- Throws (as now) if `ptjId` is not in `view.ptjRows`.
- `starLabel`: `` `${row.star} bintang` ``.
- `scoreRows`, in dashboard card order, values formatted `toFixed(2)` like the
  dashboard cards:
  1. `Jumlah Skor (%)` → `row.total`
  2. `Kedudukan` → `` `${row.rank} / ${view.ptjRows.length}` `` (rank / ptjCount)
  3. `componentLabelWithWeight("A")` → `row.componentA`
  4. `componentLabelWithWeight("B")` → `row.componentB`
  5. `componentLabelWithWeight("C")` → `row.componentC`
- `criteriaRows`, one per `row.criteria` entry (same order the view provides),
  matching the dashboard's "Pecahan Kriteria" columns:
  - `code`, `name`, `component` (componentCode),
  - `score` = `rawScore.toFixed(2)`, `max` = `maxScore.toFixed(2)`,
  - `countedLabel` = `countedInTotal ? "Ya" : "Tidak (dikecualikan)"`
    (same wording as the dashboard table).

Reuses `componentLabelWithWeight` from `scoring.ts` (a plain module — safe to
import into this pure module), so slip labels and dashboard labels never
drift.

### Render the content to PDF

`generatePtjPdf` becomes: `buildPtjSlipContent(...)` then draw. Layout:

- Title: `ptjName` (bold 16) + `starLabel` line.
- `Sesi Penilaian: {cycleName}` (item 2 wording — the export was previously
  "Kitaran"; Phase A left exports for here).
- Blank line, then `Skor` heading and each `scoreRow` as `label: value`.
- Blank line, then `Pecahan Kriteria` heading and a simple text table: a
  header line (`Kod  Nama  Komponen  Markah  Maks  Dikira dalam Jumlah`) and
  one line per criterion. Column widths fixed; long names truncated to fit
  the A4 content width (existing `drawLine` is single-column left text — extend
  minimally to place columns at fixed x offsets, or render each criterion as
  `"{code} — {name} [{component}]: {score}/{max}  ({countedLabel})"` if a true
  grid is over-engineering). **Decision:** use the single-line-per-criterion
  form — it carries every dashboard field, stays readable, and avoids a
  brittle column layout in pdf-lib. The excluded Component-B criteria (PRD
  8.4) remain visible via `countedLabel`.

Drop the snapshot number / snapshot ID lines from the visible slip — the
dashboard doesn't show them and item 4 says match the dashboard. (`snapshotId`
still identifies the file at the storage layer via `generateCycleOutputs`; it
just isn't printed on the slip body.)

### Caller

`generateCycleOutputs` (`commands.ts`) calls `generatePtjPdf(view, ptjId)` —
signature unchanged, no caller change.

## Testing

- New unit test `tests/export/ptj-slip-content.test.ts` (or extend
  `pdf.test.ts`) asserting `buildPtjSlipContent` output against the existing
  fixture: score rows in the right order with `toFixed(2)` values and
  weighted component labels; `Kedudukan` = `1 / 1`; criteria rows including
  the excluded `b2` with `countedLabel` = `"Tidak (dikecualikan)"`; throws for
  an unknown ptjId.
- Keep the existing "parses as valid non-trivial PDF" test on
  `generatePtjPdf`.
- `npm run build` clean; full suite green (modulo the pre-existing
  `access.test.ts` failure).

## Out of scope

- Phase C: Pentadbir restructure, incl. the FORMAT-style official Excel
  (which supersedes today's flat `excel.ts`). The slip here is the per-PTJ
  PDF only.
