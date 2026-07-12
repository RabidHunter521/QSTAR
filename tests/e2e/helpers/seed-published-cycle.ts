// Programmatic setup for the "published-state views" e2e assertions
// (brief's test block 5). Driving all 14 criteria x 71 PTJ through the
// UI just to get to a published snapshot is impractical for a repeated
// test run, so this helper instead:
//
//   1. force-fills scores + 'approved' status directly (bypassing the
//      workflow state machine -- see tests/e2e/helpers/db.ts) for every
//      criterion EXCEPT the one the UI-driven Peneraju/review tests
//      already pushed to 'approved' for real (excludeCriterionId).
//   2. calls the app's OWN publishCycle + generateCycleOutputs commands
//      (src/lib/db/commands.ts) -- not a reimplementation -- so the
//      resulting snapshot, Excel, and PDF slips are produced by the
//      exact same code path a real Pentadbir publish click runs.
//
// This satisfies the brief's "use the app's own domain layer... to
// drive a full cycle to a published snapshot" guidance for test block 5
// without needing 14x71 manual UI entries.

import { publishCycle, generateCycleOutputs } from "../../../src/lib/db/commands";
import {
  getAllActivePtjs,
  getAllCriteriaForCycle,
  forceCriterionStatus,
  upsertScoresBatch,
} from "./db";

export type SeedPublishedCycleInput = {
  cycleId: string;
  actorUserId: string;
  /** A criterion already driven to 'approved' via the real UI/Server Actions -- left untouched here. */
  excludeCriterionId: string;
};

export type SeedPublishedCycleResult = { snapshotId: string; snapshotNumber: number };

// Deterministic, varied, always-valid (0..maxScore) score per PTJ so the
// resulting ranking has real spread (not every PTJ tied) without being
// random/flaky between runs.
function scoreForPtj(maxScore: number, ptjIndex: number): number {
  const ratio = 0.55 + ((ptjIndex * 7) % 40) / 100; // spread across ~0.55..0.94
  return Math.round(maxScore * ratio * 100) / 100;
}

export async function seedPublishedCycle(
  input: SeedPublishedCycleInput,
): Promise<SeedPublishedCycleResult> {
  const [criteria, ptjs] = await Promise.all([
    getAllCriteriaForCycle(input.cycleId),
    getAllActivePtjs(),
  ]);

  const otherCriteria = criteria.filter((c) => c.id !== input.excludeCriterionId);

  for (const criterion of otherCriteria) {
    const scores = ptjs.map((ptj, index) => ({
      ptjId: ptj.id,
      score: scoreForPtj(criterion.maxScore, index),
    }));
    await upsertScoresBatch(input.cycleId, criterion.id, scores, input.actorUserId);
    await forceCriterionStatus(input.cycleId, criterion.id, "approved");
  }

  const { snapshotId, snapshotNumber } = await publishCycle({
    cycleId: input.cycleId,
    actorUserId: input.actorUserId,
  });
  await generateCycleOutputs({ snapshotId, actorUserId: input.actorUserId });

  return { snapshotId, snapshotNumber };
}
