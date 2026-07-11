export type ComponentCode = "A" | "B" | "C";

export type CriterionScore = {
  componentCode: ComponentCode;
  criterionId: string;
  score: number;
};

export type ComponentTotals = {
  componentA: number;
  componentB: number;
  componentC: number;
  total: number;
};

export type PtjTotal = {
  ptjId: string;
  ptjName: string;
  total: number;
};

export type RankedPtjResult = PtjTotal & {
  rank: number;
  star: 1 | 2 | 3 | 4 | 5;
};

export function calculateComponentScores(criteriaScores: CriterionScore[]): ComponentTotals {
  const componentA = criteriaScores
    .filter((score) => score.componentCode === "A")
    .reduce((sum, item) => sum + item.score, 0);

  const bScores = criteriaScores
    .filter((score) => score.componentCode === "B")
    .map((score) => score.score)
    .sort((a, b) => b - a);

  const componentB = bScores.slice(0, 3).reduce((sum, score) => sum + score, 0);

  const componentC = criteriaScores
    .filter((score) => score.componentCode === "C")
    .reduce((sum, item) => sum + item.score, 0);

  return {
    componentA,
    componentB,
    componentC,
    total: componentA + componentB + componentC,
  };
}

export function getStarBand(totalScore: number): 1 | 2 | 3 | 4 | 5 {
  if (totalScore >= 90) return 5;
  if (totalScore >= 80) return 4;
  if (totalScore >= 70) return 3;
  if (totalScore >= 60) return 2;
  return 1;
}

export function rankPtjResults(results: PtjTotal[]): RankedPtjResult[] {
  return [...results]
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return a.ptjName.localeCompare(b.ptjName, "ms");
    })
    .map((result, index) => ({
      ...result,
      rank: index + 1,
      star: getStarBand(result.total),
    }));
}
