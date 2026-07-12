// Pure helpers for the Pentadbir criteria-authoring UI and the publish
// gate. The scoring model (PRD §6) is fixed: Component A and C total the
// plain sum of their criteria; Component B totals only its top
// `countsTopN` criteria (the "top 3 of 5" rule). A component is
// structurally valid when its criteria's configured full marks reproduce
// the component's own max_score (A=60, B=30, C=10). Structure may only be
// edited before a cycle is locked or published (PRD §7).

export type ComponentCode = "A" | "B" | "C";

export type ComponentConfig = {
  componentCode: ComponentCode;
  maxScore: number;
  countsTopN: number | null;
};

export type CriterionMax = { maxScore: number };

export type ComponentValidity = {
  componentCode: ComponentCode;
  configuredMax: number;
  requiredMax: number;
  valid: boolean;
};

export function validateComponentTotals(
  component: ComponentConfig,
  criteria: CriterionMax[],
): ComponentValidity {
  const maxScores = criteria.map((criterion) => criterion.maxScore);

  let configuredMax: number;
  if (component.countsTopN === null) {
    configuredMax = maxScores.reduce((sum, value) => sum + value, 0);
  } else {
    configuredMax = [...maxScores]
      .sort((a, b) => b - a)
      .slice(0, component.countsTopN)
      .reduce((sum, value) => sum + value, 0);
  }

  return {
    componentCode: component.componentCode,
    configuredMax,
    requiredMax: component.maxScore,
    valid: configuredMax === component.maxScore,
  };
}

const EDITABLE_CYCLE_STATUSES = new Set(["draft", "active"]);

export function isCycleStructureEditable(
  cycleStatus: string,
  hasPublishedSnapshot: boolean,
): boolean {
  return !hasPublishedSnapshot && EDITABLE_CYCLE_STATUSES.has(cycleStatus);
}
