import { describe, expect, it } from "vitest";
import { buildPtjSlipContent } from "../../src/lib/export/pdf";
import type { PublishedSnapshotView } from "../../src/lib/export/published-view";

function buildFixture(): PublishedSnapshotView {
  return {
    snapshotId: "22222222-2222-2222-2222-222222222222",
    snapshotNumber: 1,
    cycleName: "2025/2026",
    criteriaColumns: [
      { criterionId: "a1", criterionCode: "A1", criterionName: "Kriteria A1", componentCode: "A", penerajuCode: null },
      { criterionId: "b1", criterionCode: "B1", criterionName: "Kriteria B1", componentCode: "B", penerajuCode: null },
      { criterionId: "b2", criterionCode: "B2", criterionName: "Kriteria B2", componentCode: "B", penerajuCode: null },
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
            criterionId: "b2",
            criterionCode: "B2",
            criterionName: "Kriteria B2 (tidak dikira)",
            componentCode: "B",
            rawScore: 2,
            maxScore: 10,
            countedInTotal: false,
          },
        ],
      },
    ],
  };
}

describe("buildPtjSlipContent", () => {
  it("mirrors the PTJ dashboard: header, score cards, and Pecahan Kriteria", () => {
    const content = buildPtjSlipContent(buildFixture(), "ptj-1");

    expect(content.ptjName).toBe("Fakulti Sains");
    expect(content.starLabel).toBe("5 bintang");
    expect(content.cycleName).toBe("2025/2026");

    // Score rows in dashboard card order, values to 2 decimals, weighted
    // component labels.
    expect(content.scoreRows).toEqual([
      { label: "Jumlah Skor (%)", value: "23.00" },
      { label: "Kedudukan", value: "1 / 1" },
      { label: "Komponen A (Pengurusan) — 60%", value: "10.00" },
      { label: "Komponen B (Transformasi) — 30%", value: "8.00" },
      { label: "Komponen C (Pengurusan Pelanggan) — 10%", value: "5.00" },
    ]);

    // Pecahan Kriteria rows, matching the dashboard table columns.
    expect(content.criteriaRows).toEqual([
      {
        code: "A1",
        name: "Kriteria A1",
        component: "A",
        score: "10.00",
        max: "10.00",
        countedLabel: "Ya",
      },
      {
        code: "B2",
        name: "Kriteria B2 (tidak dikira)",
        component: "B",
        score: "2.00",
        max: "10.00",
        countedLabel: "Tidak (dikecualikan)",
      },
    ]);
  });

  it("throws for a ptjId not present in the view", () => {
    expect(() => buildPtjSlipContent(buildFixture(), "nope")).toThrow();
  });
});
