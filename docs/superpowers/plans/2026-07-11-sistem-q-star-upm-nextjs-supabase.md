# Sistem Q-STAR UPM Next.js + Supabase Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Sistem Q-STAR UPM as a Next.js application backed by Supabase, while keeping authentication, storage, schema, scoring, publication, and handover portable to a future UPM-managed technology stack.

**Architecture:** Next.js owns all screens, workflows, server-side authorization, scoring, ranking, official publication, Excel/PDF generation, and handover scripts. Supabase is the first infrastructure provider for PostgreSQL, email/password auth, and evidence file storage, accessed through provider interfaces so UPM can later replace Supabase Auth and Storage. Official dashboards read only from published snapshot tables, never from live draft/review data.

**Tech Stack:** Next.js App Router, TypeScript, Supabase PostgreSQL, Supabase Auth, Supabase Storage, server-side data access with PostgreSQL SQL migrations, Vitest for domain tests, Playwright for workflow tests, SheetJS or ExcelJS for Excel generation, React PDF or pdf-lib for PDF output.

## Global Constraints

- Primary requirement source: `docs/superpowers/specs/2026-07-11-sistem-q-star-upm-prd.md`.
- Application name: `Sistem Q-STAR UPM`.
- Login: authenticated UPM email login using email and password; only `@upm.edu.my` users are accepted.
- Roles: Pentadbir, Peneraju, PTJ, and Dashboard Keseluruhan UPM. Users can have multiple roles and assignments.
- Navigation: one combined menu showing every module permitted to the signed-in user.
- Global dashboard access: any authenticated `@upm.edu.my` user, after official publication only.
- Pentadbir access: assigned Pentadbir users only; Pentadbir can assign more Pentadbir, Peneraju, and PTJ users.
- Peneraju access: assigned criteria only; one evidence file per Peneraju criterion, not one file per PTJ mark.
- PTJ access: own PTJ details only; full cross-PTJ benchmarking list shows PTJ names and ranking only, without other PTJ scores.
- Current scoring: A Pengurusan 60, B Transformasi 30 using top three out of five criteria, C Pengurusan Pelanggan 10.
- Star scale: 1 = 0-59.99%, 2 = 60-69.99%, 3 = 70-79.99%, 4 = 80-89.99%, 5 = 90-100%.
- Ranking: total score descending, tied scores sorted alphabetically by PTJ name ascending.
- Publication: PTJ and global dashboards show official data only after Pentadbir publishes the official Excel/ranking snapshot.
- Logo: use the supplied `logo.png` at the top-left of every page, including login.
- Portability: keep Q-STAR roles in application tables, keep schema migrations in the repo, and isolate Supabase Auth and Storage behind provider interfaces.

---

## File Structure

- Create: `package.json` - scripts and pinned dependencies.
- Create: `next.config.ts`, `tsconfig.json`, `.env.example`, `.gitignore` - project configuration.
- Create: `src/app/layout.tsx` - root layout and global styles.
- Create: `src/app/(auth)/login/page.tsx` - login form.
- Create: `src/app/(app)/layout.tsx` - authenticated layout with logo and combined menu.
- Create: `src/app/(app)/dashboard/page.tsx` - Dashboard Keseluruhan UPM.
- Create: `src/app/(app)/pentadbir/page.tsx` - Pentadbir overview.
- Create: `src/app/(app)/pentadbir/criteria/page.tsx` - criteria, cycle, and assignment setup.
- Create: `src/app/(app)/pentadbir/review/page.tsx` - review, return, admin edit, approve, lock, generate, publish.
- Create: `src/app/(app)/peneraju/page.tsx` - assigned criteria list.
- Create: `src/app/(app)/peneraju/[criterionId]/page.tsx` - 71-PTJ score entry and one evidence upload.
- Create: `src/app/(app)/ptj/page.tsx` - PTJ dashboard and benchmarking list.
- Create: `src/components/app-shell.tsx`, `src/components/score-table.tsx`, `src/components/status-badge.tsx`, `src/components/dashboard-cards.tsx` - shared UI.
- Create: `src/lib/auth/auth-provider.ts`, `src/lib/auth/supabase-auth-provider.ts`, `src/lib/auth/qstar-session.ts` - authentication boundary and session model.
- Create: `src/lib/storage/evidence-storage.ts`, `src/lib/storage/supabase-evidence-storage.ts` - evidence storage boundary.
- Create: `src/lib/db/client.ts`, `src/lib/db/queries.ts`, `src/lib/db/commands.ts` - server-side database access.
- Create: `src/lib/domain/scoring.ts`, `src/lib/domain/ranking.ts`, `src/lib/domain/access.ts`, `src/lib/domain/publication.ts`, `src/lib/domain/audit.ts` - core Q-STAR rules.
- Create: `src/lib/export/excel.ts`, `src/lib/export/pdf.ts` - official output generation.
- Create: `src/lib/handover/integrity.ts` - migration verification checks.
- Create: `supabase/migrations/202607110001_initial_qstar_schema.sql` - portable PostgreSQL schema.
- Create: `supabase/migrations/202607110002_rls_and_storage.sql` - Supabase-specific RLS and Storage policies.
- Create: `scripts/seed-qstar.ts` - seed current scoring components, criteria, and 71 PTJ.
- Create: `scripts/verify-handover.ts` - compare records, files, snapshots, and audit trail counts during migration.
- Create: `docs/handover/migration.md` - UPM migration procedure.
- Create: `tests/domain/scoring.test.ts`, `tests/domain/access.test.ts`, `tests/domain/publication.test.ts` - unit tests.
- Create: `tests/e2e/qstar-workflow.spec.ts` - full workflow test.

## Task 1: Scaffold the Next.js Application

**Files:**
- Create: `package.json`
- Create: `next.config.ts`
- Create: `tsconfig.json`
- Create: `.env.example`
- Create: `.gitignore`
- Create: `src/app/layout.tsx`
- Create: `src/app/page.tsx`
- Create: `src/app/globals.css`
- Copy existing asset into app public folder: `public/logo.png`

