// Official cycle-wide Excel generator (Phase C4): renders the FORMAT
// sheet built by buildFormatSheet (src/lib/export/format-sheet.ts) from a
// published snapshot view. Pure: no db/storage/next imports, so it is
// unit-tested directly (tests/export/excel.test.ts) by round-tripping the
// produced bytes back through exceljs. The DB-touching caller is
// generateCycleOutputs (src/lib/db/commands.ts).
//
// Sheet layout (modelled on the reference "FORMAT 20252026" sheet):
//   row 1 -- title (merged across all columns)
//   row 2 -- component-group headers (merged per group; "" for meta cols)
//   row 3 -- sub-headers (criterion name / SKOR / meta label)
//   row 4 -- PENERAJU-code row (peneraju_code; blank for meta/subtotal)
//   row 5+ -- one data row per PTJ (alphabetical), values per column

import ExcelJS from "exceljs";
import { buildFormatSheet } from "./format-sheet";
import type { PublishedSnapshotView } from "./published-view";

// Worksheet names may not contain * ? : \ / [ ] and are capped at 31
// characters (Excel's own limit) -- cycle names like "2025/2026" contain
// a "/", so replace any disallowed character before using it as the
// sheet name.
function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[*?:\\/[\]]/g, "-").trim();
  return (cleaned || "FORMAT").slice(0, 31);
}

// Merge a run of horizontally adjacent cells on one row that share the
// same non-empty label, so the component-group header spans its columns
// (columnCount is 1-based to match exceljs).
function mergeAdjacentEqual(
  sheet: ExcelJS.Worksheet,
  rowNumber: number,
  labels: string[],
): void {
  let start = 0;
  while (start < labels.length) {
    const label = labels[start];
    let end = start;
    while (end + 1 < labels.length && labels[end + 1] === label) {
      end += 1;
    }
    if (label && end > start) {
      // +1: exceljs columns are 1-based.
      sheet.mergeCells(rowNumber, start + 1, rowNumber, end + 1);
    }
    start = end + 1;
  }
}

export async function generateExcel(view: PublishedSnapshotView): Promise<Uint8Array> {
  const format = buildFormatSheet(view);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sanitizeSheetName(view.cycleName));

  const columnCount = format.columns.length;

  // Row 1: title, merged across every column.
  sheet.addRow([format.title]);
  if (columnCount > 1) {
    sheet.mergeCells(1, 1, 1, columnCount);
  }

  // Row 2: component-group headers (merged per contiguous group).
  const groupLabels = format.columns.map((column) => column.group);
  sheet.addRow(groupLabels);
  mergeAdjacentEqual(sheet, 2, groupLabels);

  // Row 3: sub-headers.
  sheet.addRow(format.columns.map((column) => column.header));

  // Row 4: PENERAJU-code row (blank where null).
  sheet.addRow(format.columns.map((column) => column.penerajuCode ?? null));

  // Row 5+: data rows. buildFormatSheet already blanks (null) a missing
  // criterion mark rather than writing 0.
  for (const row of format.rows) {
    sheet.addRow(row.values);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
