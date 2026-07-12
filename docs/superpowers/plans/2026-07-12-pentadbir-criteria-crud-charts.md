# Pentadbir Criteria CRUD, Component Peneraju & Dashboard Charts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Pentadbir a UI to create/update/delete criteria + descriptive sub-kriteria (with weightage guards), assign a Peneraju to a whole component in one action, and add PTJ-group charts to the Dashboard Keseluruhan.

**Architecture:** Follows the existing layered pattern — pure domain modules (`src/lib/domain/*`, vitest-tested), raw-SQL data commands/queries (`src/lib/db/*`, audited via `recordAuditEvent`), and Next.js App Router Server Components + Server Actions wrapped by a `useActionState` client form. Sub-kriteria are descriptive-only (no marks), so the scoring engine, snapshot, Excel and PDF are untouched. Structure edits are frozen once a cycle is locked/published. Charts are dependency-free inline SVG.

**Tech Stack:** Next.js 16 (App Router, RSC + Server Actions), React 19, TypeScript 5.9, `pg` (raw SQL), Supabase Postgres, vitest 4, Playwright.

## Global Constraints

- Interface language is **Bahasa Melayu**; all user-facing labels, errors, and success messages are in BM (PRD §10).
- Every Pentadbir page AND every Server Action independently re-derives the session via `getQstarSession()` and re-checks `session.roles.includes("pentadbir")`, redirecting otherwise. Hiding a menu item is not sufficient (PRD §8.1).
- Every state-changing command writes an append-only `audit_events` row via `recordAuditEvent({ cycleId, criterionId?, actorUserId, action, beforeValue?, afterValue?, reason? })` (PRD §9). Audit rows are never updated or deleted.
- Scoring model is FIXED: Component A = sum (max 60), B = top 3 of 5 (max 30), C = sum (max 10). Do NOT change component weight percentages or the top-N rule. Sub-kriteria carry NO marks.
- Structure (criteria/sub-kriteria/max-score) is editable only while the cycle has no published snapshot and status is `draft` or `active`.
- Use the plain `query()` / `withTransaction()` helpers from `src/lib/db/client.ts` (no ORM). DB connection is `process.env.DATABASE_URL`.
- Commands: `npm test` (vitest, run-once), `npm run build` (Next build + typecheck), `npm run lint`. Apply a migration with `psql "$DATABASE_URL" -f <path-to.sql>`.

---

## File Structure

**New files:**
- `src/lib/domain/criteria-structure.ts` — pure component-total validation + editability guard.
- `src/lib/domain/dashboard-groups.ts` — pure "average total by PTJ category" aggregation.
- `src/components/charts/bar-chart.tsx` — dependency-free inline-SVG bar chart + pure `computeBars` geometry.
- `src/app/(app)/pentadbir/structure/page.tsx` — criteria/sub-kriteria authoring page (Server Component).
- `src/app/(app)/pentadbir/structure/actions.ts` — Server Actions for structure CRUD + component-assign.
- `src/app/(app)/pentadbir/structure/structure-form.tsx` — `useActionState` client wrapper (BM error/success).
- `supabase/migrations/202607120001_qstar_structure_and_ptj_category.sql` — `sub_criteria` table + `ptjs.category`.
- `tests/domain/criteria-structure.test.ts`, `tests/domain/dashboard-groups.test.ts`, `tests/charts/bar-chart.test.ts` — vitest unit tests.

**Modified files:**
- `src/lib/domain/publication.ts` — extend `canPublishCycle` with optional component-validity gate.
- `src/lib/db/queries.ts` — structure reads, cycle editability read, `category` on ranking + PTJ summary.
- `src/lib/db/commands.ts` — criteria + sub-kriteria CRUD, component-assign, `setPtjCategory`, publish-gate wiring.
- `src/app/(app)/pentadbir/page.tsx` — link to the new structure page.
- `src/app/(app)/pentadbir/criteria/page.tsx` + `actions.ts` — inline PTJ category editing.
- `src/app/(app)/dashboard/page.tsx` — render the three charts.
- `src/app/globals.css` — a handful of new `pentadbir-structure-*` / `dashboard-chart-*` classes.

---

## Task 1: Structure-validation domain module

**Files:**
- Create: `src/lib/domain/criteria-structure.ts`
- Test: `tests/domain/criteria-structure.test.ts`

**Interfaces:**
- Produces:
  - `type ComponentCode = "A" | "B" | "C"`
  - `type ComponentConfig = { componentCode: ComponentCode; maxScore: number; countsTopN: number | null }`
  - `type CriterionMax = { maxScore: number }`
  - `type ComponentValidity = { componentCode: ComponentCode; configuredMax: number; requiredMax: number; valid: boolean }`
  - `validateComponentTotals(component: ComponentConfig, criteria: CriterionMax[]): ComponentValidity`
  - `isCycleStructureEditable(cycleStatus: string, hasPublishedSnapshot: boolean): boolean`

- [ ] **Step 1: Write the failing test**

```ts
// tests/domain/criteria-structure.test.ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- criteria-structure`
Expected: FAIL — cannot find module `criteria-structure`.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/domain/criteria-structure.ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- criteria-structure`
Expected: PASS (all 6 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/criteria-structure.ts tests/domain/criteria-structure.test.ts
git commit -m "Add pure component-total validation and structure-editability guard"
```

---

## Task 2: Publish-gate structure check

**Files:**
- Modify: `src/lib/domain/publication.ts`
- Test: `tests/domain/publication.test.ts`

**Interfaces:**
- Consumes: nothing (validity is passed in as booleans by the caller).
- Produces: `CyclePublicationState` gains an optional `componentValidity?: Array<{ componentCode: "A" | "B" | "C"; valid: boolean }>`. `canPublishCycle` rejects when any entry is invalid.

- [ ] **Step 1: Write the failing test** (append to existing `tests/domain/publication.test.ts`)

```ts
import { describe, expect, it } from "vitest";
import { canPublishCycle } from "../../src/lib/domain/publication";

describe("canPublishCycle component-validity gate", () => {
  it("rejects when a component's totals are structurally invalid", () => {
    const decision = canPublishCycle({
      cycleId: "cycle-1",
      criteria: [{ criterionId: "c1", status: "approved" }],
      componentValidity: [
        { componentCode: "A", valid: true },
        { componentCode: "B", valid: false },
        { componentCode: "C", valid: true },
      ],
    });
    expect(decision.canPublish).toBe(false);
    if (!decision.canPublish) {
      expect(decision.reason).toContain("Struktur komponen");
    }
  });

  it("passes when all components are valid and all criteria approved", () => {
    const decision = canPublishCycle({
      cycleId: "cycle-1",
      criteria: [{ criterionId: "c1", status: "approved" }],
      componentValidity: [
        { componentCode: "A", valid: true },
        { componentCode: "B", valid: true },
        { componentCode: "C", valid: true },
      ],
    });
    expect(decision.canPublish).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- publication`
Expected: FAIL — the invalid-B case currently returns `canPublish: true`.

- [ ] **Step 3: Write minimal implementation**

In `src/lib/domain/publication.ts`, extend the type:

```ts
export type CyclePublicationState = {
  cycleId: string;
  criteria: Array<{ criterionId: string; status: CriterionPublicationStatus }>;
  // Optional structural gate (Pentadbir criteria-authoring feature). When
  // provided, every component must be valid before publication; existing
  // callers that omit it keep today's behavior.
  componentValidity?: Array<{ componentCode: "A" | "B" | "C"; valid: boolean }>;
};
```

Then, inside `canPublishCycle`, immediately BEFORE the final `return { canPublish: true };`, add:

```ts
  const invalidComponents = (state.componentValidity ?? []).filter((component) => !component.valid);
  if (invalidComponents.length > 0) {
    return {
      canPublish: false,
      reason:
        "Struktur komponen tidak lengkap: jumlah markah penuh kriteria mesti sepadan dengan komponen (A=60, B=30, C=10).",
      blockingCriterionIds: [],
    };
  }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- publication`
