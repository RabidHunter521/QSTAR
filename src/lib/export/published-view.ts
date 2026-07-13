// Plain in-memory view of a publication snapshot, shared by the two pure
// generators (excel.ts, pdf.ts) and by src/lib/db/queries.ts's
// getPublishedSnapshotView (which builds one of these from the DB). Kept
// dependency-free (no db/storage/next imports) so the generators stay
// pure and unit-testable without a live backend.

export type PublishedCriterionMark = {
  criterionId: string;
  criterionCode: string; // e.g. "A1"
  criterionName: string;
  componentCode: "A" | "B" | "C";
  rawScore: number;
  maxScore: number;
  countedInTotal: boolean;
};

export type PublishedPtjRow = {
  ptjId: string;
  ptjName: string;
  rank: number;
  componentA: number;
  componentB: number;
  componentC: number;
  total: number;
  star: number;
  criteria: PublishedCriterionMark[];
};

export type PublishedSnapshotView = {
  snapshotId: string;
  snapshotNumber: number;
  cycleName: string;
  // The ordered column set for the Excel (union of all criteria in the cycle,
  // sorted by componentCode then criterionCode), so every PTJ row has the same
  // columns even if a PTJ is missing a score. criterionName + penerajuCode
  // feed the C4 FORMAT sheet's sub-header and PENERAJU-code rows.
  criteriaColumns: {
    criterionId: string;
    criterionCode: string;
    criterionName: string;
    componentCode: "A" | "B" | "C";
    penerajuCode: string | null;
  }[];
  ptjRows: PublishedPtjRow[]; // ordered by rank ascending
};
