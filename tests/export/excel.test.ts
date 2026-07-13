import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { generateExcel } from "../../src/lib/export/excel";
import type { PublishedSnapshotView } from "../../src/lib/export/published-view";

// Real round-trip test: generateExcel() produces bytes, which we load
// back with exceljs (the same library, used as a reader here) and assert
// on the resulting FORMAT worksheet's structure/values -- not just "it
// didn't throw". The column ordering itself is covered in depth by
// tests/export/format-sheet.test.ts; here we verify the FORMAT sheet's
// multi-row header, PENERAJU-code row, and data cells survive the
// exceljs write/read.

function buildFixture(): PublishedSnapshotView {
  return {
    snapshotId: "11111111-1111-1111-1111-111111111111",
    snapshotNumber: 2,
    cycleName: "2025/2026",
    criteriaColumns: [
      { criterionId: "a1", criterionCode: "A1", criterionName: "Indeks Akauntabiliti", componentCode: "A", penerajuCode: "BAD" },
      { criterionId: "b1", criterionCode: "B1", criterionName: "Pelaksanaan Inovasi", componentCode: "B", penerajuCode: "PEJ. TNCPI" },
    ],
    ptjRows: [
      {
        ptjId: "ptj-1",
        ptjName: "Fakulti Sains",
        rank: 1,
        componentA: 10,
        componentB: 8,
        componentC: 5,
        total: 23,
        star: 5,
        criteria: [
          { criterionId: "a1", criterionCode: "A1", criterionName: "Indeks Akauntabiliti", componentCode: "A", rawScore: 10, maxScore: 10, countedInTotal: true },
          { criterionId: "b1", criterionCode: "B1", criterionName: "Pelaksanaan Inovasi", componentCode: "B", rawScore: 8, maxScore: 10, countedInTotal: true },
        ],
      },
      {
        ptjId: "ptj-2",
        ptjName: "Bahagian Audit",
        rank: 2,
        componentA: 6,
        componentB: 4,
        componentC: 3,
        total: 13,
        star: 3,
        // Missing an A1 score entirely -- exercises the "blank if absent" rule.
        criteria: [
          { criterionId: "b1", criterionCode: "B1", criterionName: "Pelaksanaan Inovasi", componentCode: "B", rawScore: 4, maxScore: 10, countedInTotal: true },
        ],
      },
    ],
  };
}

describe("generateExcel (FORMAT sheet)", () => {
  it("round-trips the FORMAT workbook with its multi-row header and values", async () => {
    const view = buildFixture();
    const bytes = await generateExcel(view);

    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.byteLength).toBeGreaterThan(0);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(bytes));

    const sheet = workbook.worksheets[0];
    expect(sheet).toBeDefined();

    // Row 1: title carrying the un-sanitized cycle name.
    const titleRow = sheet!.getRow(1).values as unknown[];
    expect(String(titleRow[1])).toContain("2025/2026");

    // Row 2: component-group headers.
    const groupRow = sheet!.getRow(2).values as unknown[];
    expect(String(groupRow[3])).toBe("A. KOMPONEN PENGURUSAN");

    // Row 3: sub-headers. Columns: BIL, NAMA PTJ, A1 name, A subtotal,
    // B1 name, B subtotal, PERATUS, PENARAFAN, KEDUDUKAN.
    const headerRow = sheet!.getRow(3).values as unknown[];
    expect(headerRow.slice(1).map((v) => String(v))).toEqual([
      "BIL.",
      "NAMA PTJ",
      "Indeks Akauntabiliti",
      "SKOR",
      "Pelaksanaan Inovasi",
      "SKOR",
      "PERATUS KESELURUHAN",
      "PENARAFAN",
      "KEDUDUKAN PTJ",
    ]);

    // Row 4: PENERAJU-code row.
    const penerajuRow = sheet!.getRow(4).values as unknown[];
    expect(String(penerajuRow[3])).toBe("BAD"); // A1 column
    expect(String(penerajuRow[5])).toBe("PEJ. TNCPI"); // B1 column

    // Rows are alphabetical by PTJ name: "Bahagian Audit" before "Fakulti Sains".
    // title + group + subheader + peneraju + 2 data rows = 6.
    expect(sheet!.rowCount).toBe(6);

    const dataRow1 = sheet!.getRow(5).values as unknown[];
    expect(Number(dataRow1[1])).toBe(1); // BIL
    expect(String(dataRow1[2])).toBe("Bahagian Audit");
    // Bahagian Audit is missing A1 -> blank, not zero (column 3).
    expect(dataRow1[3] === undefined || dataRow1[3] === null || dataRow1[3] === "").toBe(true);
    expect(Number(dataRow1[4])).toBe(6); // A subtotal (componentA)
    expect(Number(dataRow1[5])).toBe(4); // B1
    expect(Number(dataRow1[6])).toBe(4); // B subtotal
    expect(Number(dataRow1[7])).toBe(13); // Peratus (total)
    expect(Number(dataRow1[8])).toBe(3); // Penarafan (star)
    expect(Number(dataRow1[9])).toBe(2); // Kedudukan (rank)

    const dataRow2 = sheet!.getRow(6).values as unknown[];
    expect(Number(dataRow2[1])).toBe(2); // BIL
    expect(String(dataRow2[2])).toBe("Fakulti Sains");
    expect(Number(dataRow2[3])).toBe(10); // A1
  });
});