Expected: PASS (existing tests plus the two new ones).

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/publication.ts tests/domain/publication.test.ts
git commit -m "Gate publication on component structural validity"
```

---

## Task 3: Migration — sub_criteria table and ptjs.category

**Files:**
- Create: `supabase/migrations/202607120001_qstar_structure_and_ptj_category.sql`

**Interfaces:**
- Produces: table `sub_criteria(id, criterion_id, name, description, sort_order, created_at, updated_at)`; column `ptjs.category text` (nullable).

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/202607120001_qstar_structure_and_ptj_category.sql
-- Pentadbir criteria-authoring feature (2026-07-12).
--
-- sub_criteria: a DESCRIPTIVE breakdown layer under a criterion. It has
-- NO marks column -- marks stay at criterion level, so the Peneraju
-- scoring table, scoring engine, snapshot, Excel and PDF are unchanged.
-- ptjs.category: an optional administrative grouping (Fakulti / Pusat /
-- Bahagian / Kolej) used only by the Dashboard Keseluruhan group charts.

create table sub_criteria (
  id uuid primary key default gen_random_uuid(),
  criterion_id uuid not null references criteria(id) on delete cascade,
  name text not null,
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index sub_criteria_criterion_id_idx on sub_criteria(criterion_id);

alter table ptjs add column category text;
```

- [ ] **Step 2: Apply the migration**

Run: `psql "$DATABASE_URL" -f supabase/migrations/202607120001_qstar_structure_and_ptj_category.sql`
Expected: `CREATE TABLE`, `CREATE INDEX`, `ALTER TABLE` with no errors.

- [ ] **Step 3: Verify the schema**

Run: `psql "$DATABASE_URL" -c "\d sub_criteria" -c "\d ptjs"`
Expected: `sub_criteria` exists with the columns above; `ptjs` lists a `category text` column.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/202607120001_qstar_structure_and_ptj_category.sql
git commit -m "Add sub_criteria table and ptjs.category column"
```

---

## Task 4: Structure read queries

**Files:**
- Modify: `src/lib/db/queries.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `type ComponentConfigRow = { componentCode: "A" | "B" | "C"; name: string; maxScore: number; countsTopN: number | null }`
  - `getComponentsForCycle(cycleId: string): Promise<ComponentConfigRow[]>`
  - `type StructureCriterion = { id: string; componentCode: "A" | "B" | "C"; code: string; name: string; description: string | null; maxScore: number; sortOrder: number }`
  - `getCriteriaForStructure(cycleId: string): Promise<StructureCriterion[]>`
  - `type StructureSubCriterion = { id: string; criterionId: string; name: string; description: string | null; sortOrder: number }`
  - `getSubCriteriaForCycle(cycleId: string): Promise<StructureSubCriterion[]>`
  - `hasPublishedSnapshotForCycle(cycleId: string): Promise<boolean>`
  - `type ActiveCycleWithStatus = { id: string; name: string; status: string }`
  - `getActiveCycleWithStatus(): Promise<ActiveCycleWithStatus | null>`

- [ ] **Step 1: Add the read functions** (append near the other Pentadbir read queries in `src/lib/db/queries.ts`)

```ts
export type ComponentConfigRow = {
  componentCode: "A" | "B" | "C";
  name: string;
  maxScore: number;
  countsTopN: number | null;
};

// The A/B/C component configuration for a cycle. counts_top_n is null for
// plain-sum components (A, C) and 3 for Component B's "top 3 of 5" rule.
export async function getComponentsForCycle(cycleId: string): Promise<ComponentConfigRow[]> {
  const rows = await query<{ code: string; name: string; max_score: string; counts_top_n: number | null }>(
    `select code, name, max_score, counts_top_n from components where cycle_id = $1 order by code`,
    [cycleId],
  );
  return rows.map((row) => ({
    componentCode: row.code as "A" | "B" | "C",
    name: row.name,
    maxScore: Number(row.max_score),
    countsTopN: row.counts_top_n,
  }));
}

export type StructureCriterion = {
  id: string;
  componentCode: "A" | "B" | "C";
  code: string;
  name: string;
  description: string | null;
  maxScore: number;
  sortOrder: number;
};

export async function getCriteriaForStructure(cycleId: string): Promise<StructureCriterion[]> {
  const rows = await query<{
    id: string;
    component_code: string;
    code: string;
    name: string;
    description: string | null;
    max_score: string;
    sort_order: number;
  }>(
    `select id, component_code, code, name, description, max_score, sort_order
     from criteria where cycle_id = $1 order by component_code, sort_order, code`,
    [cycleId],
  );
  return rows.map((row) => ({
    id: row.id,
    componentCode: row.component_code as "A" | "B" | "C",
    code: row.code,
    name: row.name,
    description: row.description,
    maxScore: Number(row.max_score),
    sortOrder: row.sort_order,
  }));
}

export type StructureSubCriterion = {
  id: string;
  criterionId: string;
  name: string;
  description: string | null;
  sortOrder: number;
};

export async function getSubCriteriaForCycle(cycleId: string): Promise<StructureSubCriterion[]> {
  const rows = await query<{
    id: string;
    criterion_id: string;
    name: string;
    description: string | null;
    sort_order: number;
  }>(
    `select sc.id, sc.criterion_id, sc.name, sc.description, sc.sort_order
     from sub_criteria sc
     join criteria c on c.id = sc.criterion_id
     where c.cycle_id = $1
     order by sc.sort_order, sc.name`,
    [cycleId],
  );
  return rows.map((row) => ({
    id: row.id,
    criterionId: row.criterion_id,
    name: row.name,
    description: row.description,
    sortOrder: row.sort_order,
  }));
}

export async function hasPublishedSnapshotForCycle(cycleId: string): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `select id from publication_snapshots where cycle_id = $1 limit 1`,
    [cycleId],
  );
  return rows.length > 0;
}

export type ActiveCycleWithStatus = { id: string; name: string; status: string };

export async function getActiveCycleWithStatus(): Promise<ActiveCycleWithStatus | null> {
  const rows = await query<{ id: string; name: string; status: string }>(
    `select id, name, status from cycles where status = 'active' limit 1`,
  );
  return rows[0] ?? null;
}
```

- [ ] **Step 2: Verify it compiles**

Run: `npm run build`
Expected: Build succeeds (no type errors).

- [ ] **Step 3: Commit**

```bash
git add src/lib/db/queries.ts
git commit -m "Add structure read queries for cycle criteria/sub-kriteria and editability"
```

---

## Task 5: Criteria CRUD commands

**Files:**
- Modify: `src/lib/db/commands.ts`

**Interfaces:**
- Consumes: `isCycleStructureEditable` (Task 1); `hasPublishedSnapshotForCycle` (Task 4).
- Produces:
  - `assertCycleStructureEditable(cycleId: string): Promise<void>` (module-private helper, throws BM error when frozen)
  - `createCriterion(input): Promise<{ id: string }>` where `CreateCriterionInput = { cycleId; componentCode: "A"|"B"|"C"; code; name; description: string | null; maxScore; sortOrder; actorUserId }`
  - `updateCriterion(input): Promise<void>` where `UpdateCriterionInput = { criterionId; name; description: string | null; componentCode: "A"|"B"|"C"; maxScore; sortOrder; reason; actorUserId }`
  - `deleteCriterion(input): Promise<void>` where `DeleteCriterionInput = { criterionId; actorUserId }`

- [ ] **Step 1: Add imports** at the top of `src/lib/db/commands.ts` (alongside the existing domain imports)

```ts
import { isCycleStructureEditable } from "../domain/criteria-structure";
import { hasPublishedSnapshotForCycle } from "./queries";
```

- [ ] **Step 2: Add the editability guard + criteria commands** (append to `src/lib/db/commands.ts`)

