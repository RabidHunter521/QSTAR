// One-PTJ decision-slip PDF generator from a published snapshot view
// (src/lib/export/published-view.ts). Pure: no db/storage/next imports,
// so it is unit-tested directly (tests/export/pdf.test.ts) by parsing
// the produced bytes back with pdf-lib. The DB-touching caller is
// generateCycleOutputs (src/lib/db/commands.ts).

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { PublishedPtjRow, PublishedSnapshotView } from "./published-view";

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
  const ptj: PublishedPtjRow | undefined = view.ptjRows.find((row) => row.ptjId === ptjId);
  if (!ptj) {
    throw new Error(`PTJ "${ptjId}" tidak wujud dalam snapshot ini.`);
  }

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);

  let cursor = newPage(doc);

  cursor = drawLine(doc, cursor, ptj.ptjName, boldFont, 16);
  cursor = drawLine(doc, cursor, `Kitaran: ${view.cycleName}`, font, 11);
  cursor = drawLine(
    doc,
    cursor,
    `Snapshot #${view.snapshotNumber} (ID: ${view.snapshotId})`,
    font,
    9,
  );
  cursor = drawLine(doc, cursor, "", font, 11);

  cursor = drawLine(doc, cursor, `Ranking: ${ptj.rank}`, font, 12);
  cursor = drawLine(doc, cursor, `Jumlah markah: ${ptj.total}`, font, 12);
  cursor = drawLine(doc, cursor, `Penarafan bintang: ${ptj.star}`, font, 12);
  cursor = drawLine(doc, cursor, "", font, 11);

  cursor = drawLine(doc, cursor, "Pecahan komponen", boldFont, 13);
  cursor = drawLine(doc, cursor, `Pengurusan: ${ptj.componentA}`, font, 11);
  cursor = drawLine(doc, cursor, `Transformasi: ${ptj.componentB}`, font, 11);
  cursor = drawLine(doc, cursor, `Pengurusan Pelanggan: ${ptj.componentC}`, font, 11);
  cursor = drawLine(doc, cursor, "", font, 11);

  cursor = drawLine(doc, cursor, "Pecahan kriteria", boldFont, 13);
  for (const mark of ptj.criteria) {
    // PRD 8.4: the excluded Component B criteria must stay visible on
    // the slip even though they don't count toward the total.
    const suffix = mark.countedInTotal ? "" : " (tidak dikira dalam jumlah)";
    cursor = drawLine(
      doc,
      cursor,
      `${mark.criterionCode} - ${mark.criterionName}: ${mark.rawScore}/${mark.maxScore}${suffix}`,
      font,
      10,
    );
  }

  const bytes = await doc.save();
  return bytes;
}
