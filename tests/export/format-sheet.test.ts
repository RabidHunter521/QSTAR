import { describe, expect, it } from "vitest";
import { buildFormatSheet } from "../../src/lib/export/format-sheet";
import type { PublishedSnapshotView } from "../../src/lib/export/published-view";

// buildFormatSheet is pure, so it is tested directly (no exceljs
// round-trip): column order, the PENERAJU-code row, per-component
// subtotal columns, alphabetical data rows, and blank-vs-zero.

function buildFixture(): PublishedSnapshotView {
  return {
    snapshotId: "11111111-1111-1111-1111-111111111111",
    snapshotNumber: 2,
    cycleName: "2025/2026",
    criteriaColumns: [
      { criterionId: "a1", criterionCode: "A1", criterionName: "Indeks Akauntabiliti", componentCode: "A", penerajuCode: "BAD" },
      { criterionId: "a2", criterionCode: "A2", criterionName: "Sumber Manusia", componentCode: "A", penerajuCode: "PEND" },
      { criterionId: "b1", criterionCode: "B1", criterionName: "Pelaksanaan Inovasi", componentCode: "B", penerajuCode: "PEJ. TNCPI" },
      { criterionId: "c1", criterionCode: "C1", criterionName: "Pengurusan Pelanggan", componentCode: "C", penerajuCode: null },
    ],
    ptjRows: [
      {
        ptjId: "ptj-1",
        ptjName: "Fakulti Sains",
        rank: 2,
        componentA: 18,
        componentB: 8,
        componentC: 5,
        total: 31,
        star: 4,
        criteria: [
          { criterionId: "a1", criterionCode: "A1", criterionName: "Indeks Akauntabiliti", componentCode: "A", rawScore: 10, maxScore: 10, countedInTotal: true },
          { criterionId: "a2", criterionCode: "A2", criterionName: "Sumber Manusia", componentCode: "A", rawScore: 8, maxScore: 10, countedInTotal: true },
          { criterionId: "b1", criterionCode: "B1", criterionName: "Pelaksanaan Inovasi", componentCode: "B", rawScore: 8, maxScore: 10, countedInTotal: true },
          { criterionId: "c1", criterionCode: "C1", criterionName: "Pengurusan Pelanggan", componentCode: "C", rawScore: 5, maxScore: 10, countedInTotal: true },
        ],
      },
      {
        ptjId: "ptj-2",
        ptjName: "Bahagian Audit",
        rank: 1,
        componentA: 20,
        componentB: 9,
        componentC: 6,
        total: 35,
        star: 5,
        // Missing A2 entirely -- exercises blank-vs-zero.
        criteria: [
          { criterionId: "a1", criterionCode: "A1", criterionName: "Indeks Akauntabiliti", componentCode: "A", rawScore: 10, maxScore: 10, countedInTotal: true },
          { criterionId: "b1", criterionCode: "B1", criterionName: "Pelaksanaan Inovasi", componentCode: "B", rawScore: 9, maxScore: 10, countedInTotal: true },
          { criterionId: "c1", criterionCode: "C1", criterionName: "Pengurusan Pelanggan", componentCode: "C", rawScore: 6, maxScore: 10, countedInTotal: true },
        ],
      },
    ],
  };
}

describe("buildFormatSheet", () => {
  it("orders columns BIL, NAMA PTJ, per-component criteria+subtotal, then meta", () => {
    const sheet = buildFormatSheet(buildFixture());

    expect(sheet.columns.map((c) => c.header)).toEqual([
      "BIL.",
      "NAMA PTJ",
      "Indeks Akauntabiliti",
      "Sumber Manusia",
      "SKOR", // component A subtotal
      "Pelaksanaan Inovasi",
      "SKOR", // component B subtotal
      "Pengurusan Pelanggan",
      "SKOR", // component C subtotal
      "PERATUS KESELURUHAN",
      "PENARAFAN",
      "KEDUDUKAN PTJ",
    ]);
  });

  it("carries component group labels for grouping", () => {
    const sheet = buildFormatSheet(buildFixture());
    const groupByHeader = new Map(sheet.columns.map((c) => [c.header, c.group]));
    expect(groupByHeader.get("Indeks Akauntabiliti")).toBe("A. KOMPONEN PENGURUSAN");
    expect(groupByHeader.get("Pelaksanaan Inovasi")).toBe("B. KOMPONEN TRANSFORMASI");
    expect(groupByHeader.get("Pengurusan Pelanggan")).toBe("C. KOMPONEN PENGURUSAN PELANGGAN");
    expect(groupByHeader.get("BIL.")).toBe("");
    expect(groupByHeader.get("PENARAFAN")).toBe("");
  });

  it("fills the PENERAJU-code row from peneraju_code (null for meta/subtotal)", () => {
    const sheet = buildFormatSheet(buildFixture());
    const penerajuByHeader = sheet.columns.map((c) => c.penerajuCode);
    expect(penerajuByHeader).toEqual([
      null, // BIL
      null, // NAMA PTJ
      "BAD",
      "PEND",
      null, // A subtotal
      "PEJ. TNCPI",
      null, // B subtotal
      null, // C1 has no peneraju code
      null, // C subtotal
      null, // Peratus
      null, // Penarafan
      null, // Kedudukan
    ]);
  });

  it("sorts data rows alphabetically by PTJ name with a 1-based BIL and real rank in KEDUDUKAN", () => {
    const sheet = buildFormatSheet(buildFixture());

    // "Bahagian Audit" sorts before "Fakulti Sains".
    expect(sheet.rows[0]!.values[0]).toBe(1); // BIL
    expect(sheet.rows[0]!.values[1]).toBe("Bahagian Audit");
    expect(sheet.rows[0]!.values[sheet.columns.length - 1]).toBe(1); // KEDUDUKAN = rank

    expect(sheet.rows[1]!.values[0]).toBe(2);
    expect(sheet.rows[1]!.values[1]).toBe("Fakulti Sains");
    expect(sheet.rows[1]!.values[sheet.columns.length - 1]).toBe(2);
  });

  it("blanks a missing criterion mark (null, not 0) and fills subtotals/meta", () => {
    const sheet = buildFormatSheet(buildFixture());

    // Row 0 = Bahagian Audit, which is missing A2 (column index 3).
    const audit = sheet.rows[0]!.values;
    expect(audit[2]).toBe(10); // A1
    expect(audit[3]).toBeNull(); // A2 missing -> blank
    expect(audit[4]).toBe(20); // A subtotal (componentA)
    expect(audit[5]).toBe(9); // B1
    expect(audit[6]).toBe(9); // B subtotal
    expect(audit[7]).toBe(6); // C1
    expect(audit[8]).toBe(6); // C subtotal
    expect(audit[9]).toBe(35); // Peratus (total)
    expect(audit[10]).toBe(5); // Penarafan (star)
  });

  it("includes the cycle name in the title", () => {
    const sheet = buildFormatSheet(buildFixture());
    expect(sheet.title).toContain("2025/2026");
  });
});