**Interfaces:**
- Produces: a runnable Next.js project with `npm run dev`, `npm run test`, and `npm run test:e2e`.
- Produces: environment variable names used by later tasks: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `QSTAR_EVIDENCE_BUCKET`.

- [ ] **Step 1: Create dependency and script manifest**

Create `package.json`:

```json
{
  "name": "sistem-q-star-upm",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "seed:qstar": "tsx scripts/seed-qstar.ts",
    "verify:handover": "tsx scripts/verify-handover.ts"
  }
}
```

- [ ] **Step 2: Install pinned dependencies**

Run:

```bash
npm config set save-exact true
npm install next react react-dom @supabase/ssr @supabase/supabase-js exceljs lucide-react pdf-lib pg zod
npm install -D typescript @types/node @types/react @types/react-dom @types/pg vitest @playwright/test tsx
npx playwright install
```

Expected: `package.json` contains exact dependency versions and `package-lock.json` records the full dependency graph.

- [ ] **Step 3: Add environment template**

Create `.env.example`:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=
DATABASE_URL=
QSTAR_EVIDENCE_BUCKET=qstar-evidence
```

- [ ] **Step 4: Add root layout with Bahasa Melayu metadata**

Create `src/app/layout.tsx`:

```tsx
import "./globals.css";

export const metadata = {
  title: "Sistem Q-STAR UPM",
  description: "Sistem penarafan bintang pengurusan pentadbiran UPM",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ms">
      <body>{children}</body>
    </html>
  );
}
```

Create `src/app/page.tsx`:

```tsx
import { redirect } from "next/navigation";

export default function HomePage() {
  redirect("/login");
}
```

- [ ] **Step 5: Verify scaffold**

Run: `npm run test`
Expected: Vitest exits with no failing tests after the test files are added in later tasks.

Run: `npm run build`
Expected: build completes after `src/app/(auth)/login/page.tsx` is created in Task 3.

## Task 2: Create Portable Q-STAR Database Schema

**Files:**
- Create: `supabase/migrations/202607110001_initial_qstar_schema.sql`
- Create: `supabase/migrations/202607110002_rls_and_storage.sql`
- Create: `src/lib/db/client.ts`
- Create: `src/lib/db/queries.ts`
- Create: `src/lib/db/commands.ts`

**Interfaces:**
- Produces: tables `qstar_users`, `qstar_user_roles`, `cycles`, `ptjs`, `components`, `criteria`, `criterion_assignments`, `ptj_assignments`, `criterion_submissions`, `scores`, `evidence_files`, `audit_events`, `publication_snapshots`, `published_ptj_results`, `published_criterion_results`, `published_files`.
- Produces: server-side DB helper `query<T>(sql: string, params?: unknown[]): Promise<T[]>`.

- [ ] **Step 1: Write schema migration**

Create `supabase/migrations/202607110001_initial_qstar_schema.sql` with PostgreSQL tables, foreign keys, and constraints for the interfaces above. Use `numeric(6,2)` for displayable scores, `numeric(8,4)` for stored calculation values, `uuid` primary keys, and `created_at timestamptz default now()`.

Key constraints:

```sql
alter table qstar_users
  add constraint qstar_users_upm_email check (email ~* '^[A-Z0-9._%+-]+@upm\.edu\.my$');

alter table qstar_user_roles
  add constraint qstar_user_roles_role check (role in ('pentadbir', 'peneraju', 'ptj'));

alter table criteria
  add constraint criteria_component_code check (component_code in ('A', 'B', 'C'));

alter table criterion_submissions
  add constraint criterion_submissions_status check (status in ('draft', 'submitted', 'returned', 'approved', 'locked'));

alter table scores
  add constraint scores_non_negative check (raw_score >= 0);

create unique index one_score_per_ptj_criterion
  on scores(cycle_id, criterion_id, ptj_id);

create unique index one_evidence_per_criterion_submission
  on evidence_files(cycle_id, criterion_id);
```

- [ ] **Step 2: Add Supabase RLS and storage migration**

Create `supabase/migrations/202607110002_rls_and_storage.sql`:

```sql
alter table qstar_users enable row level security;
alter table qstar_user_roles enable row level security;
alter table cycles enable row level security;
alter table ptjs enable row level security;
alter table components enable row level security;
alter table criteria enable row level security;
alter table criterion_assignments enable row level security;
alter table ptj_assignments enable row level security;
alter table criterion_submissions enable row level security;
alter table scores enable row level security;
alter table evidence_files enable row level security;
alter table audit_events enable row level security;
alter table publication_snapshots enable row level security;
alter table published_ptj_results enable row level security;
alter table published_criterion_results enable row level security;
alter table published_files enable row level security;
```

Application server routes use service credentials and enforce access through `src/lib/domain/access.ts`. Browser clients must not receive the service role key.

- [ ] **Step 3: Add DB client**

Create `src/lib/db/client.ts`:

```ts
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes("supabase.co") ? { rejectUnauthorized: false } : undefined,
});

export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const result = await pool.query(sql, params);
  return result.rows as T[];
}
```

- [ ] **Step 4: Verify schema locally**

Run: `supabase db reset`
Expected: migrations apply without SQL errors.

## Task 3: Implement Auth, Stable Users, Roles, and Combined Navigation

**Files:**
- Create: `src/lib/auth/auth-provider.ts`
- Create: `src/lib/auth/supabase-auth-provider.ts`
- Create: `src/lib/auth/qstar-session.ts`
- Create: `src/lib/domain/access.ts`
- Create: `src/app/(auth)/login/page.tsx`
- Create: `src/app/(app)/layout.tsx`
- Create: `src/components/app-shell.tsx`
- Create: `tests/domain/access.test.ts`

**Interfaces:**
- Produces: `getQstarSession(): Promise<QstarSession | null>`.
- Produces: `getAllowedModules(session: QstarSession): AllowedModule[]`.
- Produces: a login page that rejects non-UPM email before auth submission and server-side after auth callback.

- [ ] **Step 1: Define session and role types**

Create `src/lib/auth/qstar-session.ts`:

```ts
export type QstarRole = "pentadbir" | "peneraju" | "ptj";

export type QstarSession = {
  authUserId: string;
  qstarUserId: string;
  email: string;
  roles: QstarRole[];
  criterionIds: string[];
  ptjIds: string[];
};