```ts
// --------------------------------------------------------------------
// Pentadbir criteria/sub-kriteria authoring (2026-07-12). Structure may
// only change while the cycle is draft/active with no published snapshot
// (PRD §7). Every command here is additionally gated at the action layer
// by a pentadbir role re-check.
// --------------------------------------------------------------------

export type CreateCriterionInput = {
  cycleId: string;
  componentCode: "A" | "B" | "C";
  code: string;
  name: string;
  description: string | null;
  maxScore: number;
  sortOrder: number;
  actorUserId: string;
};

export type UpdateCriterionInput = {
  criterionId: string;
  name: string;
  description: string | null;
  componentCode: "A" | "B" | "C";
  maxScore: number;
  sortOrder: number;
  reason: string;
  actorUserId: string;
};

export type DeleteCriterionInput = { criterionId: string; actorUserId: string };

// Throws a BM error if the cycle's structure is frozen (locked/published
// or any published snapshot exists). Shared by every criteria/sub-kriteria
// mutation so the guard can never be forgotten on one path.
async function assertCycleStructureEditable(cycleId: string): Promise<void> {
  const cycleRows = await query<{ status: string }>(
    `select status from cycles where id = $1`,
    [cycleId],
  );
  const cycle = cycleRows[0];
  if (!cycle) {
    throw new Error("Kitaran tidak wujud.");
  }
  const hasSnapshot = await hasPublishedSnapshotForCycle(cycleId);
  if (!isCycleStructureEditable(cycle.status, hasSnapshot)) {
    throw new Error(
      "Kitaran telah dikunci atau diterbitkan; struktur kriteria tidak boleh diubah lagi.",
    );
  }
}

// Looks up a criterion's owning cycle_id (mutations receive a criterionId
// but the guard/audit need the cycleId).
async function getCriterionCycleId(criterionId: string): Promise<string> {
  const rows = await query<{ cycle_id: string }>(
    `select cycle_id from criteria where id = $1`,
    [criterionId],
  );
  const row = rows[0];
  if (!row) {
    throw new Error("Kriteria tidak wujud.");
  }
  return row.cycle_id;
}

export async function createCriterion(input: CreateCriterionInput): Promise<{ id: string }> {
  await assertCycleStructureEditable(input.cycleId);

  const rows = await query<{ id: string }>(
    `insert into criteria (cycle_id, component_code, code, name, description, max_score, sort_order)
     values ($1, $2, $3, $4, $5, $6, $7)
     returning id`,
    [
      input.cycleId,
      input.componentCode,
      input.code,
      input.name,
      input.description,
      input.maxScore,
      input.sortOrder,
    ],
  );
  const id = rows[0]!.id;

  await recordAuditEvent({
    cycleId: input.cycleId,
    criterionId: id,
    actorUserId: input.actorUserId,
    action: "criterion_created",
    afterValue: {
      componentCode: input.componentCode,
      code: input.code,
      name: input.name,
      maxScore: input.maxScore,
    },
  });

  return { id };
}

export async function updateCriterion(input: UpdateCriterionInput): Promise<void> {
  const cycleId = await getCriterionCycleId(input.criterionId);
  await assertCycleStructureEditable(cycleId);

  const beforeRows = await query<{
    component_code: string;
    code: string;
    name: string;
    description: string | null;
    max_score: string;
    sort_order: number;
  }>(
    `select component_code, code, name, description, max_score, sort_order
     from criteria where id = $1`,
    [input.criterionId],
  );
  const before = beforeRows[0]!;

  // Guard: never let a max_score reduction silently invalidate scores a
  // Peneraju already entered for this criterion.
  const maxScoreRows = await query<{ max: string | null }>(
    `select max(raw_score) as max from scores where criterion_id = $1`,
    [input.criterionId],
  );
  const highestExistingScore = maxScoreRows[0]?.max === null || maxScoreRows[0]?.max === undefined
    ? null
    : Number(maxScoreRows[0].max);
  if (highestExistingScore !== null && input.maxScore < highestExistingScore) {
    throw new Error(
      `Markah penuh baharu (${input.maxScore}) lebih rendah daripada markah sedia ada (${highestExistingScore}). Betulkan markah dahulu.`,
    );
  }

  await query(
    `update criteria
       set component_code = $2, name = $3, description = $4, max_score = $5, sort_order = $6, updated_at = now()
     where id = $1`,
    [
      input.criterionId,
      input.componentCode,
      input.name,
      input.description,
      input.maxScore,
      input.sortOrder,
    ],
  );

  await recordAuditEvent({
    cycleId,
    criterionId: input.criterionId,
    actorUserId: input.actorUserId,
    action: "criterion_updated",
    beforeValue: {
      componentCode: before.component_code,
      name: before.name,
      description: before.description,
      maxScore: Number(before.max_score),
      sortOrder: before.sort_order,
    },
    afterValue: {
      componentCode: input.componentCode,
      name: input.name,
      description: input.description,
      maxScore: input.maxScore,
      sortOrder: input.sortOrder,
    },
    reason: input.reason,
  });
}

export async function deleteCriterion(input: DeleteCriterionInput): Promise<void> {
  const cycleId = await getCriterionCycleId(input.criterionId);
  await assertCycleStructureEditable(cycleId);

  // Count the pre-publication draft data that will cascade, for the audit
  // record. ON DELETE CASCADE on the child tables removes the rows; this
  // read is purely so the audit trail states what was removed.
  const scoreCountRows = await query<{ count: string }>(
    `select count(*) as count from scores where criterion_id = $1`,
    [input.criterionId],
  );
  const affectedScores = Number(scoreCountRows[0]!.count);

  await query(`delete from criteria where id = $1`, [input.criterionId]);

  await recordAuditEvent({
    cycleId,
    criterionId: input.criterionId,
    actorUserId: input.actorUserId,
    action: "criterion_deleted",
    beforeValue: { criterionId: input.criterionId, affectedScores },
  });
}
```

- [ ] **Step 3: Confirm cascade coverage**

Run: `psql "$DATABASE_URL" -c "select conrelid::regclass as child, confrelid::regclass as parent, confdeltype from pg_constraint where confrelid = 'criteria'::regclass;"`
Expected: `criterion_assignments`, `criterion_submissions`, `scores`, and `evidence_files` reference `criteria` with `confdeltype = 'c'` (CASCADE). If any is not cascade, `deleteCriterion` must delete those child rows explicitly first — add `delete from <child> where criterion_id = $1;` before the `delete from criteria` line for each non-cascade child.

- [ ] **Step 4: Verify it compiles**

Run: `npm run build`
Expected: Build succeeds.

- [ ] **Step 5: Commit**

```bash
git add src/lib/db/commands.ts
git commit -m "Add criteria create/update/delete commands with structure guard and audit"
```

---

## Task 6: Sub-kriteria CRUD commands

**Files:**
- Modify: `src/lib/db/commands.ts`

**Interfaces:**
- Consumes: `assertCycleStructureEditable`, `getCriterionCycleId` (Task 5).
- Produces:
  - `createSubCriterion(input): Promise<{ id: string }>` where `CreateSubCriterionInput = { criterionId; name; description: string | null; sortOrder; actorUserId }`
  - `updateSubCriterion(input): Promise<void>` where `UpdateSubCriterionInput = { subCriterionId; name; description: string | null; sortOrder; actorUserId }`
  - `deleteSubCriterion(input): Promise<void>` where `DeleteSubCriterionInput = { subCriterionId; actorUserId }`

- [ ] **Step 1: Add the sub-kriteria commands** (append to `src/lib/db/commands.ts`)

```ts
export type CreateSubCriterionInput = {
  criterionId: string;
  name: string;
  description: string | null;
  sortOrder: number;
  actorUserId: string;
};

export type UpdateSubCriterionInput = {
  subCriterionId: string;
  name: string;
  description: string | null;
  sortOrder: number;
  actorUserId: string;
};

export type DeleteSubCriterionInput = { subCriterionId: string; actorUserId: string };

// Resolves a sub-criterion to its owning (criterionId, cycleId) so the
// editability guard and audit have both ids.
async function getSubCriterionContext(
  subCriterionId: string,
): Promise<{ criterionId: string; cycleId: string }> {
  const rows = await query<{ criterion_id: string; cycle_id: string }>(
    `select sc.criterion_id, c.cycle_id
     from sub_criteria sc join criteria c on c.id = sc.criterion_id
     where sc.id = $1`,
    [subCriterionId],
  );
  const row = rows[0];
  if (!row) {
    throw new Error("Sub-kriteria tidak wujud.");
  }
  return { criterionId: row.criterion_id, cycleId: row.cycle_id };
}

export async function createSubCriterion(input: CreateSubCriterionInput): Promise<{ id: string }> {
  const cycleId = await getCriterionCycleId(input.criterionId);
  await assertCycleStructureEditable(cycleId);

  const rows = await query<{ id: string }>(
    `insert into sub_criteria (criterion_id, name, description, sort_order)
     values ($1, $2, $3, $4) returning id`,
    [input.criterionId, input.name, input.description, input.sortOrder],
  );
  const id = rows[0]!.id;

  await recordAuditEvent({
    cycleId,
    criterionId: input.criterionId,
    actorUserId: input.actorUserId,
    action: "sub_criterion_created",
    afterValue: { subCriterionId: id, name: input.name },
  });

  return { id };
}

export async function updateSubCriterion(input: UpdateSubCriterionInput): Promise<void> {
  const { criterionId, cycleId } = await getSubCriterionContext(input.subCriterionId);
  await assertCycleStructureEditable(cycleId);

  await query(
    `update sub_criteria set name = $2, description = $3, sort_order = $4, updated_at = now()
     where id = $1`,
    [input.subCriterionId, input.name, input.description, input.sortOrder],
  );

  await recordAuditEvent({
    cycleId,
    criterionId,
    actorUserId: input.actorUserId,
    action: "sub_criterion_updated",
    afterValue: { subCriterionId: input.subCriterionId, name: input.name },
  });
}

export async function deleteSubCriterion(input: DeleteSubCriterionInput): Promise<void> {
  const { criterionId, cycleId } = await getSubCriterionContext(input.subCriterionId);
  await assertCycleStructureEditable(cycleId);

  await query(`delete from sub_criteria where id = $1`, [input.subCriterionId]);

  await recordAuditEvent({
    cycleId,
    criterionId,
    actorUserId: input.actorUserId,
    action: "sub_criterion_deleted",
    beforeValue: { subCriterionId: input.subCriterionId },
  });
}
```

