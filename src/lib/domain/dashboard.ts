// Pure aggregate helper for the global (Keseluruhan UPM) dashboard.
// Deliberately dependency-free (no db/next imports) so it can be
// unit-tested without a live backend, same pattern as scoring.ts and
// snapshot.ts. Never reimplements the star scale -- getStarBand
// (./scoring) is the single source of truth for which band a total
// falls into; this module only tallies stars that were already
// assigned (by the published snapshot's star_rating, itself computed
// via getStarBand at publish time).

export type GlobalDashboardStats = {
  ptjCount: number;
  averageScore: number; // mean total, rounded to 2 dp (0 when there are no rows)
  highest: { score: number } | null;
  lowest: { score: number } | null;
  starDistribution: Record<1 | 2 | 3 | 4 | 5, number>; // count of PTJs per star band
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeGlobalDashboardStats(
  rows: { total: number; star: 1 | 2 | 3 | 4 | 5 }[]
): GlobalDashboardStats {
  const starDistribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  if (rows.length === 0) {
    return {
      ptjCount: 0,
      averageScore: 0,
      highest: null,
      lowest: null,
      starDistribution,
    };
  }

  let sum = 0;
  let highest = rows[0]?.total ?? -Infinity;
  let lowest = rows[0]?.total ?? Infinity;

  for (const row of rows) {
    sum += row.total;
    if (row.total > highest) highest = row.total;
    if (row.total < lowest) lowest = row.total;
    starDistribution[row.star] += 1;
  }

  return {
    ptjCount: rows.length,
    averageScore: round2(sum / rows.length),
    highest: { score: highest },
    lowest: { score: lowest },
    starDistribution,
  };
}
