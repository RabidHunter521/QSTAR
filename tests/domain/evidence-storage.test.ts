import { expect, it } from "vitest";
import { canSubmitCriterion } from "../../src/lib/storage/evidence-storage";

it("allows submission only with all 71 scores and evidence uploaded", () => {
  expect(canSubmitCriterion(71, true)).toBe(true);
});

it("rejects submission with fewer than 71 scores", () => {
  expect(canSubmitCriterion(70, true)).toBe(false);
});

it("rejects submission with no evidence uploaded", () => {
  expect(canSubmitCriterion(71, false)).toBe(false);
});