- [ ] **Step 2: Verify it compiles**

Run: `npm run build`
Expected: Build succeeds.

- [ ] **Step 3: Commit**

```bash
git add src/lib/db/commands.ts
git commit -m "Add sub-kriteria create/update/delete commands with structure guard and audit"
```

---

## Task 7: Component-level peneraju assignment command

**Files:**
- Modify: `src/lib/db/commands.ts`

**Interfaces:**
- Consumes: existing `assignCriterion` behavior (idempotent insert into `criterion_assignments`).
- Produces: `assignPenerajuToComponent(input): Promise<void>` where `AssignPenerajuToComponentInput = { cycleId; componentCode: "A"|"B"|"C"; userId; actorUserId }`.

- [ ] **Step 1: Add the command** (append to `src/lib/db/commands.ts`)

```ts
export type AssignPenerajuToComponentInput = {
  cycleId: string;
  componentCode: "A" | "B" | "C";
  userId: string;
  actorUserId: string;
};

// Assigns one Peneraju to EVERY criterion in a component in a single
// action (PRD §8.2 "menetapkan peneraju komponen"). Reuses the same
// idempotent (criterion_id, user_id) insert as assignCriterion, so
// re-running is a harmless no-op and existing per-criterion assignments
// are preserved. One batch audit row is written.
export async function assignPenerajuToComponent(
  input: AssignPenerajuToComponentInput,
): Promise<void> {
  const criteria = await query<{ id: string }>(
    `select id from criteria where cycle_id = $1 and component_code = $2`,
    [input.cycleId, input.componentCode],
  );

  if (criteria.length === 0) {
    throw new Error("Komponen ini tiada kriteria untuk ditugaskan.");
  }

  for (const criterion of criteria) {
    await query(
      `insert into criterion_assignments (criterion_id, user_id, assigned_by)
       values ($1, $2, $3)
       on conflict (criterion_id, user_id) do nothing`,
      [criterion.id, input.userId, input.actorUserId],
    );
  }

  await recordAuditEvent({
    cycleId: input.cycleId,
    actorUserId: input.actorUserId,
    action: "component_peneraju_assigned",
    afterValue: {
      componentCode: input.componentCode,
      userId: input.userId,
      criterionCount: criteria.length,
    },
  });
}
```

- [ ] **Step 2: Verify it compiles**

Run: `npm run build`
Expected: Build succeeds.

- [ ] **Step 3: Commit**

```bash
git add src/lib/db/commands.ts
git commit -m "Add component-level peneraju assignment command"
```

---

## Task 8: PTJ category command + summary read

**Files:**
- Modify: `src/lib/db/commands.ts`, `src/lib/db/queries.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces:
  - `setPtjCategory(input): Promise<void>` where `SetPtjCategoryInput = { ptjId; category: string | null; actorUserId }`
  - `PtjAssignmentSummary` gains `category: string | null`.

- [ ] **Step 1: Add the command** (append to `src/lib/db/commands.ts`)

```ts
export type SetPtjCategoryInput = { ptjId: string; category: string | null; actorUserId: string };

// Sets (or clears, when category is null/empty) a PTJ's administrative
// grouping used by the Dashboard Keseluruhan group charts.
export async function setPtjCategory(input: SetPtjCategoryInput): Promise<void> {
  const normalized = input.category && input.category.trim().length > 0 ? input.category.trim() : null;

  await query(`update ptjs set category = $2, updated_at = now() where id = $1`, [
    input.ptjId,
    normalized,
  ]);

  await recordAuditEvent({
    cycleId: null,
    actorUserId: input.actorUserId,
    action: "ptj_category_set",
    afterValue: { ptjId: input.ptjId, category: normalized },
  });
}
```

- [ ] **Step 2: Add `category` to `PtjAssignmentSummary`** in `src/lib/db/queries.ts`

Find the `PtjAssignmentSummary` type (around line 325) and the `getPtjsWithAssignmentsForCycle` query. Add `category: string | null` to the type, add `p.category` to the SELECT, and set it when building each summary row. Example of the type change:

```ts
export type PtjAssignmentSummary = {
  id: string;
  name: string;
  category: string | null;
  assignedUsers: { id: string; fullName: string }[];
};
```

In the SELECT, change the PTJ columns to include `p.category`, and in the map/Map-builder set `category: row.category` when the summary row is first created.

- [ ] **Step 3: Verify it compiles**

Run: `npm run build`
Expected: Build succeeds (the `/pentadbir/criteria` page already consumes `PtjAssignmentSummary`; the extra field is additive).

- [ ] **Step 4: Commit**

```bash
git add src/lib/db/commands.ts src/lib/db/queries.ts
git commit -m "Add setPtjCategory command and expose PTJ category in assignment summary"
```

---

## Task 9: Wire the publish gate to component validity

**Files:**
- Modify: `src/lib/db/commands.ts`

**Interfaces:**
- Consumes: `validateComponentTotals` (Task 1), `getComponentsForCycle` (Task 4), extended `canPublishCycle` (Task 2).
- Produces: `publishCycle` now rejects a structurally invalid cycle.

- [ ] **Step 1: Add the import** to `src/lib/db/commands.ts`

```ts
import { validateComponentTotals } from "../domain/criteria-structure";
```

- [ ] **Step 2: Compute component validity inside `publishCycle`**

In `publishCycle` (around line 653-666), the transaction already reads `subs` and, later at step 2, `criteria` (with `component_code`, `max_score`). BEFORE the `canPublishCycle(...)` call, read the components and compute validity. Add this read right after the `subs` query:

```ts
    const componentRows = await tx.query<{ code: string; max_score: string; counts_top_n: number | null }>(
      `select code, max_score, counts_top_n from components where cycle_id = $1`,
      [input.cycleId],
    );
    const criteriaForValidity = await tx.query<{ component_code: string; max_score: string }>(
      `select component_code, max_score from criteria where cycle_id = $1`,
      [input.cycleId],
    );
    const componentValidity = componentRows.map((component) => {
      const componentCriteria = criteriaForValidity
        .filter((criterion) => criterion.component_code === component.code)
        .map((criterion) => ({ maxScore: Number(criterion.max_score) }));
      return {
        componentCode: component.code as "A" | "B" | "C",
        valid: validateComponentTotals(
          {
            componentCode: component.code as "A" | "B" | "C",
            maxScore: Number(component.max_score),
            countsTopN: component.counts_top_n,
          },
          componentCriteria,
        ).valid,
      };
    });
```

Then pass `componentValidity` into the existing `canPublishCycle({ ... })` call:

```ts
    const decision = canPublishCycle({
      cycleId: input.cycleId,
      criteria: subs.map((s) => ({
        criterionId: s.criterion_id,
        status: (s.status ?? "draft") as CriterionPublicationStatus,
      })),
      componentValidity,
    });