export function isUpmEmail(email: string): boolean {
  return /^[A-Z0-9._%+-]+@upm\.edu\.my$/i.test(email.trim());
}
```

- [ ] **Step 2: Write access tests**

Create `tests/domain/access.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { getAllowedModules } from "../../src/lib/domain/access";
import { isUpmEmail, QstarSession } from "../../src/lib/auth/qstar-session";

it("accepts only UPM email domain", () => {
  expect(isUpmEmail("ali@upm.edu.my")).toBe(true);
  expect(isUpmEmail("ali@student.upm.edu.my")).toBe(false);
  expect(isUpmEmail("ali@gmail.com")).toBe(false);
});

it("returns one combined menu for multi-role users", () => {
  const session: QstarSession = {
    authUserId: "auth-1",
    qstarUserId: "user-1",
    email: "ali@upm.edu.my",
    roles: ["pentadbir", "peneraju", "ptj"],
    criterionIds: ["criterion-1"],
    ptjIds: ["ptj-1"],
  };

  expect(getAllowedModules(session).map((module) => module.key)).toEqual([
    "dashboard",
    "pentadbir",
    "peneraju",
    "ptj",
  ]);
});
```

- [ ] **Step 3: Implement combined menu rule**

Create `src/lib/domain/access.ts`:

```ts
import type { QstarSession } from "../auth/qstar-session";

export type AllowedModule = {
  key: "dashboard" | "pentadbir" | "peneraju" | "ptj";
  label: string;
  href: string;
};

export function getAllowedModules(session: QstarSession): AllowedModule[] {
  const modules: AllowedModule[] = [
    { key: "dashboard", label: "Dashboard Keseluruhan UPM", href: "/dashboard" },
  ];

  if (session.roles.includes("pentadbir")) {
    modules.push({ key: "pentadbir", label: "Pentadbir", href: "/pentadbir" });
  }
  if (session.roles.includes("peneraju")) {
    modules.push({ key: "peneraju", label: "Peneraju", href: "/peneraju" });
  }
  if (session.roles.includes("ptj")) {
    modules.push({ key: "ptj", label: "PTJ", href: "/ptj" });
  }

  return modules;
}
```

- [ ] **Step 4: Run access tests**

Run: `npm run test -- tests/domain/access.test.ts`
Expected: both tests pass.

## Task 4: Implement Scoring, Star Bands, Ranking, and Publication Rules

**Files:**
- Create: `src/lib/domain/scoring.ts`
- Create: `src/lib/domain/ranking.ts`
- Create: `src/lib/domain/publication.ts`
- Create: `tests/domain/scoring.test.ts`
- Create: `tests/domain/publication.test.ts`

**Interfaces:**
- Produces: `calculateComponentScores(criteriaScores: CriterionScore[]): ComponentTotals`.
- Produces: `getStarBand(totalScore: number): 1 | 2 | 3 | 4 | 5`.
- Produces: `rankPtjResults(results: PtjTotal[]): RankedPtjResult[]`.
- Produces: `canPublishCycle(state: CyclePublicationState): PublicationDecision`.

- [ ] **Step 1: Write scoring tests**

Create `tests/domain/scoring.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { calculateComponentScores, getStarBand, rankPtjResults } from "../../src/lib/domain/scoring";

it("calculates A as six criteria, B as top three of five, and C as ten marks", () => {
  const totals = calculateComponentScores([
    { componentCode: "A", criterionId: "a1", score: 10 },
    { componentCode: "A", criterionId: "a2", score: 9 },
    { componentCode: "A", criterionId: "a3", score: 8 },
    { componentCode: "A", criterionId: "a4", score: 7 },
    { componentCode: "A", criterionId: "a5", score: 6 },
    { componentCode: "A", criterionId: "a6", score: 5 },
    { componentCode: "B", criterionId: "b1", score: 10 },
    { componentCode: "B", criterionId: "b2", score: 9 },
    { componentCode: "B", criterionId: "b3", score: 8 },
    { componentCode: "B", criterionId: "b4", score: 7 },
    { componentCode: "B", criterionId: "b5", score: 6 },
    { componentCode: "C", criterionId: "c1", score: 4 },
    { componentCode: "C", criterionId: "c2", score: 4 },
    { componentCode: "C", criterionId: "c3", score: 2 },
  ]);

  expect(totals.componentA).toBe(45);
  expect(totals.componentB).toBe(27);
  expect(totals.componentC).toBe(10);
  expect(totals.total).toBe(82);
});

it("uses the approved five-band star scale", () => {
  expect(getStarBand(59.99)).toBe(1);
  expect(getStarBand(60)).toBe(2);
  expect(getStarBand(69.99)).toBe(2);
  expect(getStarBand(70)).toBe(3);
  expect(getStarBand(80)).toBe(4);
  expect(getStarBand(90)).toBe(5);
});

it("sorts ranking by score descending then PTJ name alphabetically", () => {
  const ranked = rankPtjResults([
    { ptjId: "2", ptjName: "Zeta", total: 90 },
    { ptjId: "1", ptjName: "Alpha", total: 90 },
    { ptjId: "3", ptjName: "Beta", total: 80 },
  ]);

  expect(ranked.map((row) => row.ptjName)).toEqual(["Alpha", "Zeta", "Beta"]);
  expect(ranked.map((row) => row.rank)).toEqual([1, 2, 3]);
});
```

- [ ] **Step 2: Implement scoring**

Create `src/lib/domain/scoring.ts`:

```ts
export type ComponentCode = "A" | "B" | "C";

export type CriterionScore = {
  componentCode: ComponentCode;
  criterionId: string;
  score: number;
};

export type ComponentTotals = {
  componentA: number;
  componentB: number;
  componentC: number;
  total: number;
};

export type PtjTotal = {
  ptjId: string;
  ptjName: string;
  total: number;
};

export type RankedPtjResult = PtjTotal & {
  rank: number;
  star: 1 | 2 | 3 | 4 | 5;
};

