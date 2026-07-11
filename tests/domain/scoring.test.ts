import { describe, expect, it } from "vitest";
import { calculateComponentScores, getStarBand, rankPtjResults } from "../../src/lib/domain/scoring";

it("calculates A as six criteria, B as top three of five, and C as ten marks", () => {
  const totals = calculateComponentScores([
    { componentCode: "A", criterionId: "a1", score: 10 },
    { componentCode: "A", criterionId: "a2", score: 9 },
    { componentCode: "A", criterionId: "a3", score: 8 },
    { componentCode: "A", criterionId: "a4", score: 7 },
    { componentCode: "A", criterionId: "a5", score: 6 },
    { componentCode: "A", criterionId: "a6", score: 5 },
    { componentCode: "B", criterionId: "b1", score: 10 },
    { componentCode: "B", criterionId: "b2", score: 9 },
    { componentCode: "B", criterionId: "b3", score: 8 },
    { componentCode: "B", criterionId: "b4", score: 7 },
    { componentCode: "B", criterionId: "b5", score: 6 },
    { componentCode: "C", criterionId: "c1", score: 4 },
    { componentCode: "C", criterionId: "c2", score: 4 },
    { componentCode: "C", criterionId: "c3", score: 2 },
  ]);

  expect(totals.componentA).toBe(45);
  expect(totals.componentB).toBe(27);
  expect(totals.componentC).toBe(10);
  expect(totals.total).toBe(82);
});

it("uses the approved five-band star scale", () => {
  expect(getStarBand(59.99)).toBe(1);
  expect(getStarBand(60)).toBe(2);
  expect(getStarBand(69.99)).toBe(2);
  expect(getStarBand(70)).toBe(3);
  expect(getStarBand(80)).toBe(4);
  expect(getStarBand(90)).toBe(5);
});

it("sorts ranking by score descending then PTJ name alphabetically", () => {
  const ranked = rankPtjResults([
    { ptjId: "2", ptjName: "Zeta", total: 90 },
    { ptjId: "1", ptjName: "Alpha", total: 90 },
    { ptjId: "3", ptjName: "Beta", total: 80 },
  ]);

  expect(ranked.map((row) => row.ptjName)).toEqual(["Alpha", "Zeta", "Beta"]);
  expect(ranked.map((row) => row.rank)).toEqual([1, 2, 3]);
});