```

- [ ] **Step 3: Verify it compiles**

Run: `npm run build`
Expected: Build succeeds.

- [ ] **Step 4: Verify existing publish tests still pass**

Run: `npm test -- publication`
Expected: PASS (the domain tests are unaffected; wiring is in the command layer).

- [ ] **Step 5: Commit**

```bash
git add src/lib/db/commands.ts
git commit -m "Reject publication of a structurally invalid cycle"
```

---

## Task 10: Structure page — Server Actions

**Files:**
- Create: `src/app/(app)/pentadbir/structure/actions.ts`
- Create: `src/app/(app)/pentadbir/structure/structure-form.tsx`

**Interfaces:**
- Consumes: `createCriterion`, `updateCriterion`, `deleteCriterion`, `createSubCriterion`, `updateSubCriterion`, `deleteSubCriterion`, `assignPenerajuToComponent` (Tasks 5-7).
- Produces:
  - `type StructureActionState = { error?: string; success?: string }`
  - Bound actions: `createCriterionAction(cycleId)`, `updateCriterionAction(criterionId)`, `deleteCriterionAction(criterionId)`, `createSubCriterionAction(criterionId)`, `updateSubCriterionAction(subCriterionId)`, `deleteSubCriterionAction(subCriterionId)`, `assignComponentPenerajuAction(cycleId, componentCode)` — each `(previousState, formData) => Promise<StructureActionState>` after `.bind`.
  - `StructureForm` client wrapper (same shape as the existing `ActionForm`).

- [ ] **Step 1: Write the client wrapper** `structure-form.tsx`

```tsx
"use client";

// Generic useActionState wrapper for every per-row Server Action on the
// structure page, mirroring src/app/(app)/pentadbir/criteria/action-form.tsx
// so thrown BM errors surface next to the control instead of crashing to
// Next.js's default error boundary.

import { useActionState, type ReactNode } from "react";
import type { StructureActionState } from "./actions";

const initialActionState: StructureActionState = {};

type BoundAction = (
  state: StructureActionState,
  formData: FormData,
) => Promise<StructureActionState>;

export function StructureForm({
  action,
  children,
  className,
}: {
  action: BoundAction;
  children: ReactNode;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialActionState);

  return (
    <form action={formAction} className={className}>
      {children}
      {pending && <span aria-hidden="true">...</span>}
      {state.error && (
        <p role="alert" className="pentadbir-form-error">
          {state.error}
        </p>
      )}
      {state.success && <p className="pentadbir-form-success">{state.success}</p>}
    </form>
  );
}
```

- [ ] **Step 2: Write the Server Actions** `actions.ts`

```ts
"use server";

// Server Actions for the Pentadbir structure page. Every action re-derives
// the session and re-checks the "pentadbir" role before touching data
// (PRD §8.1), identical to ../criteria/actions.ts and ../review/actions.ts.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import type { QstarSession } from "@/lib/auth/qstar-session";
import {
  assignPenerajuToComponent,
  createCriterion,
  createSubCriterion,
  deleteCriterion,
  deleteSubCriterion,
  updateCriterion,
  updateSubCriterion,
} from "@/lib/db/commands";

export type StructureActionState = { error?: string; success?: string };

async function authorizePentadbir(): Promise<QstarSession> {
  const session = await getQstarSession();
  if (!session) {
    redirect("/login");
  }
  if (!session.roles.includes("pentadbir")) {
    redirect("/dashboard");
  }
  return session;
}

function parseComponent(value: string): "A" | "B" | "C" | null {
  return value === "A" || value === "B" || value === "C" ? value : null;
}

function parseNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isNaN(parsed) ? null : parsed;
}