export function calculateComponentScores(criteriaScores: CriterionScore[]): ComponentTotals {
  const componentA = criteriaScores
    .filter((score) => score.componentCode === "A")
    .reduce((sum, item) => sum + item.score, 0);

  const bScores = criteriaScores
    .filter((score) => score.componentCode === "B")
    .map((score) => score.score)
    .sort((a, b) => b - a);

  const componentB = bScores.slice(0, 3).reduce((sum, score) => sum + score, 0);

  const componentC = criteriaScores
    .filter((score) => score.componentCode === "C")
    .reduce((sum, item) => sum + item.score, 0);

  return {
    componentA,
    componentB,
    componentC,
    total: componentA + componentB + componentC,
  };
}

export function getStarBand(totalScore: number): 1 | 2 | 3 | 4 | 5 {
  if (totalScore >= 90) return 5;
  if (totalScore >= 80) return 4;
  if (totalScore >= 70) return 3;
  if (totalScore >= 60) return 2;
  return 1;
}

export function rankPtjResults(results: PtjTotal[]): RankedPtjResult[] {
  return [...results]
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return a.ptjName.localeCompare(b.ptjName, "ms");
    })
    .map((result, index) => ({
      ...result,
      rank: index + 1,
      star: getStarBand(result.total),
    }));
}
```

- [ ] **Step 3: Run scoring tests**

Run: `npm run test -- tests/domain/scoring.test.ts`
Expected: all scoring tests pass.

## Task 5: Build Peneraju Criterion Submission Workflow

**Files:**
- Create: `src/app/(app)/peneraju/page.tsx`
- Create: `src/app/(app)/peneraju/[criterionId]/page.tsx`
- Create: `src/components/score-table.tsx`
- Create: `src/lib/storage/evidence-storage.ts`
- Create: `src/lib/storage/supabase-evidence-storage.ts`
- Modify: `src/lib/db/commands.ts`
- Modify: `src/lib/domain/audit.ts`

**Interfaces:**
- Produces: `saveCriterionDraft(input: SaveCriterionDraftInput): Promise<void>`.
- Produces: `submitCriterion(input: SubmitCriterionInput): Promise<void>`.
- Produces: `EvidenceStorage.putEvidence(input: PutEvidenceInput): Promise<StoredEvidence>`.

- [ ] **Step 1: Define storage adapter**

Create `src/lib/storage/evidence-storage.ts`:

```ts
export type PutEvidenceInput = {
  cycleId: string;
  criterionId: string;
  uploadedByUserId: string;
  originalName: string;
  contentType: string;
  bytes: ArrayBuffer;
};

export type StoredEvidence = {
  storageProvider: "supabase";
  storageKey: string;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
};

export interface EvidenceStorage {
  putEvidence(input: PutEvidenceInput): Promise<StoredEvidence>;
  getSignedReadUrl(storageKey: string): Promise<string>;
}
```

- [ ] **Step 2: Add validation rules**

Allowed extensions: `.doc`, `.docx`, `.pdf`, `.xls`, `.xlsx`, `.png`.

Submission rule:

```ts
export function canSubmitCriterion(scoreCount: number, hasEvidence: boolean): boolean {
  return scoreCount === 71 && hasEvidence;
}
```

- [ ] **Step 3: Build score table UI**

Create `src/components/score-table.tsx` with 71 rows, one numeric input per PTJ, and inline validation for empty, non-numeric, negative, and over-maximum values. The component receives:

```ts
type ScoreTableProps = {
  ptjs: { id: string; name: string }[];
  maxScore: number;
  values: Record<string, string>;
  onChange: (ptjId: string, value: string) => void;
};
```

- [ ] **Step 4: Save audit event for draft and submit**

Add audit events with action values `criterion_draft_saved`, `criterion_evidence_uploaded`, and `criterion_submitted`. Each event stores `cycle_id`, `criterion_id`, `actor_user_id`, `before_value`, `after_value`, and `created_at`.

- [ ] **Step 5: Verify Peneraju workflow**

Run: `npm run test:e2e -- tests/e2e/qstar-workflow.spec.ts`
Expected: Peneraju can save draft, upload one evidence file, submit after 71 valid scores, and cannot submit with 70 scores or missing evidence.

## Task 6: Build Pentadbir User, Role, and Assignment Management

> **Inserted after initial planning (human-approved, see project audit notes):**
> the original plan never scheduled any way for a Pentadbir to create user
> accounts, assign roles, assign Peneraju to criteria, or assign users to
> PTJs — despite the PRD requiring all of it (section 8.2: Pentadbir manages
> "Peneraju, pengguna PTJ..."; acceptance criterion 2: "Pentadbir boleh
> menugaskan beberapa orang kepada peranan Pentadbir, Peneraju dan PTJ").
> Without this task, nobody — not even an initial Pentadbir — could ever log
> in, since Q-STAR roles live in the app's own tables (`qstar_users`,
> `qstar_user_roles`), not Supabase Auth metadata. This task fills that gap.
> All subsequent tasks were renumbered by one when this task was inserted
> (old Task 6 → 7, … old Task 10 → 11). A later split of the review/publish
> task (see Task 7's own header note) renumbered the tail again; the current
> headers below are authoritative.

**Files:**
- Create: `src/app/(app)/pentadbir/page.tsx` — Pentadbir overview, links to setup and review.
- Create: `src/app/(app)/pentadbir/criteria/page.tsx` — user/role/assignment setup (matches this file's original File Structure description: "criteria, cycle, and assignment setup" — cycle/criteria authoring itself stays out of scope, seeded by Task 10's seed script; this page owns the "assignment setup" half).
- Modify: `src/lib/auth/auth-provider.ts` — add a user-creation method to the `AuthProvider` interface.
- Modify: `src/lib/auth/supabase-auth-provider.ts` — implement it via the Supabase Admin API.
- Modify: `src/lib/db/commands.ts` — add user/role/assignment command functions.
- Modify: `src/lib/db/queries.ts` — add list queries for users/roles/assignments.

**Interfaces:**
- Produces: `AuthProvider.createUser(email: string, password: string): Promise<AuthUser>`.
- Produces: `createQstarUser(input: CreateQstarUserInput): Promise<{ id: string; email: string }>`.
- Produces: `assignRole(input: AssignRoleInput): Promise<void>`.
- Produces: `assignCriterion(input: AssignCriterionInput): Promise<void>`.
- Produces: `assignPtjUser(input: AssignPtjUserInput): Promise<void>`.
- Produces: `deactivateQstarUser(input: DeactivateQstarUserInput): Promise<void>`.

- [ ] **Step 1: Extend the auth-provider boundary**

Add to `src/lib/auth/auth-provider.ts`'s `AuthProvider` interface:

```ts
/**
 * Creates a new auth-provider account for a UPM staff member with a
 * Pentadbir-set temporary password. Implementations must reject
 * non-UPM-domain emails themselves, same as signInWithPassword.
 */
