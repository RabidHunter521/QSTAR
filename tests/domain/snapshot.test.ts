import { expect, it } from "vitest";
import { computeCycleSnapshot } from "../../src/lib/domain/snapshot";
import { calculateComponentScores } from "../../src/lib/domain/scoring";

it("computes component totals and marks the two lowest Component B criteria as not counted", () => {
  const ptjs = [{ id: "ptj-1", name: "PTJ Satu" }];

  const criteria = [
    { criterionId: "a1", componentCode: "A" as const, maxScore: 10 },
    { criterionId: "a2", componentCode: "A" as const, maxScore: 10 },
    { criterionId: "a3", componentCode: "A" as const, maxScore: 10 },
    { criterionId: "a4", componentCode: "A" as const, maxScore: 10 },
    { criterionId: "a5", componentCode: "A" as const, maxScore: 10 },
    { criterionId: "a6", componentCode: "A" as const, maxScore: 10 },
    { criterionId: "b1", componentCode: "B" as const, maxScore: 10 },
    { criterionId: "b2", componentCode: "B" as const, maxScore: 10 },
    { criterionId: "b3", componentCode: "B" as const, maxScore: 10 },
    { criterionId: "b4", componentCode: "B" as const, maxScore: 10 },
    { criterionId: "b5", componentCode: "B" as const, maxScore: 10 },
    { criterionId: "c1", componentCode: "C" as const, maxScore: 10 },
    { criterionId: "c2", componentCode: "C" as const, maxScore: 10 },
    { criterionId: "c3", componentCode: "C" as const, maxScore: 10 },
  ];

  const aScores = [10, 9, 8, 7, 6, 5];
  const bScores = [10, 9, 8, 7, 6];
  const cScores = [4, 4, 2];

  const scores = [
    ...["a1", "a2", "a3", "a4", "a5", "a6"].map((criterionId, i) => ({
      ptjId: "ptj-1",
      criterionId,
      rawScore: aScores[i]!,
    })),
    ...["b1", "b2", "b3", "b4", "b5"].map((criterionId, i) => ({
      ptjId: "ptj-1",
      criterionId,
      rawScore: bScores[i]!,
    })),
    ...["c1", "c2", "c3"].map((criterionId, i) => ({
      ptjId: "ptj-1",
      criterionId,
      rawScore: cScores[i]!,
    })),
  ];

  const snapshot = computeCycleSnapshot({ ptjs, criteria, scores });
  const result = snapshot.results[0]!;

  const expectedA = aScores.reduce((sum, s) => sum + s, 0);
  const expectedC = cScores.reduce((sum, s) => sum + s, 0);

  expect(result.componentA).toBe(expectedA);
  expect(result.componentC).toBe(expectedC);
  expect(result.componentB).toBe(27); // 10 + 9 + 8

  // Cross-check componentB against calculateComponentScores for the same B set.
  const crossCheck = calculateComponentScores(
    ["b1", "b2", "b3", "b4", "b5"].map((criterionId, i) => ({
      componentCode: "B" as const,
      criterionId,
      score: bScores[i]!,
    })),
  );
  expect(result.componentB).toBe(crossCheck.componentB);

  const byId = new Map(result.criteria.map((c) => [c.criterionId, c]));

  // Every A/C criterion is counted.
  for (const id of ["a1", "a2", "a3", "a4", "a5", "a6", "c1", "c2", "c3"]) {
    expect(byId.get(id)!.countedInTotal).toBe(true);
  }

  // Top 3 B criteria (10, 9, 8 -> b1, b2, b3) are counted; the two
  // lowest (7, 6 -> b4, b5) are not.
  expect(byId.get("b1")!.countedInTotal).toBe(true);
  expect(byId.get("b2")!.countedInTotal).toBe(true);
  expect(byId.get("b3")!.countedInTotal).toBe(true);
  expect(byId.get("b4")!.countedInTotal).toBe(false);
  expect(byId.get("b5")!.countedInTotal).toBe(false);
});

