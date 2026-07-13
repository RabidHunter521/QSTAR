import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { generatePtjPdf } from "../../src/lib/export/pdf";
import type { PublishedSnapshotView } from "../../src/lib/export/published-view";

// pdf-lib can't easily extract text back out of a generated PDF, so the
// honest testable bound here is "parses back as a valid PDF with at
// least one page and a non-trivial byte size" -- we do NOT fake a text
// assertion. The excluded-Component-B-criteria requirement (PRD 8.4) is
// exercised by the fixture (criterion b2 has countedInTotal: false) but
// can only be asserted by inspection, not by an automated text check
// here.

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
            criterionId: "b1",
            criterionCode: "B1",
            criterionName: "Kriteria B1",
            componentCode: "B",
            rawScore: 8,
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

describe("generatePtjPdf", () => {
  it("produces a parseable, non-trivial PDF for a known PTJ", async () => {
    const view = buildFixture();
    const bytes = await generatePtjPdf(view, "ptj-1");

    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.byteLength).toBeGreaterThan(500);

    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
  });

  it("throws for a ptjId not present in the view", async () => {
    const view = buildFixture();
    await expect(generatePtjPdf(view, "not-a-real-ptj")).rejects.toThrow();
  });
});
