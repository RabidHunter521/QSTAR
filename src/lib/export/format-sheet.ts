// Pure builder for the official FORMAT sheet (Phase C4), modelled on the
// reference workbook's "FORMAT 20252026" sheet. Dependency-free (no
// db/storage/next imports) and consumed by BOTH the Excel generator
// (excel.ts) and the on-screen FORMAT display
// (/pentadbir/kelulusan/page.tsx), so the two can never drift -- same
// split as Phase B's buildPtjSlipContent. Unit-tested directly
// (tests/export/format-sheet.test.ts).

import type { PublishedSnapshotView } from "./published-view";

// One column of the FORMAT sheet. `group` is the merged component-group
// header ("" for the BIL/NAMA PTJ/Peratus/Penarafan/Kedudukan meta
// columns); `header` is the per-criterion name, a subtotal label, or a
// meta label; `penerajuCode` fills the PENERAJU-code row (null for meta
// and subtotal columns).
export type FormatColumn = {
  group: string;
  header: string;
  penerajuCode: string | null;
};

// One data row, values aligned 1:1 with `columns`. A criterion cell is
// null (blank, NOT 0) when that PTJ has no mark for the criterion.
export type FormatRow = { values: (string | number | null)[] };

export type FormatSheet = {
  title: string;
  columns: FormatColumn[];
  rows: FormatRow[];
};

// A/B/C always render in this order with these fixed institutional group
// labels (the domain guarantees exactly these three components).
const COMPONENT_ORDER: ("A" | "B" | "C")[] = ["A", "B", "C"];
const COMPONENT_GROUP_LABEL: Record<"A" | "B" | "C", string> = {
  A: "A. KOMPONEN PENGURUSAN",
  B: "B. KOMPONEN TRANSFORMASI",
  C: "C. KOMPONEN PENGURUSAN PELANGGAN",
};

export function buildFormatSheet(view: PublishedSnapshotView): FormatSheet {
  // Components that actually have criteria, in A,B,C order. A component
  // with no criteria contributes neither its criterion columns nor a
  // subtotal column.
  const presentComponents = COMPONENT_ORDER.filter((component) =>
    view.criteriaColumns.some((column) => column.componentCode === component),
  );

  const columns: FormatColumn[] = [
    { group: "", header: "BIL.", penerajuCode: null },
    { group: "", header: "NAMA PTJ", penerajuCode: null },
  ];

  // Track, per component, the ordered criterion ids so each data row can
  // line its marks up with the columns built here.
  const componentCriterionIds: Record<"A" | "B" | "C", string[]> = { A: [], B: [], C: [] };

  for (const component of presentComponents) {
    const groupLabel = COMPONENT_GROUP_LABEL[component];
    const componentColumns = view.criteriaColumns.filter((column) => column.componentCode === component);

    for (const column of componentColumns) {
      componentCriterionIds[component].push(column.criterionId);
      columns.push({ group: groupLabel, header: column.criterionName, penerajuCode: column.penerajuCode });
    }

    // Per-component subtotal column.
    columns.push({ group: groupLabel, header: "SKOR", penerajuCode: null });
  }

  columns.push(
    { group: "", header: "PERATUS KESELURUHAN", penerajuCode: null },
    { group: "", header: "PENARAFAN", penerajuCode: null },
    { group: "", header: "KEDUDUKAN PTJ", penerajuCode: null },
  );

  // Data rows sorted alphabetically by PTJ name (ms-MY), consistent with
  // C3's item-7 numbering; BIL. is the 1-based running index, KEDUDUKAN
  // carries the actual computed rank.
  const sortedPtjRows = [...view.ptjRows].sort((a, b) => a.ptjName.localeCompare(b.ptjName, "ms-MY"));

  const subtotalByComponent: Record<"A" | "B" | "C", (row: PublishedSnapshotView["ptjRows"][number]) => number> = {
    A: (row) => row.componentA,
    B: (row) => row.componentB,
    C: (row) => row.componentC,
  };

  const rows: FormatRow[] = sortedPtjRows.map((ptj, index) => {
    const rawScoreByCriterionId = new Map(ptj.criteria.map((mark) => [mark.criterionId, mark.rawScore]));

    const values: (string | number | null)[] = [index + 1, ptj.ptjName];

    for (const component of presentComponents) {
      for (const criterionId of componentCriterionIds[component]) {
        // Blank (null), not 0, when this PTJ has no mark for the criterion.
        values.push(rawScoreByCriterionId.get(criterionId) ?? null);
      }
      values.push(subtotalByComponent[component](ptj));
    }

    values.push(ptj.total, ptj.star, ptj.rank);
    return { values };
  });

  return {
    title: `SISTEM PENARAFAN BINTANG PENGURUSAN PENTADBIRAN UPM — ${view.cycleName}`,
    columns,
    rows,
  };
}
