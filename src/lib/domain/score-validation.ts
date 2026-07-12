// Shared score-value validation, used by both the client-side
// ScoreTable component (src/components/score-table.tsx, for inline
// feedback as the Peneraju types) and the Peneraju criterion Server
// Actions (src/app/(app)/peneraju/[criterionId]/actions.ts, for the
// server-side re-validation that must never trust the client alone --
// same two-layer pattern Task 3 established for the login form).
//
// Kept in src/lib/domain (a plain module, no "use client"/"use server"
// directive) rather than inside score-table.tsx, because a Server
// Action module cannot import a plain function from a "use client"
// file.

export function validateScoreValue(rawValue: string, maxScore: number): string | null {
  const trimmed = rawValue.trim();

  if (trimmed === "") {
    return "Wajib diisi.";
  }

  const parsed = Number(trimmed);

  if (!Number.isFinite(parsed)) {
    return "Mesti nombor.";
  }

  if (parsed < 0) {
    return "Tidak boleh negatif.";
  }

  if (parsed > maxScore) {
    return `Tidak boleh melebihi markah maksimum (${maxScore}).`;
  }

  // Max 2 decimal places, by numeric value: trailing zeros are ignored
  // (8.230 equals 8.23 and is accepted); only values that genuinely need
  // more than 2 decimals (8.234, 0.005) are rejected.
  if (Math.abs(parsed - Number(parsed.toFixed(2))) > 1e-9) {
    return "Maksimum 2 tempat perpuluhan.";
  }

  return null;
}
