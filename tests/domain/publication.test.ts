import { describe, expect, it } from "vitest";
import { canPublishCycle } from "../../src/lib/domain/publication";

it("blocks publication when any criterion is not approved or locked", () => {
  const decision = canPublishCycle({
    cycleId: "cycle-1",
    criteria: [
      { criterionId: "a1", status: "approved" },
      { criterionId: "a2", status: "submitted" },
      { criterionId: "a3", status: "locked" },
    ],
  });

  expect(decision.canPublish).toBe(false);
  if (!decision.canPublish) {
    expect(decision.blockingCriterionIds).toEqual(["a2"]);
  }
});

it("blocks publication when a criterion is draft or returned", () => {
  const draft = canPublishCycle({
    cycleId: "cycle-1",
    criteria: [{ criterionId: "a1", status: "draft" }],
  });
  const returned = canPublishCycle({
    cycleId: "cycle-1",
    criteria: [{ criterionId: "a1", status: "returned" }],
  });

  expect(draft.canPublish).toBe(false);
  expect(returned.canPublish).toBe(false);
});

it("blocks publication when the cycle has no criteria at all", () => {
  const decision = canPublishCycle({ cycleId: "cycle-1", criteria: [] });
  expect(decision.canPublish).toBe(false);
});

it("allows publication once every criterion is approved or locked", () => {
  const decision = canPublishCycle({
    cycleId: "cycle-1",
    criteria: [
      { criterionId: "a1", status: "approved" },
      { criterionId: "a2", status: "locked" },
    ],
  });

  expect(decision.canPublish).toBe(true);
});
