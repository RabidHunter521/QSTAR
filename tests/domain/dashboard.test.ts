import { describe, expect, it } from "vitest";
import { computeGlobalDashboardStats } from "../../src/lib/domain/dashboard";

describe("computeGlobalDashboardStats", () => {
  it("handles an empty snapshot with count 0, null highest/lowest, and an all-zero distribution", () => {
    const stats = computeGlobalDashboardStats([]);

    expect(stats.ptjCount).toBe(0);
    expect(stats.averageScore).toBe(0);
    expect(stats.highest).toBeNull();
    expect(stats.lowest).toBeNull();
    expect(stats.starDistribution).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
  });

  it("computes count, average, highest, lowest, and per-star tally for a mixed set", () => {
    const stats = computeGlobalDashboardStats([
      { total: 95.5, star: 5 },
      { total: 82.25, star: 4 },
      { total: 61, star: 2 },
      { total: 40, star: 1 },
    ]);

    expect(stats.ptjCount).toBe(4);
    expect(stats.averageScore).toBe(69.69); // (95.5 + 82.25 + 61 + 40) / 4 = 69.6875 -> 69.69
    expect(stats.highest).toEqual({ score: 95.5 });
    expect(stats.lowest).toEqual({ score: 40 });
    expect(stats.starDistribution).toEqual({ 1: 1, 2: 1, 3: 0, 4: 1, 5: 1 });

    const distributionSum = Object.values(stats.starDistribution).reduce((sum, n) => sum + n, 0);
    expect(distributionSum).toBe(stats.ptjCount);
  });

  it("rounds the average to two decimal places", () => {
    const stats = computeGlobalDashboardStats([
      { total: 70, star: 3 },
      { total: 70.01, star: 3 },
      { total: 70.02, star: 3 },
    ]);

    expect(stats.averageScore).toBe(70.01);
  });
});
