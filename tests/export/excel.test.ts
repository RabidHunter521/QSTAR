import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { generateExcel } from "../../src/lib/export/excel";
import type { PublishedSnapshotView } from "../../src/lib/export/published-view";

// Real round-trip test: generateExcel() produces bytes, which we load
// back with exceljs (the same library, used as a reader here) and
// assert on the resulting worksheet's structure/values -- not just
// "it didn't throw".

function buildFixture(): PublishedSnapshotView {
  return {
    snapshotId: "11111111-1111-1111-1111-111111111111",
    snapshotNumber: 2,
    cycleName: "2025/2026",
    criteriaColumns: [
      { criterionId: "a1", criterionCode: "A1", componentCode: "A" },
      { criterionId: "b1", criterionCode: "B1", componentCode: "B" },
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
          {
            criterionId: "a1",
            criterionCode: "A1",
            criterionName: "Kriteria A1",
            componentCode: "A",
            rawScore: 10,
            maxScore: 10,
            countedInTotal: true,
          },
          {
            criterionId: "b1",
            criterionCode: "B1",
            criterionName: "Kriteria B1",
            componentCode: "B",
            rawScore: 8,
            maxScore: 10,
            countedInTotal: true,
          },
        ],
      },
      {
        ptjId: "ptj-2",
        ptjName: "Fakulti Kejuruteraan",
        rank: 2,
        componentA: 6,
        componentB: 4,
        componentC: 3,
        total: 13,
        star: 3,
        // Missing an A1 score entirely -- exercises the "blank if absent" rule.
        criteria: [
          {
            criterionId: "b1",
            criterionCode: "B1",
            criterionName: "Kriteria B1",
            componentCode: "B",
            rawScore: 4,
            maxScore: 10,
            countedInTotal: true,
          },
        ],
      },
    ],
  };
}

describe("generateExcel", () => {
  it("round-trips a cycle-wide workbook with all expected columns and values", async () => {
    const view = buildFixture();
    const bytes = await generateExcel(view);

    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.byteLength).toBeGreaterThan(0);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(bytes));

    const sheet = workbook.worksheets[0];
    expect(sheet).toBeDefined();

    // Row 1 is a title row carrying the full, un-sanitized cycle name.
    const titleRow = sheet!.getRow(1).values as unknown[];
    expect(String(titleRow[1])).toBe(`Kitaran: ${view.cycleName}`);

    // Row 2 is the header.
    const headerRow = sheet!.getRow(2).values as unknown[];
    // getRow(n).values is 1-indexed with an empty slot at index 0.
    const headerLabels = headerRow.slice(1).map((v) => String(v));

    expect(headerLabels).toEqual([
      "Ranking",
      "Nama PTJ",
      "A1",
      "B1",
      "Pengurusan",
      "Transformasi",
      "Pengurusan Pelanggan",
      "Jumlah",
      "Bintang",
      "ID Snapshot",
    ]);

    // Row count = title + header + one row per PTJ.
    expect(sheet!.rowCount).toBe(2 + view.ptjRows.length);

    const row1 = sheet!.getRow(3).values as unknown[];
    expect(Number(row1[1])).toBe(1); // rank
    expect(String(row1[2])).toBe("Fakulti Sains");
    expect(Number(row1[3])).toBe(10); // A1
    expect(Number(row1[4])).toBe(8); // B1
    expect(Number(row1[5])).toBe(10); // Komponen A
    expect(Number(row1[6])).toBe(8); // Komponen B
    expect(Number(row1[7])).toBe(5); // Komponen C
    expect(Number(row1[8])).toBe(23); // Jumlah
    expect(Number(row1[9])).toBe(5); // Bintang
    expect(String(row1[10])).toBe(view.snapshotId);

    // Second PTJ is missing its A1 score -- cell must be blank, not zero.
    const row2 = sheet!.getRow(4).values as unknown[];
    expect(row2[3] === undefined || row2[3] === null || row2[3] === "").toBe(true);
    expect(Number(row2[4])).toBe(4); // B1
    expect(String(row2[10])).toBe(view.snapshotId);
  });
});