it("breaks ties among equal Component B scores deterministically by criterionId", () => {
  const ptjs = [{ id: "ptj-1", name: "PTJ Satu" }];
  const criteria = [
    { criterionId: "b1", componentCode: "B" as const, maxScore: 10 },
    { criterionId: "b2", componentCode: "B" as const, maxScore: 10 },
    { criterionId: "b3", componentCode: "B" as const, maxScore: 10 },
    { criterionId: "b4", componentCode: "B" as const, maxScore: 10 },
    { criterionId: "b5", componentCode: "B" as const, maxScore: 10 },
  ];

  // [8, 8, 8, 8, 5]: four criteria tie at 8, one scores 5.
  const makeScores = (order: string[]) => {
    const scoreByCriterion: Record<string, number> = {
      b1: 8,
      b2: 8,
      b3: 8,
      b4: 8,
      b5: 5,
    };
    return order.map((criterionId) => ({
      ptjId: "ptj-1",
      criterionId,
      rawScore: scoreByCriterion[criterionId]!,
    }));
  };

  const snapshotInOrder = computeCycleSnapshot({
    ptjs,
    criteria,
    scores: makeScores(["b1", "b2", "b3", "b4", "b5"]),
  });
  const snapshotReversed = computeCycleSnapshot({
    ptjs,
    criteria,
    scores: makeScores(["b5", "b4", "b3", "b2", "b1"]),
  });

  const countedIn = (snapshot: typeof snapshotInOrder) =>
    snapshot.results[0]!.criteria.filter((c) => c.countedInTotal).map((c) => c.criterionId).sort();

  const countedOrder = countedIn(snapshotInOrder);
  const countedReversed = countedIn(snapshotReversed);

  // Exactly 3 counted, b5 (score 5) never counted, deterministic regardless
  // of input array order.
  expect(countedOrder).toHaveLength(3);
  expect(countedOrder).not.toContain("b5");
  expect(countedOrder).toEqual(countedReversed);
  expect(countedOrder).toEqual(["b1", "b2", "b3"]);

  // Component B total is 24 (8+8+8) regardless of which tied criteria
  // are chosen -- the numeric total is identical either way.
  expect(snapshotInOrder.results[0]!.componentB).toBe(24);
});

it("ranks PTJs by total descending, ties broken by name ascending, with no gaps", () => {
  const ptjs = [
    { id: "ptj-2", name: "Zeta" },
    { id: "ptj-1", name: "Alpha" },
    { id: "ptj-3", name: "Beta" },
  ];
  const criteria = [{ criterionId: "a1", componentCode: "A" as const, maxScore: 100 }];
  const scores = [
    { ptjId: "ptj-1", criterionId: "a1", rawScore: 90 },
    { ptjId: "ptj-2", criterionId: "a1", rawScore: 90 },
    { ptjId: "ptj-3", criterionId: "a1", rawScore: 80 },
  ];

  const snapshot = computeCycleSnapshot({ ptjs, criteria, scores });

  expect(snapshot.results.map((r) => r.ptjName)).toEqual(["Alpha", "Zeta", "Beta"]);
  expect(snapshot.results.map((r) => r.rank)).toEqual([1, 2, 3]);
});

it("delegates star bands to getStarBand", () => {
  const ptjs = [{ id: "ptj-1", name: "PTJ Tinggi" }];
  const criteria = [{ criterionId: "a1", componentCode: "A" as const, maxScore: 100 }];

  const high = computeCycleSnapshot({
    ptjs,
    criteria,
    scores: [{ ptjId: "ptj-1", criterionId: "a1", rawScore: 90 }],
  });
  expect(high.results[0]!.star).toBe(5);

  const low = computeCycleSnapshot({
    ptjs,
    criteria,
    scores: [{ ptjId: "ptj-1", criterionId: "a1", rawScore: 59.99 }],
  });
  expect(low.results[0]!.star).toBe(1);
});
