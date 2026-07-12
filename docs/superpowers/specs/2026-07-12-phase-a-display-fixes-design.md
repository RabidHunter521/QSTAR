# Phase A — Display & Label Fixes

**Date:** 2026-07-12
**Branch:** `pentadbir-structure-charts` (or a dedicated branch off it)
**Status:** Approved design

## Context

First of three phases splitting a large adjustment request for the Sistem
Q-STAR UPM app. Phase A covers the small, low-risk display/label changes
that are independent of the larger Pentadbir restructure (Phase C) and the
PDF slip rework (Phase B). Shipping these first delivers immediate value
without waiting on the big workflow changes.

Scope: five cohesive changes to user-facing text, one input-validation
rule, and one dashboard styling change. No schema changes, no workflow
changes.

## Changes

### 1. Peneraju score input — maximum 2 decimal places

Peneraju enter one numeric score per PTJ per criterion via `ScoreTable`
(`src/components/score-table.tsx`), validated by the shared
`validateScoreValue` (`src/lib/domain/score-validation.ts`), which both the
client component and the Peneraju server actions
(`src/app/(app)/peneraju/[criterionId]/actions.ts`) already call — the
established two-layer validation pattern.

Add a decimal-places rule to `validateScoreValue`: a value with more than 2
decimal places (e.g. `8.234`) is **rejected** with the inline Malay error
`"Maksimum 2 tempat perpuluhan."`. Values are not auto-rounded — rejection
matches the existing validator behaviour (empty, non-numeric, negative,
over-maximum all return an error string rather than mutating the value).

Rule detail: after the existing numeric/negative/over-max checks pass, the
rule keys off the **numeric value**, not the written string, so trailing
zeros are ignored — `8.230` equals `8.23` and is accepted. Reject when the
value cannot be represented in ≤2 decimals: compare `parsed` to
`Number(parsed.toFixed(2))` and return the error if they differ beyond a
small epsilon (`1e-9`).

**Test:** extend `tests/domain/score-validation.test.ts` (or create it) with
cases: `8.23` → null, `8.2` → null, `8` → null, `8.230` → null (trailing
zero, equals 8.23), `8.234` → error, `0.005` → error.

### 2. "Kitaran" → "Sesi Penilaian" (user-facing text only)

Replace the visible Malay label "Kitaran" with "Sesi Penilaian" (and
lower-case "kitaran" → "sesi penilaian") in all rendered strings across:
`dashboard/page.tsx`, `ptj/page.tsx`, `peneraju/page.tsx`,
`peneraju/[criterionId]/page.tsx`, `pentadbir/page.tsx`,
`pentadbir/criteria/page.tsx`, `pentadbir/peneraju/page.tsx`,
`pentadbir/review/page.tsx`, and any others surfaced by a grep.

Out of scope: code identifiers (`cycle`, `cycleId`, `getActiveCycle`, DB
column names) and non-UI strings. `aria-label="Pilih kitaran"` →
`"Pilih sesi penilaian"` (user-facing). The generated Excel/PDF strings
(`"Kitaran: ..."` in `excel.ts` / `pdf.ts`) are deferred to Phase B, where
those exports are reworked — do not touch them here.

### 3. Colour-code "Peratus (%)" column in "Kedudukan Penuh" by star

On the dashboard ranking table (`dashboard/page.tsx`, "Kedudukan Penuh"),
apply a per-star light background colour to the **Peratus (%)** cell only.
Colours are light enough to keep the default black text readable:

| Star | Meaning | Background |
|------|---------|-----------|
| 5 | bright light green | `#c6efce` |
| 4 | mild green | `#e2efda` |
| 3 | light yellow | `#fff2cc` |
| 2 | light orange | `#fce4d6` |
| 1 | light red | `#ffc7ce` |

Add classes `star-band-1` … `star-band-5` in `src/app/globals.css` and set
the class on the Peratus `<td>` from `row.star`. No other cell is coloured.

### 4 & 5. Component labels — rename + "(Maks NN)" → "(NN%)"

Items 5 and 6 touch the same labels; combined result:

| Old | New |
|-----|-----|
| `Pengurusan (Maks 60)` | `Komponen A (Pengurusan) — 60%` |
| `Transformasi (Maks 30)` | `Komponen B (Transformasi) — 30%` |
| `Pengurusan Pelanggan (Maks 10)` | `Komponen C (Pengurusan Pelanggan) — 10%` |

Introduce a small shared helper in `src/lib/domain/scoring.ts` (or a new
`src/lib/domain/component-labels.ts`):

- `componentLabel(code: "A"|"B"|"C"): string` → `"Komponen A (Pengurusan)"`,
  `"Komponen B (Transformasi)"`, `"Komponen C (Pengurusan Pelanggan)"`.
- `componentLabelWithWeight(code): string` → appends ` — 60%` / ` — 30%` /
  ` — 10%`.

Use `componentLabelWithWeight` for the dashboard component-summary cards and
the PTJ dashboard cards. Use `componentLabel` for the dashboard "Kedudukan
Penuh" table column headers (currently `Pengurusan` / `Transformasi` /
`Pengurusan Pelanggan`) — headers get the name without the weight suffix so
the column stays narrow.

Files: `dashboard/page.tsx`, `ptj/page.tsx`.

Out of scope for Phase A: the DB-stored component *names* shown on the
Pentadbir setup pages (`pentadbir/peneraju/page.tsx` legend, driven by
`getComponentsForCycle`). Those are aligned in Phase C, where
component/criteria management lives. Flagged so the temporary inconsistency
is intentional.

## Testing / Verification

- Unit: new decimal-places cases in the score-validation test.
- `npm run build` clean.
- Visual (running preview): dashboard shows new component labels + coloured
  Peratus column; a Peneraju criterion page rejects a 3-decimal score.

## Out of scope (later phases)

- **Phase B:** PDF slip mirrors the PTJ dashboard (item 4).
- **Phase C:** Pentadbir 4-page restructure — criteria/peneraju CRUD with
  Draft→Activate, Semakan + Kelulusan split replacing the current review+
  publish flow, global approve-all → one FORMAT-style Excel, Tarikh & Masa
  Penghantaran column, alphabetical numbering/sorting (item 7). DB component-
  name rename folds in here.