createUser(email: string, password: string): Promise<AuthUser>;
```

Implement it in `src/lib/auth/supabase-auth-provider.ts` using `@supabase/supabase-js`'s
`createClient(supabaseUrl, serviceRoleKey)` (the `SUPABASE_SERVICE_ROLE_KEY` env var
already exists from Task 5's evidence storage adapter — reuse it, do not add a second
service-role env var) and its `auth.admin.createUser({ email, password, email_confirm: true })`
API. `email_confirm: true` is required because there is no email-confirmation flow in
this app (PRD: Pentadbir provisions accounts directly, there is no public signup page).
Reject non-`@upm.edu.my` emails via `isUpmEmail` before calling the admin API, matching
`signInWithPassword`'s existing belt-and-suspenders pattern.

- [ ] **Step 2: Implement user/role/assignment commands**

Append to `src/lib/db/commands.ts`. Ground every column name in
`supabase/migrations/202607110001_initial_qstar_schema.sql`: `qstar_users` (columns
`email, full_name, auth_provider_id, is_active`), `qstar_user_roles` (unique on
`user_id, role`), `criterion_assignments` (unique on `criterion_id, user_id`),
`ptj_assignments` (unique on `cycle_id, ptj_id, user_id`).

```ts
export type CreateQstarUserInput = {
  email: string;
  fullName: string;
  temporaryPassword: string;
  initialRole: "pentadbir" | "peneraju" | "ptj";
  actorUserId?: string;
};

export type AssignRoleInput = {
  userId: string;
  role: "pentadbir" | "peneraju" | "ptj";
  actorUserId: string;
};

export type AssignCriterionInput = {
  criterionId: string;
  userId: string;
  assignedBy: string;
};

export type AssignPtjUserInput = {
  cycleId: string;
  ptjId: string;
  userId: string;
  assignedBy: string;
};

