import { describe, expect, it } from "vitest";
import { validateScoreValue } from "../../src/lib/domain/score-validation";

describe("validateScoreValue", () => {
  it("accepts a valid whole number and one/two-decimal values", () => {
    expect(validateScoreValue("8", 10)).toBeNull();
    expect(validateScoreValue("8.2", 10)).toBeNull();
    expect(validateScoreValue("8.23", 10)).toBeNull();
  });

  it("accepts trailing zeros that resolve to <= 2 decimals", () => {
    expect(validateScoreValue("8.230", 10)).toBeNull();
    expect(validateScoreValue("8.200", 10)).toBeNull();
  });

  it("rejects values with more than 2 decimal places", () => {
    expect(validateScoreValue("8.234", 10)).toBe("Maksimum 2 tempat perpuluhan.");
    expect(validateScoreValue("0.005", 10)).toBe("Maksimum 2 tempat perpuluhan.");
  });

  it("still enforces the existing rules", () => {
    expect(validateScoreValue("", 10)).toBe("Wajib diisi.");
    expect(validateScoreValue("abc", 10)).toBe("Mesti nombor.");
    expect(validateScoreValue("-1", 10)).toBe("Tidak boleh negatif.");
    expect(validateScoreValue("11", 10)).toBe("Tidak boleh melebihi markah maksimum (10).");
  });
});