export async function createCriterionAction(
  cycleId: string,
  _previousState: StructureActionState,
  formData: FormData,
): Promise<StructureActionState> {
  const session = await authorizePentadbir();

  const componentCode = parseComponent(String(formData.get("componentCode") ?? ""));
  const code = String(formData.get("code") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const maxScore = parseNumber(String(formData.get("maxScore") ?? ""));
  const sortOrder = parseNumber(String(formData.get("sortOrder") ?? "0")) ?? 0;

  if (!componentCode) return { error: "Sila pilih komponen yang sah." };
  if (!code) return { error: "Sila masukkan kod kriteria." };
  if (!name) return { error: "Sila masukkan nama kriteria." };
  if (maxScore === null || maxScore < 0) return { error: "Sila masukkan markah penuh yang sah." };

  try {
    await createCriterion({
      cycleId,
      componentCode,
      code,
      name,
      description,
      maxScore,
      sortOrder,
      actorUserId: session.qstarUserId,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal mencipta kriteria." };
  }

  revalidatePath("/pentadbir/structure");
  return { success: "Kriteria berjaya dicipta." };
}

export async function updateCriterionAction(
  criterionId: string,
  _previousState: StructureActionState,
  formData: FormData,
): Promise<StructureActionState> {
  const session = await authorizePentadbir();

  const componentCode = parseComponent(String(formData.get("componentCode") ?? ""));
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const maxScore = parseNumber(String(formData.get("maxScore") ?? ""));
  const sortOrder = parseNumber(String(formData.get("sortOrder") ?? "0")) ?? 0;
  const reason = String(formData.get("reason") ?? "").trim();

  if (!componentCode) return { error: "Sila pilih komponen yang sah." };
  if (!name) return { error: "Sila masukkan nama kriteria." };
  if (maxScore === null || maxScore < 0) return { error: "Sila masukkan markah penuh yang sah." };
  if (!reason) return { error: "Sila nyatakan sebab penyuntingan." };

  try {
    await updateCriterion({
      criterionId,
      componentCode,
      name,
      description,
      maxScore,
      sortOrder,
      reason,
      actorUserId: session.qstarUserId,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal mengemas kini kriteria." };
  }

  revalidatePath("/pentadbir/structure");
  return { success: "Kriteria berjaya dikemas kini." };
}

export async function deleteCriterionAction(
  criterionId: string,
  _previousState: StructureActionState,
  _formData: FormData,
): Promise<StructureActionState> {
  const session = await authorizePentadbir();
  try {
    await deleteCriterion({ criterionId, actorUserId: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal memadam kriteria." };
  }
  revalidatePath("/pentadbir/structure");
  return { success: "Kriteria berjaya dipadam." };
}

export async function createSubCriterionAction(
  criterionId: string,
  _previousState: StructureActionState,
  formData: FormData,
): Promise<StructureActionState> {
  const session = await authorizePentadbir();

  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const sortOrder = parseNumber(String(formData.get("sortOrder") ?? "0")) ?? 0;

  if (!name) return { error: "Sila masukkan nama sub-kriteria." };

  try {
    await createSubCriterion({
      criterionId,
      name,
      description,
      sortOrder,
      actorUserId: session.qstarUserId,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal mencipta sub-kriteria." };
  }

  revalidatePath("/pentadbir/structure");
  return { success: "Sub-kriteria berjaya dicipta." };
}

export async function updateSubCriterionAction(
  subCriterionId: string,
  _previousState: StructureActionState,
  formData: FormData,
): Promise<StructureActionState> {
  const session = await authorizePentadbir();

  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const sortOrder = parseNumber(String(formData.get("sortOrder") ?? "0")) ?? 0;

  if (!name) return { error: "Sila masukkan nama sub-kriteria." };

  try {
    await updateSubCriterion({
      subCriterionId,
      name,
      description,
      sortOrder,
      actorUserId: session.qstarUserId,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal mengemas kini sub-kriteria." };
  }

  revalidatePath("/pentadbir/structure");
  return { success: "Sub-kriteria berjaya dikemas kini." };
}

export async function deleteSubCriterionAction(
  subCriterionId: string,
  _previousState: StructureActionState,
  _formData: FormData,
): Promise<StructureActionState> {
  const session = await authorizePentadbir();
  try {
    await deleteSubCriterion({ subCriterionId, actorUserId: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal memadam sub-kriteria." };
  }
  revalidatePath("/pentadbir/structure");
  return { success: "Sub-kriteria berjaya dipadam." };
}

export async function assignComponentPenerajuAction(
  cycleId: string,
  componentCode: "A" | "B" | "C",
  _previousState: StructureActionState,
  formData: FormData,
): Promise<StructureActionState> {
  const session = await authorizePentadbir();

  const userId = String(formData.get(`component-peneraju-${componentCode}`) ?? "");
  if (!userId) return { error: "Sila pilih Peneraju untuk ditugaskan." };

  try {
    await assignPenerajuToComponent({
      cycleId,
      componentCode,
      userId,
      actorUserId: session.qstarUserId,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menugaskan Peneraju komponen." };
  }

  revalidatePath("/pentadbir/structure");
  revalidatePath("/pentadbir/criteria");
  return { success: "Peneraju komponen berjaya ditugaskan." };
}
```

- [ ] **Step 3: Verify it compiles**

Run: `npm run build`
Expected: Build fails only on the not-yet-created `page.tsx` route if Next tries to resolve it — if so, proceed to Task 11 and build there. Otherwise build succeeds. (A `"use server"` module with no page is fine on its own.)

- [ ] **Step 4: Commit**

```bash
git add "src/app/(app)/pentadbir/structure/actions.ts" "src/app/(app)/pentadbir/structure/structure-form.tsx"
git commit -m "Add Server Actions and client wrapper for the structure page"
```

---

## Task 11: Structure page — Server Component + navigation link + styles

**Files:**
- Create: `src/app/(app)/pentadbir/structure/page.tsx`
- Modify: `src/app/(app)/pentadbir/page.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**
- Consumes: `getActiveCycleWithStatus`, `getComponentsForCycle`, `getCriteriaForStructure`, `getSubCriteriaForCycle`, `hasPublishedSnapshotForCycle`, `listQstarUsersWithRoles` (Task 4 + existing); `validateComponentTotals`, `isCycleStructureEditable` (Task 1); all actions from Task 10.
- Produces: the `/pentadbir/structure` route.

- [ ] **Step 1: Write the page** `page.tsx`

```tsx
import { redirect } from "next/navigation";
import { getQstarSession } from "@/lib/auth/get-qstar-session";
import {
  getActiveCycleWithStatus,
  getComponentsForCycle,
  getCriteriaForStructure,
  getSubCriteriaForCycle,
  hasPublishedSnapshotForCycle,
  listQstarUsersWithRoles,
  type StructureCriterion,
  type StructureSubCriterion,
} from "@/lib/db/queries";
import { isCycleStructureEditable, validateComponentTotals } from "@/lib/domain/criteria-structure";
import { StructureForm } from "./structure-form";
import {
  assignComponentPenerajuAction,
  createCriterionAction,
  createSubCriterionAction,
  deleteCriterionAction,
  deleteSubCriterionAction,
  updateCriterionAction,
  updateSubCriterionAction,
} from "./actions";

// Pentadbir criteria/sub-kriteria authoring (PRD §8.2). Independently
// re-checks the pentadbir role before rendering, same as every other
// Pentadbir page; every Server Action re-checks again.

const COMPONENT_ORDER: Array<"A" | "B" | "C"> = ["A", "B", "C"];

export default async function PentadbirStructurePage() {
  const session = await getQstarSession();
  if (!session) redirect("/login");
  if (!session.roles.includes("pentadbir")) redirect("/dashboard");

  const activeCycle = await getActiveCycleWithStatus();

  if (!activeCycle) {
    return (
      <section className="pentadbir-structure-page">
        <h1>Kriteria &amp; sub-kriteria</h1>
        <p className="pentadbir-empty-state">Tiada kitaran aktif buat masa ini.</p>
      </section>
    );
  }

  const [components, criteria, subCriteria, hasSnapshot, users] = await Promise.all([
    getComponentsForCycle(activeCycle.id),
    getCriteriaForStructure(activeCycle.id),
    getSubCriteriaForCycle(activeCycle.id),
    hasPublishedSnapshotForCycle(activeCycle.id),
    listQstarUsersWithRoles(),
  ]);

  const editable = isCycleStructureEditable(activeCycle.status, hasSnapshot);
  const penerajuUsers = users.filter((user) => user.roles.includes("peneraju"));

  const subByCriterion = new Map<string, StructureSubCriterion[]>();
  for (const sub of subCriteria) {
    const list = subByCriterion.get(sub.criterionId) ?? [];
    list.push(sub);
    subByCriterion.set(sub.criterionId, list);
  }

  const criteriaByComponent = new Map<"A" | "B" | "C", StructureCriterion[]>();
  for (const criterion of criteria) {
    const list = criteriaByComponent.get(criterion.componentCode) ?? [];
    list.push(criterion);
    criteriaByComponent.set(criterion.componentCode, list);
  }

  return (
    <section className="pentadbir-structure-page">
      <h1>Kriteria &amp; sub-kriteria</h1>
      <p className="pentadbir-cycle-name">Kitaran aktif: {activeCycle.name}</p>

      {!editable && (
        <p className="pentadbir-form-error" role="status">
          Kitaran telah dikunci atau diterbitkan; struktur tidak boleh diubah.
        </p>
      )}

      {COMPONENT_ORDER.map((componentCode) => {
        const component = components.find((item) => item.componentCode === componentCode);
        if (!component) return null;
        const componentCriteria = criteriaByComponent.get(componentCode) ?? [];
        const validity = validateComponentTotals(
          { componentCode, maxScore: component.maxScore, countsTopN: component.countsTopN },
          componentCriteria.map((criterion) => ({ maxScore: criterion.maxScore })),
        );

        return (
          <section className="pentadbir-section" key={componentCode}>
            <h2>
              Komponen {componentCode} — {component.name}{" "}
              <span className={validity.valid ? "pentadbir-badge-ok" : "pentadbir-badge-bad"}>
                {validity.configuredMax} / {validity.requiredMax} {validity.valid ? "✓" : "✗"}
              </span>
            </h2>

            {editable && (
              <StructureForm
                action={assignComponentPenerajuAction.bind(null, activeCycle.id, componentCode)}
                className="pentadbir-component-assign"
              >
                <label>
                  Tugaskan Peneraju untuk seluruh komponen
                  <select name={`component-peneraju-${componentCode}`} defaultValue="" required>
                    <option value="" disabled>
                      Pilih Peneraju
                    </option>
                    {penerajuUsers.map((user) => (
                      <option key={user.id} value={user.id}>
                        {user.fullName}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit">Tugaskan komponen</button>
              </StructureForm>
            )}

            <table className="pentadbir-criteria-table">
              <thead>
                <tr>
                  <th>Kod</th>
                  <th>Nama</th>
                  <th>Markah penuh</th>
                  <th>Sub-kriteria</th>
                  {editable && <th aria-label="Tindakan" />}
                </tr>
              </thead>
              <tbody>
                {componentCriteria.map((criterion) => {
                  const subs = subByCriterion.get(criterion.id) ?? [];
                  return (
                    <tr key={criterion.id}>
                      <td>{criterion.code}</td>
                      <td>{criterion.name}</td>
                      <td>{criterion.maxScore}</td>
                      <td>
                        <ul className="pentadbir-subcriteria-list">
                          {subs.map((sub) => (
                            <li key={sub.id}>
                              {sub.name}
                              {editable && (
                                <StructureForm
                                  action={deleteSubCriterionAction.bind(null, sub.id)}
                                  className="pentadbir-inline-form"
                                >
                                  <button type="submit">Padam</button>
                                </StructureForm>
                              )}
                            </li>
                          ))}
                        </ul>
                        {editable && (
                          <StructureForm
                            action={createSubCriterionAction.bind(null, criterion.id)}
                            className="pentadbir-inline-form"
                          >
                            <input type="text" name="name" placeholder="Nama sub-kriteria" required />
                            <input type="hidden" name="sortOrder" value={subs.length} />
                            <button type="submit">Tambah sub-kriteria</button>
                          </StructureForm>
                        )}
                      </td>
                      {editable && (
                        <td>
                          <StructureForm
                            action={updateCriterionAction.bind(null, criterion.id)}
                            className="pentadbir-inline-form"
                          >
                            <input type="hidden" name="componentCode" value={criterion.componentCode} />
                            <input type="text" name="name" defaultValue={criterion.name} required />
                            <input
                              type="number"
                              name="maxScore"
                              step="0.01"
                              min="0"
                              defaultValue={criterion.maxScore}
                              required
                            />
                            <input
                              type="number"
                              name="sortOrder"
                              defaultValue={criterion.sortOrder}
                              required
                            />
                            <input type="text" name="reason" placeholder="Sebab" required />
                            <button type="submit">Simpan</button>
                          </StructureForm>
                          <StructureForm
                            action={deleteCriterionAction.bind(null, criterion.id)}
                            className="pentadbir-inline-form"
                          >
                            <button type="submit">Padam kriteria</button>
                          </StructureForm>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {editable && (
              <StructureForm
                action={createCriterionAction.bind(null, activeCycle.id)}
                className="pentadbir-add-criterion"
              >
                <input type="hidden" name="componentCode" value={componentCode} />
                <input type="text" name="code" placeholder="Kod" required />
                <input type="text" name="name" placeholder="Nama kriteria" required />
                <input type="number" name="maxScore" step="0.01" min="0" placeholder="Markah penuh" required />
                <input type="number" name="sortOrder" defaultValue={componentCriteria.length} required />
                <button type="submit">Tambah kriteria</button>
              </StructureForm>
            )}
          </section>
        );
      })}
    </section>
  );
}
```

- [ ] **Step 2: Add a link from the Pentadbir overview** — in `src/app/(app)/pentadbir/page.tsx`, inside the `<nav className="pentadbir-links">`, add as the first link:

```tsx
        <Link href="/pentadbir/structure">Kriteria &amp; sub-kriteria</Link>
```

- [ ] **Step 3: Add styles** — append to `src/app/globals.css`

```css
.pentadbir-badge-ok { color: #15803d; font-weight: 600; }
.pentadbir-badge-bad { color: #b91c1c; font-weight: 600; }
.pentadbir-inline-form { display: inline-flex; gap: 0.25rem; align-items: center; flex-wrap: wrap; }
.pentadbir-subcriteria-list { margin: 0 0 0.5rem; padding-left: 1rem; }
.pentadbir-add-criterion,
.pentadbir-component-assign { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; margin-top: 0.75rem; }
```

- [ ] **Step 4: Verify it builds**

Run: `npm run build`
Expected: Build succeeds; `/pentadbir/structure` appears in the route list.

- [ ] **Step 5: Verify in the browser**

Start the dev server (preview_start with the app's launch config), log in as a Pentadbir account, visit `/pentadbir/structure`. Confirm: each component shows a `configured / required` badge; adding a criterion with a bad max flips the badge to `✗`; adding/deleting a sub-kriteria works; the component-assign dropdown lists Peneraju users.

- [ ] **Step 6: Commit**

```bash
git add "src/app/(app)/pentadbir/structure/page.tsx" "src/app/(app)/pentadbir/page.tsx" src/app/globals.css
git commit -m "Add Pentadbir criteria/sub-kriteria structure page"
```

---

## Task 12: PTJ category inline editing on the assignments page

**Files:**
- Modify: `src/app/(app)/pentadbir/criteria/page.tsx`, `src/app/(app)/pentadbir/criteria/actions.ts`

**Interfaces:**
- Consumes: `setPtjCategory` (Task 8); `PtjAssignmentSummary.category` (Task 8).
- Produces: `setPtjCategoryAction(ptjId)` bound action.

- [ ] **Step 1: Add the action** to `src/app/(app)/pentadbir/criteria/actions.ts`

```ts
export async function setPtjCategoryAction(
  ptjId: string,
  _previousState: PentadbirActionState,
  formData: FormData,
): Promise<PentadbirActionState> {
  const session = await authorizePentadbir();

  const category = String(formData.get(`category-${ptjId}`) ?? "").trim();

  try {
    await setPtjCategory({ ptjId, category: category || null, actorUserId: session.qstarUserId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menetapkan kategori PTJ." };
  }

  revalidatePath("/pentadbir/criteria");
  return { success: "Kategori PTJ berjaya dikemas kini." };
}
```

Add `setPtjCategory` to the existing `@/lib/db/commands` import at the top of the file.

- [ ] **Step 2: Add a category column to the PTJ table** in `src/app/(app)/pentadbir/criteria/page.tsx`

Import `setPtjCategoryAction` from `./actions`. In the `Penugasan PTJ` table, add a `<th>Kategori</th>` header, and in each PTJ row add a cell with an inline form:

```tsx
                  <td>
                    <ActionForm action={setPtjCategoryAction.bind(null, ptj.id)}>
                      <input
                        type="text"
                        name={`category-${ptj.id}`}
                        defaultValue={ptj.category ?? ""}
                        placeholder="Kategori"
                        aria-label={`Kategori untuk ${ptj.name}`}
                      />
                      <button type="submit">Simpan</button>
                    </ActionForm>
                  </td>
```

- [ ] **Step 3: Verify it builds**

Run: `npm run build`
Expected: Build succeeds.

- [ ] **Step 4: Commit**

```bash
git add "src/app/(app)/pentadbir/criteria/page.tsx" "src/app/(app)/pentadbir/criteria/actions.ts"
git commit -m "Add inline PTJ category editing on the assignments page"
```

---

## Task 13: Group-average domain helper + ranking category

**Files:**
- Create: `src/lib/domain/dashboard-groups.ts`
- Test: `tests/domain/dashboard-groups.test.ts`
- Modify: `src/lib/db/queries.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `type GroupAverage = { category: string; ptjCount: number; averageTotal: number }`
  - `averageTotalByCategory(rows: Array<{ category: string | null; total: number }>): GroupAverage[]`
  - `GlobalRankingRow` gains `category: string | null`.

- [ ] **Step 1: Write the failing test**

```ts
// tests/domain/dashboard-groups.test.ts
import { describe, expect, it } from "vitest";
import { averageTotalByCategory } from "../../src/lib/domain/dashboard-groups";

describe("averageTotalByCategory", () => {
  it("averages totals within each category and ignores uncategorised PTJ", () => {
    const result = averageTotalByCategory([
      { category: "Fakulti", total: 80 },
      { category: "Fakulti", total: 90 },
      { category: "Pusat", total: 70 },
      { category: null, total: 100 },
    ]);
    expect(result).toEqual([
      { category: "Fakulti", ptjCount: 2, averageTotal: 85 },
      { category: "Pusat", ptjCount: 1, averageTotal: 70 },
    ]);
  });

  it("returns an empty array when nothing is categorised", () => {
    expect(averageTotalByCategory([{ category: null, total: 50 }])).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- dashboard-groups`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```ts
// src/lib/domain/dashboard-groups.ts
// Pure aggregation for the Dashboard Keseluruhan "Analisis Perbandingan
// Kumpulan PTJ" chart. Groups published PTJ results by their (current)
// administrative category and averages the total score. Uncategorised
// PTJ (category null) are excluded. Categories are returned in ascending
// alphabetical order for a stable chart.

export type GroupAverage = { category: string; ptjCount: number; averageTotal: number };

export function averageTotalByCategory(
  rows: Array<{ category: string | null; total: number }>,
): GroupAverage[] {
  const byCategory = new Map<string, { sum: number; count: number }>();

  for (const row of rows) {
    if (row.category === null) continue;
    const bucket = byCategory.get(row.category) ?? { sum: 0, count: 0 };
    bucket.sum += row.total;
    bucket.count += 1;
    byCategory.set(row.category, bucket);
  }

  return Array.from(byCategory.entries())
    .map(([category, bucket]) => ({
      category,
      ptjCount: bucket.count,
      averageTotal: bucket.sum / bucket.count,
    }))
    .sort((a, b) => a.category.localeCompare(b.category, "ms"));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- dashboard-groups`
Expected: PASS.

- [ ] **Step 5: Add `category` to `getGlobalRanking`** in `src/lib/db/queries.ts`

- Add `category: string | null` to the `GlobalRankingRow` type.
- In the query's row generic, add `category: string | null`.
- Change the SELECT to `..., r.rank, p.category` (add `p.category`).
- In the `.map(...)`, add `category: row.category`.

- [ ] **Step 6: Verify it builds and tests pass**

Run: `npm run build && npm test -- dashboard-groups`
Expected: Build succeeds; tests pass.

- [ ] **Step 7: Commit**

```bash
git add src/lib/domain/dashboard-groups.ts tests/domain/dashboard-groups.test.ts src/lib/db/queries.ts
git commit -m "Add group-average helper and PTJ category to global ranking"
```

---

## Task 14: BarChart component + geometry test

**Files:**
- Create: `src/components/charts/bar-chart.tsx`
- Test: `tests/charts/bar-chart.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `type BarDatum = { label: string; value: number }`
  - `computeBars(data: BarDatum[], opts: { width: number; height: number; gap: number; maxValue?: number }): Array<{ label: string; value: number; x: number; y: number; width: number; height: number }>`
  - `BarChart(props: { data: BarDatum[]; title: string; maxValue?: number; valueFormatter?: (value: number) => string }): JSX.Element`

- [ ] **Step 1: Write the failing test** (pure geometry only — no DOM render, since no jsdom/testing-library is installed)

```ts
// tests/charts/bar-chart.test.ts
import { describe, expect, it } from "vitest";
import { computeBars } from "../../src/components/charts/bar-chart";

describe("computeBars", () => {
  it("scales bar heights to the max value and lays them out left to right", () => {
    const bars = computeBars(
      [
        { label: "A", value: 50 },
        { label: "B", value: 100 },
      ],
      { width: 210, height: 100, gap: 10 },
    );
    expect(bars).toHaveLength(2);
    // Two bars + one internal gap across width 210 => each bar 100 wide.
    expect(bars[0]!.width).toBe(100);
    expect(bars[0]!.x).toBe(0);
    expect(bars[1]!.x).toBe(110);
    // value 100 fills full height; value 50 fills half.
    expect(bars[1]!.height).toBe(100);
    expect(bars[1]!.y).toBe(0);
    expect(bars[0]!.height).toBe(50);
    expect(bars[0]!.y).toBe(50);
  });

  it("treats an all-zero dataset as zero-height bars (no divide-by-zero)", () => {
    const bars = computeBars([{ label: "A", value: 0 }], { width: 100, height: 80, gap: 10 });
    expect(bars[0]!.height).toBe(0);
    expect(bars[0]!.y).toBe(80);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- bar-chart`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```tsx
// src/components/charts/bar-chart.tsx
// Dependency-free inline-SVG bar chart for the Dashboard Keseluruhan.
// The codebase ships no charting library on purpose (portability, PRD
// §11); this keeps that property. `computeBars` is a pure function so the
// geometry is unit-testable without a DOM. The rendered SVG is theme-aware
// via CSS custom properties and carries an sr-only data table for
// accessibility.

export type BarDatum = { label: string; value: number };

type BarGeometry = {
  label: string;
  value: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export function computeBars(
  data: BarDatum[],
  opts: { width: number; height: number; gap: number; maxValue?: number },
): BarGeometry[] {
  const { width, height, gap } = opts;
  const count = data.length;
  if (count === 0) return [];

  const totalGap = gap * (count - 1);
  const barWidth = (width - totalGap) / count;
  const maxValue = opts.maxValue ?? Math.max(...data.map((datum) => datum.value), 0);

  return data.map((datum, index) => {
    const barHeight = maxValue > 0 ? (datum.value / maxValue) * height : 0;
    return {
      label: datum.label,
      value: datum.value,
      x: index * (barWidth + gap),
      y: height - barHeight,
      width: barWidth,
      height: barHeight,
    };
  });
}

export function BarChart({
  data,
  title,
  maxValue,
  valueFormatter = (value) => value.toFixed(2),
}: {
  data: BarDatum[];
  title: string;
  maxValue?: number;
  valueFormatter?: (value: number) => string;
}) {
  const width = 600;
  const height = 200;
  const gap = 16;
  const bars = computeBars(data, { width, height, gap, maxValue });

  if (data.length === 0) {
    return <p className="dashboard-empty-state">Tiada data untuk carta ini.</p>;
  }

  return (
    <figure className="dashboard-chart">
      <figcaption>{title}</figcaption>
      <svg
        viewBox={`0 0 ${width} ${height + 28}`}
        role="img"
        aria-label={title}
        className="dashboard-chart-svg"
        preserveAspectRatio="xMidYMid meet"
      >
        {bars.map((bar) => (
          <g key={bar.label}>
            <rect
              x={bar.x}
              y={bar.y}
              width={bar.width}
              height={bar.height}
              className="dashboard-chart-bar"
            />
            <text
              x={bar.x + bar.width / 2}
              y={height + 16}
              textAnchor="middle"
              className="dashboard-chart-label"
            >
              {bar.label}
            </text>
            <text
              x={bar.x + bar.width / 2}
              y={bar.y - 4}
              textAnchor="middle"
              className="dashboard-chart-value"
            >
              {valueFormatter(bar.value)}
            </text>
          </g>
        ))}
      </svg>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th>Label</th>
            <th>Nilai</th>
          </tr>
        </thead>
        <tbody>
          {data.map((datum) => (
            <tr key={datum.label}>
              <td>{datum.label}</td>
              <td>{valueFormatter(datum.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- bar-chart`
Expected: PASS.

- [ ] **Step 5: Add chart styles** — append to `src/app/globals.css`

```css
.dashboard-chart { margin: 1rem 0; }
.dashboard-chart-svg { width: 100%; height: auto; }
.dashboard-chart-bar { fill: var(--upm-accent, #1d4ed8); }
.dashboard-chart-label { fill: currentColor; font-size: 12px; }
.dashboard-chart-value { fill: currentColor; font-size: 11px; }
.sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
}
```

- [ ] **Step 6: Commit**

```bash
git add src/components/charts/bar-chart.tsx tests/charts/bar-chart.test.ts src/app/globals.css
git commit -m "Add dependency-free BarChart component with pure geometry"
```

---

## Task 15: Render charts on the Dashboard Keseluruhan

**Files:**
- Modify: `src/app/(app)/dashboard/page.tsx`

**Interfaces:**
- Consumes: `BarChart` (Task 14); `averageTotalByCategory` (Task 13); `getGlobalRanking` now returning `category` (Task 13).
- Produces: three charts in `GlobalDashboardBody`.

- [ ] **Step 1: Add imports** at the top of `src/app/(app)/dashboard/page.tsx`

```tsx
import { BarChart } from "@/components/charts/bar-chart";
import { averageTotalByCategory } from "@/lib/domain/dashboard-groups";
```

- [ ] **Step 2: Build chart data in `GlobalDashboardBody`** — after the existing `componentSummary` block, add:

```tsx
  const componentChartData = componentSummary
    ? [
        { label: "Komponen A", value: componentSummary.componentA },
        { label: "Komponen B", value: componentSummary.componentB },
        { label: "Komponen C", value: componentSummary.componentC },
      ]
    : [];

  const starChartData = STAR_BANDS.map(({ star }) => ({
    label: `${star}★`,
    value: stats.starDistribution[star],
  }));

  const groupAverages = averageTotalByCategory(
    ranking.map((row) => ({ category: row.category, total: row.total })),
  );
  const groupChartData = groupAverages.map((group) => ({
    label: group.category,
    value: group.averageTotal,
  }));
```

- [ ] **Step 3: Render the charts** — inside the returned JSX of `GlobalDashboardBody`, after the `Ringkasan Komponen (Purata)` section, add:

```tsx
      <section className="dashboard-section">
        <h2>Carta Pencapaian Mengikut Komponen</h2>
        <BarChart data={componentChartData} title="Purata markah mengikut komponen" />
      </section>

      <section className="dashboard-section">
        <h2>Carta Agihan Bintang</h2>
        <BarChart
          data={starChartData}
          title="Bilangan PTJ mengikut bintang"
          valueFormatter={(value) => String(value)}
        />
      </section>

      <section className="dashboard-section">
        <h2>Analisis Perbandingan Kumpulan PTJ</h2>
        {groupChartData.length === 0 ? (
          <p className="dashboard-empty-state">
            Tiada kategori PTJ ditetapkan. Tetapkan kategori PTJ di halaman Pentadbir untuk melihat perbandingan kumpulan.
          </p>
        ) : (
          <BarChart data={groupChartData} title="Purata markah keseluruhan mengikut kumpulan PTJ" />
        )}
      </section>
```

- [ ] **Step 4: Verify it builds**

Run: `npm run build`
Expected: Build succeeds.

- [ ] **Step 5: Verify in the browser**

Start the dev server, log in, publish a cycle (or view an already-published one). Confirm the three charts render on the Dashboard Keseluruhan; assign categories to a few PTJs via `/pentadbir/criteria`, re-publish is not required (group chart reads current category), reload `/dashboard`, and confirm the group-comparison chart now shows bars per category.

- [ ] **Step 6: Full regression + commit**

Run: `npm test && npm run build && npm run lint`
Expected: All unit tests pass; build and lint succeed.

```bash
git add "src/app/(app)/dashboard/page.tsx"
git commit -m "Render component, star, and PTJ-group charts on Dashboard Keseluruhan"
```

---

## Self-Review Notes

- **Spec coverage:** #1 criteria CRUD → Tasks 3-6, 11; sub-kriteria (descriptive) → Tasks 3, 6, 11; weightage guard + publish gate → Tasks 1, 2, 9; edit freeze → Tasks 1, 5. #2 component peneraju → Tasks 7, 10-11. #5 category schema/UI → Tasks 3, 8, 12; charts → Tasks 13-15; group comparison → Tasks 13, 15. All spec sections map to a task.
- **Type consistency:** `ComponentCode`/`"A"|"B"|"C"` used consistently; `StructureActionState`, `PtjAssignmentSummary.category`, `GlobalRankingRow.category`, `BarDatum`, `GroupAverage` referenced with the same shapes across producing and consuming tasks.
- **No DB unit-test harness invented:** command/UI correctness is verified via `npm run build` + `npm run lint` + browser checks, matching the existing project (pure logic is vitest-tested; DB flows are exercised in the browser / existing e2e). Task 5 Step 3 explicitly checks FK cascade behavior before relying on it.