export type DeactivateQstarUserInput = {
  userId: string;
  actorUserId: string;
};
```

- `createQstarUser`: validate `isUpmEmail(input.email)`, call
  `authProvider.createUser(input.email, input.temporaryPassword)` to get the auth
  account, then `insert into qstar_users (email, full_name, auth_provider_id, is_active) values ($1, $2, $3, true)`,
  then `insert into qstar_user_roles (user_id, role) values ($1, $2)`, then
  `recordAuditEvent` with action `qstar_user_created`, `actorUserId: input.actorUserId ?? null`
  (nullable so the seed script's bootstrap Pentadbir — which has no prior actor — can
  call this too; `audit_events.actor_user_id` is already a nullable column). **Known,
  accepted limitation:** if the `qstar_users`/`qstar_user_roles` insert fails after the
  auth-provider account was already created (e.g. a duplicate email race), this task
  does not roll back the orphaned auth-provider account — document this in your report
  as a disclosed limitation, not a silent gap; building cross-system distributed
  rollback is out of scope for this task's size.
- `assignRole`: `insert into qstar_user_roles (user_id, role) values ($1, $2) on conflict (user_id, role) do nothing`,
  `recordAuditEvent` action `role_assigned`.
- `assignCriterion`: `insert into criterion_assignments (criterion_id, user_id, assigned_by) values ($1, $2, $3) on conflict (criterion_id, user_id) do nothing`,
  `recordAuditEvent` action `criterion_assigned` (include `criterionId` on the event).
- `assignPtjUser`: `insert into ptj_assignments (cycle_id, ptj_id, user_id, assigned_by) values ($1, $2, $3, $4) on conflict (cycle_id, ptj_id, user_id) do nothing`,
  `recordAuditEvent` action `ptj_user_assigned`.
- `deactivateQstarUser`: `update qstar_users set is_active = false, updated_at = now() where id = $1`,
  `recordAuditEvent` action `qstar_user_deactivated`. This is the access-revocation lever
  (matches `getQstarSession()`'s existing `is_active` check from Task 3) — granular
  per-role/per-assignment revoke is out of scope for this task; deactivation is
  all-or-nothing by design for this pass.

These functions must be plain, framework-agnostic exports (no Next.js request-scoped
assumptions) — Task 10's seed script calls `createQstarUser`/`assignRole` directly from
a standalone `tsx` script, the same way it already imports `query()` from
`src/lib/db/client.ts`, so nothing here may depend on cookies, headers, or a request
context.

- [ ] **Step 3: Add list queries**

Append to `src/lib/db/queries.ts`, following the existing style from Task 3:
`listQstarUsersWithRoles()` (join `qstar_users` + `qstar_user_roles`, one row per user
with a `roles: string[]`), a query for the active cycle's criteria with their current
`criterion_assignments` (join `criteria` + `criterion_assignments` + `qstar_users`,
filtered to `cycles.status = 'active'`), and a query for PTJs with their current
`ptj_assignments` for the active cycle.

- [ ] **Step 4: Build the Pentadbir pages**

Create `src/app/(app)/pentadbir/page.tsx` (Server Component): check
`session.roles.includes("pentadbir")` (`redirect("/dashboard")` if not, same per-role
pattern Task 5 established), show the active cycle's name and basic counts (criteria,
PTJs, users), and link to `/pentadbir/criteria` and `/pentadbir/review` (the review/
lock/publish page Task 8 builds).

Create `src/app/(app)/pentadbir/criteria/page.tsx` (Server Component): same role
check. Three sections, each backed by a Server Action calling the Step 2 commands:
1. User list (from Step 3's query) with a "create user" form (email, full name,
   temporary password, initial role) and a "deactivate" action per user.
2. The active cycle's criteria, each with an assign-Peneraju control (select from
   users with the `peneraju` role) calling `assignCriterion`.
3. The 71 PTJs, each with an assign-user control (select from users with the `ptj`
   role) calling `assignPtjUser`.

- [ ] **Step 5: Verify**

No new pure functions are introduced in this task (everything touches the auth
provider or the database), so — consistent with Task 3's precedent for auth-provider
work with no live Supabase/Postgres instance available in this environment — run:

Run: `npm run test` (confirm no regressions in existing tests)
Run: `npx tsc --noEmit` and `npx next lint` (confirm no errors)

Document in your report, same disclosure pattern as Tasks 3 and 5, that user
creation, role/criterion/PTJ assignment, and deactivation are implemented but
unverified against a live database — deferred to Task 12 (End-to-End Workflow
Verification), which now also depends on Task 10 seeding a bootstrap Pentadbir account
using these same commands.

## Task 7: Build Pentadbir Review, Approve, Lock, and Publish Snapshot (data layer)

> **Split after planning (human-approved):** the original single "Task 7:
> Review, Lock, Generate, and Publish" bundled the review/approve/lock/publish
> commands, the per-PTJ snapshot computation, the atomic multi-table publish,
> Excel generation, PDF generation, and the Pentadbir review UI into one unit —
> roughly 3x any other task, on the system's most correctness-critical surface.
> It is split into: **Task 7** (this task) — the data/workflow layer: review
> commands, the pure snapshot-computation function + unit tests, a transaction
> helper, and `publishCycle` writing the immutable data tables; and **Task 8** —
> the official file outputs (Excel, PDF, a `PublishedFileStorage` adapter) and
> the Pentadbir review page UI. Old Tasks 8–11 are renumbered to 9–12.

**Files:**
- Modify: `src/lib/db/client.ts` — add a `withTransaction` helper (the current file exposes only a pool-based `query()`; `publishCycle` needs true atomicity).
- Modify: `src/lib/domain/audit.ts` — allow `recordAuditEvent` to run inside a caller-supplied transaction (optional executor param, defaulting to today's pool behavior).
- Create: `src/lib/domain/snapshot.ts` — pure `computeCycleSnapshot(...)` (component A/B/C totals, Component B "top 3 of 5" with per-criterion `countedInTotal` flags, rank, star), reusing `rankPtjResults`/`getStarBand` from `scoring.ts`.
- Create: `tests/domain/snapshot.test.ts`.
- Modify: `src/lib/domain/publication.ts` — no rule change; `publishCycle` must call the existing `canPublishCycle`, not re-derive it.
- Modify: `src/lib/db/commands.ts` — add `returnCriterion`, `adminEditScore`, `approveCriterion`, `lockCriterion` (helper), and `publishCycle`.
- Modify: `src/lib/db/queries.ts` — add reads `publishCycle`/review need (criterion submissions for a cycle, all scores for a cycle, criteria metadata).

**Interfaces:**
- Produces: `returnCriterion(input: ReturnCriterionInput): Promise<void>`.
- Produces: `adminEditScore(input: AdminEditScoreInput): Promise<void>`.
- Produces: `approveCriterion(input: ApproveCriterionInput): Promise<void>`.
- Produces: `publishCycle(input: PublishCycleInput): Promise<{ snapshotId: string; snapshotNumber: number }>` — writes `publication_snapshots`, `published_ptj_results`, `published_criterion_results` atomically. (`published_files` is written by Task 8 when it generates the actual files.)
- Produces: `computeCycleSnapshot(input): CycleSnapshot` — pure, unit-tested.

Full step-by-step detail (command inputs, exact SQL grounded in the schema, the `withTransaction`/`recordAuditEvent` executor signatures, the snapshot-computation contract including the tie-break rule for Component B's counted criteria, and the state-transition guards) is written into `.superpowers/sdd/task-7-brief.md` before dispatch. Key constraints this task must honor:

- **State transitions:** `returnCriterion` only from `submitted` → `returned` (with a mandatory reason, audit `criterion_returned`). `approveCriterion` only from `submitted` → `approved` (audit `criterion_approved`). `adminEditScore` edits a single PTJ's `scores` row with a mandatory reason, records previous+new score, audit `admin_score_edited`; permitted only before publication and only on `submitted`/`approved` criteria (a returned/draft criterion belongs to the Peneraju). `lockCriterion` moves `approved` → `locked`; `publishCycle` locks every approved criterion as part of publishing (PRD 7: Lulus → Kunci → Terbit).
- **Publish gate:** build `CyclePublicationState` from the cycle's `criterion_submissions` rows and call `canPublishCycle` (Task 4); reject with its own `reason` when `canPublish` is false — do not re-derive the approved/locked check.
- **Atomicity:** all publish writes (lock updates, snapshot row, all 71 `published_ptj_results`, all `published_criterion_results`, and the publish audit event) run inside one `withTransaction`; a failure rolls back everything.
- **Snapshot correctness:** `snapshot_number` increments per cycle (re-publish creates a new snapshot, earlier ones remain — PRD 7). `published_criterion_results.counted_in_total` is `false` for exactly the two lowest Component B criteria per PTJ and `true` for all A/C and the top-3 B criteria; the computed component totals must equal what `calculateComponentScores` would produce for the same scores.

- [ ] **Step 1: Add the transaction helper and snapshot computation** (client.ts, snapshot.ts) — see brief.
- [ ] **Step 2: Write `tests/domain/snapshot.test.ts`** covering component math, the B "top 3 of 5" counted-flag selection (including a tie), ranking tie-break, and star bands — this is the task's real automated coverage.
- [ ] **Step 3: Implement the review/approve/lock commands** with their state-transition guards and audit events — see brief.
- [ ] **Step 4: Implement `publishCycle`** using `canPublishCycle`, `computeCycleSnapshot`, and `withTransaction` — see brief.
- [ ] **Step 5: Verify.** `publishCycle` and the review commands touch the database and can't be exercised without a live Postgres instance (no such instance in this environment — Tasks 3/5/6 precedent); defer their behavioral verification to Task 12. `computeCycleSnapshot` IS unit-tested here.

Run: `npm run test` (all domain tests incl. the new `snapshot.test.ts` pass, no regressions)
Run: `npx tsc --noEmit` and `npx next lint` (no errors)

## Task 8: Build Official Output Generation and Pentadbir Review UI

> **Split from the original Task 7 (see Task 7's header note).** This task turns
> the immutable snapshot Task 7 produces into the official Excel and PDF files
> and gives Pentadbir the UI to review, return, edit, approve, publish, and
> download.

**Files:**
- Create: `src/lib/storage/published-file-storage.ts` — `PublishedFileStorage` interface (portability boundary, mirroring Task 5's `EvidenceStorage`).
- Create: `src/lib/storage/supabase-published-file-storage.ts` — Supabase implementation.
- Create: `supabase/migrations/202607110004_published_files_bucket.sql` — a private `published` storage bucket (mirrors Task 5's `evidence` bucket migration).
- Create: `src/lib/export/excel.ts` — official cycle Excel from a published snapshot.
- Create: `src/lib/export/pdf.ts` — one decision PDF per PTJ from a published snapshot.
- Modify: `src/lib/db/commands.ts` — add `generateCycleOutputs(input)` writing `published_files` rows for the generated Excel + per-PTJ PDFs.
- Create: `src/app/(app)/pentadbir/review/page.tsx` + its Server Actions — the review/return/edit/approve/publish/download UI.

**Interfaces:**
- Produces: `generateExcel(snapshot): Promise<Uint8Array>` and `generatePtjPdf(ptjResult): Promise<Uint8Array>`.
- Produces: `PublishedFileStorage.putPublishedFile(...)` / `getSignedReadUrl(...)`.
- Produces: `generateCycleOutputs(input: { snapshotId: string; actorUserId: string }): Promise<void>` — reads the published snapshot, generates Excel + per-PTJ PDFs, uploads them via `PublishedFileStorage`, records `published_files` rows using the SAME `snapshotId` (acceptance criterion 8: one snapshot ID drives Excel/PDF/dashboard).

- [ ] **Step 1: Provision the `published` storage bucket** (migration, mirrors Task 5 Step 0).
- [ ] **Step 2: `PublishedFileStorage` interface + Supabase adapter** (mirrors Task 5's evidence storage).
- [ ] **Step 3: Excel generation** with `exceljs`: all 71 PTJ, columns ranking, PTJ name, every criterion mark, component A/B/C totals, total score, star rating, and publication snapshot ID.
- [ ] **Step 4: PDF generation** with `pdf-lib`: one PDF per PTJ — PTJ name, cycle, component breakdown, criteria breakdown, total, star, rank, snapshot ID.
- [ ] **Step 5: `generateCycleOutputs`** ties them together and records `published_files`.
- [ ] **Step 6: Pentadbir review page** (`session.roles.includes("pentadbir")` gate, same server-side pattern as Task 6) listing every criterion's status/scores/evidence with return/admin-edit/approve controls, a publish button (calls Task 7's `publishCycle`, then `generateCycleOutputs`), and download links for the generated Excel/PDF.
- [ ] **Step 7: Verify.** Excel/PDF generation from an in-memory snapshot object CAN be unit-tested (assert the file parses and contains expected rows/values); do that. DB-touching pieces (`generateCycleOutputs`, the page) defer to Task 12.

Run: `npm run test` (incl. new export tests) · `npx tsc --noEmit` · `npx next lint`

## Task 9: Build Dashboards and Official Views

**Files:**
- Create: `src/app/(app)/dashboard/page.tsx`
- Create: `src/app/(app)/ptj/page.tsx`
- Create: `src/components/dashboard-cards.tsx`
- Create: `src/components/status-badge.tsx`

**Interfaces:**
- Produces: Dashboard Keseluruhan UPM for any authenticated `@upm.edu.my` user.
- Produces: Dashboard PTJ that shows own score details and full ranking list without other PTJ scores.

- [ ] **Step 1: (superseded)** `src/components/app-shell.tsx` and the `(app)/layout.tsx` logo/menu wiring this step originally described were already built in Task 3 — nothing to do here. Proceed to Step 2.

- [ ] **Step 2: Build global dashboard**

Read only from `published_ptj_results` for the selected snapshot. Show total PTJ count, average score, highest score, lowest score, star distribution, full ranking with scores, and component summary.

- [ ] **Step 3: Build PTJ dashboard**

Read only from `published_ptj_results` for the user's assigned PTJ. Show own total, star, rank, component breakdown, criteria breakdown, and PDF download link.

- [ ] **Step 4: Hide other PTJ scores in PTJ benchmarking**

The PTJ benchmarking list must select only `rank` and `ptj_name` for all other PTJ rows. It must not return `total_score`, component totals, or criterion scores for other PTJs.

- [ ] **Step 5: Verify**

Dashboard access rules require a live published snapshot to exercise end to end — no
live Supabase/Postgres instance is available in this environment (same limitation
Tasks 3/5/6/7 already documented). Defer behavioral verification of "hidden before
publication, visible after, PTJ scores hidden from benchmarking" to Task 12.

Run: `npm run test` (confirm no regressions)
Run: `npx tsc --noEmit` and `npx next lint` (confirm no errors)

## Task 10: Seed Q-STAR Components, Criteria, and 71 PTJ

**Files:**
- Create: `scripts/seed-qstar.ts`
- Modify: `supabase/migrations/202607110001_initial_qstar_schema.sql` if lookup constraints need tightening.

**Interfaces:**
- Produces: one active cycle for 2025/2026.
- Produces: A, B, and C component records matching the PRD.
- Produces: fourteen criteria matching section 6.0.
- Produces: exactly 71 PTJ records from the approved UPM list.
- Produces: one bootstrap Pentadbir account, so the system is loginable at all
  (added per Task 6's insertion — see that task's header note).

- [ ] **Step 1: Add seed script**

Create `scripts/seed-qstar.ts` with arrays for components and criteria. Keep PTJ names in a `ptjs` array and assert `ptjs.length === 71` before inserting.

- [ ] **Step 2: Seed current scoring**

Insert:

```ts
const components = [
  { code: "A", name: "Pengurusan", maxScore: 60 },
  { code: "B", name: "Transformasi", maxScore: 30 },
  { code: "C", name: "Pengurusan Pelanggan", maxScore: 10 },
];
```

- [ ] **Step 2b: Seed a bootstrap Pentadbir account**

Import and call `createQstarUser` and `assignRole` from `src/lib/db/commands.ts`
(Task 6) directly — do not duplicate their logic in this script. Seed one account with
email `pentadbir@upm.edu.my`, a documented temporary password (read from a
`SEED_PENTADBIR_PASSWORD` env var, not hardcoded in the script, so it isn't committed
to the repo), full name `"Pentadbir Sistem"`, and `initialRole: "pentadbir"`. Skip
seeding it (log a message, don't error) if a `qstar_users` row with that email already
exists, so the script stays re-runnable. This is the only account Task 12's e2e suite
can rely on existing — everything else it needs (Peneraju/PTJ test accounts,
assignments) must be created through Task 6's UI/commands within the e2e test itself,
logged in as this bootstrap Pentadbir, not pre-seeded here.

- [ ] **Step 3: Verify seed**

Run: `npm run seed:qstar`
Expected: database contains one active cycle, three components, fourteen criteria, and exactly 71 PTJ.

## Task 11: Build Migration and Handover Package for UPM Stack

**Files:**
- Create: `docs/handover/migration.md`
- Create: `scripts/verify-handover.ts`
- Modify: `.env.example`

**Interfaces:**
- Produces: documented export, staging restore, file copy, integrity check, cutover, and rollback procedure.
- Produces: `npm run verify:handover` integrity check.

- [ ] **Step 1: Document the migration process**

Create `docs/handover/migration.md` with these sections:

```md
# Sistem Q-STAR UPM Migration and Handover

