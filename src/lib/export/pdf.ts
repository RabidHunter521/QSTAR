// One-PTJ decision-slip PDF generator from a published snapshot view
// (src/lib/export/published-view.ts). Pure: no db/storage/next imports,
// so it is unit-tested directly (tests/export/pdf.test.ts) by parsing
// the produced bytes back with pdf-lib. The DB-touching caller is
// generateCycleOutputs (src/lib/db/commands.ts).
//
// The slip mirrors exactly what the PTJ dashboard (src/app/(app)/ptj/
// page.tsx) shows for a PTJ -- its score cards and "Pecahan Kriteria"
// table (item 4). Because pdf-lib cannot extract text back out of a
// generated PDF, the dashboard-parity content is built by the pure
// buildPtjSlipContent (unit-tested in tests/export/ptj-slip-content.test.ts)
// and generatePtjPdf only draws it.

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { componentLabelWithWeight } from "../domain/scoring";
import type { PublishedPtjRow, PublishedSnapshotView } from "./published-view";

export type PtjSlipScoreRow = { label: string; value: string };

export type PtjSlipCriterionRow = {
  code: string;
  name: string;
  component: "A" | "B" | "C";
  score: string;
  max: string;
  countedLabel: string;
};

export type PtjSlipContent = {
  ptjName: string;
  starLabel: string;
  cycleName: string;
  scoreRows: PtjSlipScoreRow[];
  criteriaRows: PtjSlipCriterionRow[];
};

// Build the slip's content model, mirroring the PTJ dashboard 1:1: the
// score cards (Jumlah Skor, Kedudukan, then the three weighted components)
// and the "Pecahan Kriteria" table. Values use the same toFixed(2)
// formatting and the same componentLabelWithWeight labels the dashboard
// uses, so the slip and the dashboard can never drift.
export function buildPtjSlipContent(
  view: PublishedSnapshotView,
  ptjId: string,
): PtjSlipContent {
  const ptj: PublishedPtjRow | undefined = view.ptjRows.find((row) => row.ptjId === ptjId);
  if (!ptj) {
    throw new Error(`PTJ "${ptjId}" tidak wujud dalam snapshot ini.`);
  }

  const scoreRows: PtjSlipScoreRow[] = [
    { label: "Jumlah Skor (%)", value: ptj.total.toFixed(2) },
    { label: "Kedudukan", value: `${ptj.rank} / ${view.ptjRows.length}` },
    { label: componentLabelWithWeight("A"), value: ptj.componentA.toFixed(2) },
    { label: componentLabelWithWeight("B"), value: ptj.componentB.toFixed(2) },
    { label: componentLabelWithWeight("C"), value: ptj.componentC.toFixed(2) },
  ];

  const criteriaRows: PtjSlipCriterionRow[] = ptj.criteria.map((mark) => ({
    code: mark.criterionCode,
    name: mark.criterionName,
    component: mark.componentCode,
    score: mark.rawScore.toFixed(2),
    max: mark.maxScore.toFixed(2),
    // Same wording as the dashboard "Dikira dalam Jumlah" column.
    countedLabel: mark.countedInTotal ? "Ya" : "Tidak (dikecualikan)",
  }));

  return {
    ptjName: ptj.ptjName,
    starLabel: `${ptj.star} bintang`,
    cycleName: view.cycleName,
    scoreRows,
    criteriaRows,
  };
}

const PAGE_WIDTH = 595.28; // A4 portrait, points.
const PAGE_HEIGHT = 841.89;
const MARGIN = 50;
const LINE_HEIGHT = 16;

type Cursor = { page: PDFPage; y: number };

function newPage(doc: PDFDocument): Cursor {
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  return { page, y: PAGE_HEIGHT - MARGIN };
}

function drawLine(
  doc: PDFDocument,
  cursor: Cursor,
  text: string,
  font: PDFFont,
  size: number,
): Cursor {
  let { page, y } = cursor;

  if (y - LINE_HEIGHT < MARGIN) {
    ({ page, y } = newPage(doc));
  }

  page.drawText(text, { x: MARGIN, y, size, font, color: rgb(0, 0, 0) });
  return { page, y: y - LINE_HEIGHT };
}

export async function generatePtjPdf(
  view: PublishedSnapshotView,
  ptjId: string,
): Promise<Uint8Array> {
  const content = buildPtjSlipContent(view, ptjId);

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);

  let cursor = newPage(doc);

  // Header: PTJ name + star, then the Sesi Penilaian -- mirrors the
  // dashboard heading (ownResult.ptjName with its star badge).
  cursor = drawLine(doc, cursor, content.ptjName, boldFont, 16);
  cursor = drawLine(doc, cursor, `Penarafan: ${content.starLabel}`, font, 12);
  cursor = drawLine(doc, cursor, `Sesi Penilaian: ${content.cycleName}`, font, 11);
  cursor = drawLine(doc, cursor, "", font, 11);

  // Score cards.
  cursor = drawLine(doc, cursor, "Skor", boldFont, 13);
  for (const row of content.scoreRows) {
    cursor = drawLine(doc, cursor, `${row.label}: ${row.value}`, font, 11);
  }
  cursor = drawLine(doc, cursor, "", font, 11);

  // Pecahan Kriteria: one line per criterion carrying every dashboard
  // column. The excluded Component B criteria (PRD 8.4) stay visible via
  // countedLabel.
  cursor = drawLine(doc, cursor, "Pecahan Kriteria", boldFont, 13);
  for (const row of content.criteriaRows) {
    cursor = drawLine(
      doc,
      cursor,
      `${row.code} - ${row.name} [${row.component}]: ${row.score}/${row.max}  (${row.countedLabel})`,
      font,
      10,
    );
  }

  const bytes = await doc.save();
  return bytes;
}
