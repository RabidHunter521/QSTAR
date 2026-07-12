export type CriterionPublicationStatus =
  | "draft"
  | "submitted"
  | "returned"
  | "approved"
  | "locked";

export type CyclePublicationState = {
  cycleId: string;
  criteria: Array<{ criterionId: string; status: CriterionPublicationStatus }>;
  // Optional structural gate (Pentadbir criteria-authoring feature). When
  // provided, every component must be valid before publication; existing
  // callers that omit it keep today's behavior.
  componentValidity?: Array<{ componentCode: "A" | "B" | "C"; valid: boolean }>;
};

export type PublicationDecision =
  | { canPublish: true }
  | { canPublish: false; reason: string; blockingCriterionIds: string[] };

const PUBLISHABLE_STATUSES: CriterionPublicationStatus[] = ["approved", "locked"];

export function canPublishCycle(state: CyclePublicationState): PublicationDecision {
  if (state.criteria.length === 0) {
    return {
      canPublish: false,
      reason: "Kitaran ini tidak mempunyai sebarang kriteria untuk diterbitkan.",
      blockingCriterionIds: [],
    };
  }

  const blocking = state.criteria.filter(
    (criterion) => !PUBLISHABLE_STATUSES.includes(criterion.status),
  );

  if (blocking.length > 0) {
    return {
      canPublish: false,
      reason: "Semua kriteria mesti diluluskan atau dikunci sebelum penerbitan.",
      blockingCriterionIds: blocking.map((criterion) => criterion.criterionId),
    };
  }

  const invalidComponents = (state.componentValidity ?? []).filter((component) => !component.valid);
  if (invalidComponents.length > 0) {
    return {
      canPublish: false,
      reason:
        "Struktur komponen tidak lengkap: jumlah markah penuh kriteria mesti sepadan dengan komponen (A=60, B=30, C=10).",
      blockingCriterionIds: [],
    };
  }

  return { canPublish: true };
}