## Scope
This guide moves Sistem Q-STAR UPM from the initial Next.js + Supabase environment to a UPM-managed stack while preserving users, role assignments, PTJ assignments, cycles, criteria, scores, evidence metadata, evidence files, audit events, publication snapshots, Excel files, and PDFs.

## Export From Supabase
1. Freeze Pentadbir writes during the export window.
2. Export PostgreSQL roles, schema, and data using Supabase CLI database dump commands.
3. Export evidence objects from the configured storage bucket.
4. Export environment configuration without exposing production secrets in shared documents.

## Restore To UPM Staging
1. Restore schema migrations.
2. Restore data.
3. Copy evidence files to the UPM storage provider.
4. Configure the auth provider adapter for UPM SSO or UPM-approved email/password login.
5. Configure the storage provider adapter for the UPM evidence store.

## Integrity Checks
Run `npm run verify:handover` and compare counts for users, roles, cycles, PTJ, criteria, scores, evidence metadata, storage objects, audit events, publication snapshots, published PTJ results, Excel files, and PDFs.

## Cutover
1. Put the old system in read-only mode.
2. Run a final export and restore delta.
3. Run integrity checks.
4. Switch DNS or deployment routing to the UPM environment.
5. Keep the old system available read-only until UPM signs off.

## Rollback
If integrity checks fail, keep users on the old system, preserve the failed staging logs, and repeat restore after fixing the cause.
```

- [ ] **Step 2: Add integrity script**

Create `scripts/verify-handover.ts`:

```ts
import { query } from "../src/lib/db/client";

