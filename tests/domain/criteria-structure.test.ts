import { describe, expect, it } from "vitest";
import {
  validateComponentTotals,
  isCycleStructureEditable,
} from "../../src/lib/domain/criteria-structure";

describe("validateComponentTotals", () => {
  it("sums all criteria when countsTopN is null (A/C rule)", () => {
    const result = validateComponentTotals(
      { componentCode: "A", maxScore: 60, countsTopN: null },
      [{ maxScore: 10 }, { maxScore: 10 }, { maxScore: 10 }, { maxScore: 10 }, { maxScore: 10 }, { maxScore: 10 }],
    );
    expect(result).toEqual({ componentCode: "A", configuredMax: 60, requiredMax: 60, valid: true });
  });

  it("flags a component whose criteria do not sum to the required max", () => {
    const result = validateComponentTotals(
      { componentCode: "C", maxScore: 10, countsTopN: null },
      [{ maxScore: 4 }, { maxScore: 4 }],
    );
    expect(result.configuredMax).toBe(8);
    expect(result.valid).toBe(false);
  });

  it("uses only the top-N criteria for component B (top 3 of 5)", () => {
    const result = validateComponentTotals(
      { componentCode: "B", maxScore: 30, countsTopN: 3 },
      [{ maxScore: 10 }, { maxScore: 10 }, { maxScore: 10 }, { maxScore: 10 }, { maxScore: 10 }],
    );
    expect(result).toEqual({ componentCode: "B", configuredMax: 30, requiredMax: 30, valid: true });
  });

  it("is invalid for B when fewer than N criteria exist", () => {
    const result = validateComponentTotals(
      { componentCode: "B", maxScore: 30, countsTopN: 3 },
      [{ maxScore: 10 }, { maxScore: 10 }],
    );
    expect(result.configuredMax).toBe(20);
    expect(result.valid).toBe(false);
  });
});

describe("isCycleStructureEditable", () => {
  it("allows editing a draft/active cycle with no snapshot", () => {
    expect(isCycleStructureEditable("draft", false)).toBe(true);
    expect(isCycleStructureEditable("active", false)).toBe(true);
  });

  it("freezes once a snapshot exists or the cycle is locked/published/archived", () => {
    expect(isCycleStructureEditable("active", true)).toBe(false);
    expect(isCycleStructureEditable("locked", false)).toBe(false);
    expect(isCycleStructureEditable("published", false)).toBe(false);
    expect(isCycleStructureEditable("archived", false)).toBe(false);
  });
});
