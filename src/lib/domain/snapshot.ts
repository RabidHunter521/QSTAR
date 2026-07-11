// Pure computation of a cycle's publication snapshot: per-PTJ component
// A/B/C totals (Component B applying the "top 3 of 5" rule per PTJ),
// per-criterion counted-in-total flags, rank, and star band. No db/
// storage/next imports -- this is unit-tested directly (Task 7); the
// DB-touching publishCycle command (src/lib/db/commands.ts) feeds it
// data read inside a transaction and persists the result as-is.

import { rankPtjResults, type ComponentCode } from "./scoring";

export type SnapshotCriterion = {
  criterionId: string;
  componentCode: ComponentCode; // "A" | "B" | "C"
  maxScore: number;
};

export type SnapshotScore = {
  ptjId: string;
  criterionId: string;
  rawScore: number;
};

export type ComputeCycleSnapshotInput = {
  ptjs: { id: string; name: string }[];
  criteria: SnapshotCriterion[];
  scores: SnapshotScore[]; // every score across every criterion for the cycle
};

export type SnapshotCriterionResult = {
  criterionId: string;
  rawScore: number;
  maxScore: number;
  countedInTotal: boolean;
};

export type SnapshotPtjResult = {
  ptjId: string;
  ptjName: string;
  componentA: number;
  componentB: number;
  componentC: number;
  total: number;
  star: 1 | 2 | 3 | 4 | 5;
  rank: number;
  criteria: SnapshotCriterionResult[];
};

export type CycleSnapshot = { results: SnapshotPtjResult[] }; // ordered by rank

// Number of Component B criteria that count toward the total ("top 3 of
// five", PRD section 6). The remaining B criteria stay visible on the
// slip but are excluded from the total (published_criterion_results.
// counted_in_total = false).
const COMPONENT_B_COUNTED = 3;

export function computeCycleSnapshot(input: ComputeCycleSnapshotInput): CycleSnapshot {
  const criterionById = new Map(input.criteria.map((c) => [c.criterionId, c]));

  // Per-PTJ component totals + per-criterion counted flags.
  const perPtj = input.ptjs.map((ptj) => {
    const ptjScores = input.scores.filter((s) => s.ptjId === ptj.id);

    const bEntries = ptjScores
      .filter((s) => criterionById.get(s.criterionId)?.componentCode === "B")
      // deterministic order: score desc, then criterionId asc for a stable
      // tie-break so WHICH B-criterion is "counted" is reproducible even
      // when two share the boundary score (the numeric total is identical
      // either way).
      .sort((a, b) => b.rawScore - a.rawScore || a.criterionId.localeCompare(b.criterionId));

    const countedBIds = new Set(bEntries.slice(0, COMPONENT_B_COUNTED).map((s) => s.criterionId));

    let componentA = 0;
    let componentB = 0;
    let componentC = 0;

    const criteria: SnapshotCriterionResult[] = ptjScores.map((s) => {
      const meta = criterionById.get(s.criterionId);
      const componentCode = meta?.componentCode;
      let countedInTotal = true;

      if (componentCode === "A") componentA += s.rawScore;
      else if (componentCode === "C") componentC += s.rawScore;
      else if (componentCode === "B") {
        countedInTotal = countedBIds.has(s.criterionId);
        if (countedInTotal) componentB += s.rawScore;
      }

      return {
        criterionId: s.criterionId,
        rawScore: s.rawScore,
        maxScore: meta?.maxScore ?? 0,
        countedInTotal,
      };
    });

    return {
      ptjId: ptj.id,
      ptjName: ptj.name,
      componentA,
      componentB,
      componentC,
      total: componentA + componentB + componentC,
      criteria,
    };
  });

  // Rank + star via the existing scoring helper (total desc, name asc).
  const ranked = rankPtjResults(
    perPtj.map((p) => ({ ptjId: p.ptjId, ptjName: p.ptjName, total: p.total })),
  );
  const rankByPtj = new Map(ranked.map((r) => [r.ptjId, r]));

  const results = perPtj
    .map((p) => {
      const r = rankByPtj.get(p.ptjId)!;
      return { ...p, rank: r.rank, star: r.star };
    })
    .sort((a, b) => a.rank - b.rank);

  return { results };
}