const expectedTables = [
  "qstar_users",
  "qstar_user_roles",
  "cycles",
  "ptjs",
  "components",
  "criteria",
  "criterion_assignments",
  "ptj_assignments",
  "criterion_submissions",
  "scores",
  "evidence_files",
  "audit_events",
  "publication_snapshots",
  "published_ptj_results",
  "published_criterion_results",
  "published_files",
];

async function main() {
  for (const table of expectedTables) {
    const rows = await query<{ count: string }>(`select count(*)::text as count from ${table}`);
    console.log(`${table}: ${rows[0].count}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
```

- [ ] **Step 3: Verify handover script**

Run: `npm run verify:handover`
Expected: every expected table prints one count and the command exits with code 0.

## Task 12: End-to-End Workflow Verification

**Files:**
- Create: `tests/e2e/qstar-workflow.spec.ts`
- Modify: route and command files found by the failing e2e tests.

**Interfaces:**
- Produces: repeatable proof that the PRD workflow is wired end to end.

- [ ] **Step 1: Write e2e coverage**

Create `tests/e2e/qstar-workflow.spec.ts` with these scenarios:

```ts
import { expect, test } from "@playwright/test";

test("Q-STAR official workflow", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("E-mel").fill("pentadbir@upm.edu.my");
  await page.getByLabel("Kata laluan").fill("password");
  await page.getByRole("button", { name: "Log masuk" }).click();

  await expect(page.getByText("Dashboard Keseluruhan UPM")).toBeVisible();
  await expect(page.getByText("Pentadbir")).toBeVisible();

  await page.goto("/pentadbir/review");
  await expect(page.getByText("Belum diterbitkan")).toBeVisible();
});
```

Add separate tests for Peneraju submission, Pentadbir return/edit/approve, publish snapshot, global dashboard visibility, and PTJ benchmarking privacy.

- [ ] **Step 2: Run all verification**

Run: `npm run test`
Expected: all domain tests pass.

Run: `npm run test:e2e`
Expected: all workflow tests pass against seeded local data.

Run: `npm run build`
Expected: production build exits with code 0.

## Self-Review Checklist

- Spec coverage: tasks cover login, roles, combined menu, 71 PTJ scoring, one evidence per Peneraju criterion, Pentadbir review/edit/approve/lock/publish, official Excel/PDF/dashboard outputs, global dashboard, PTJ dashboard privacy, audit trail, scoring formula, star scale, ranking tie rules, and migration portability.
- Placeholder scan completed against banned planning markers and deferred-work wording.
- Type consistency: session, score, publication, and storage interfaces are named once and reused across tasks.
- Portability coverage: auth and storage adapters are explicit; Q-STAR roles live in application tables; handover includes DB export, file copy, staging restore, integrity checks, cutover, and rollback.
