// Official cycle-wide Excel generator from a published snapshot view
// (src/lib/export/published-view.ts). Pure: no db/storage/next imports,
// so it is unit-tested directly (tests/export/excel.test.ts) by
// round-tripping the produced bytes back through exceljs. The
// DB-touching caller is generateCycleOutputs (src/lib/db/commands.ts).

import ExcelJS from "exceljs";
import type { PublishedSnapshotView } from "./published-view";

// Worksheet names may not contain * ? : \ / [ ] and are capped at 31
// characters (Excel's own limit) -- cycle names like "2025/2026" contain
// a "/", so replace any disallowed character before using it as the
// sheet name.
function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[*?:\\/[\]]/g, "-").trim();
  return (cleaned || "Keputusan").slice(0, 31);
}

export async function generateExcel(view: PublishedSnapshotView): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sanitizeSheetName(view.cycleName));

  // Title row (row 1): carries the full, un-sanitized cycle name in a
  // cell for provenance parity with the PDF slip (which prints
  // "Kitaran: <name>"). The sheet title only ever holds a sanitized/
  // truncated form, so without this the exact cycle name would not
  // survive anywhere inside the workbook. The header row follows on
  // row 2 and data rows from row 3.
  sheet.addRow([`Kitaran: ${view.cycleName}`]);

  const header = [
    "Ranking",
    "Nama PTJ",
    ...view.criteriaColumns.map((c) => c.criterionCode),
    "Pengurusan",
    "Transformasi",
    "Pengurusan Pelanggan",
    "Jumlah",
    "Bintang",
    "ID Snapshot",
  ];
  sheet.addRow(header);

  for (const ptj of view.ptjRows) {
    const marksByCriterionId = new Map(ptj.criteria.map((mark) => [mark.criterionId, mark.rawScore]));

    const row = [
      ptj.rank,
      ptj.ptjName,
      // Blank (not 0) when this PTJ has no mark for the column's criterion.
      ...view.criteriaColumns.map((column) => marksByCriterionId.get(column.criterionId) ?? null),
      ptj.componentA,
      ptj.componentB,
      ptj.componentC,
      ptj.total,
      ptj.star,
      view.snapshotId, // self-identifying on every row, per the brief.
    ];
    sheet.addRow(row);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
