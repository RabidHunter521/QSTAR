// Read-only DB query functions for Sistem Q-STAR UPM.
// Populated incrementally by each task as specific read use cases
// (cycles, criteria, scores, published results, etc.) are implemented
// on top of src/lib/db/client.ts.
//
// Task 3 adds the identity/role/assignment lookups that back
// getQstarSession() (src/lib/auth/qstar-session.ts). These are the
// only place Q-STAR roles are read from -- never from the auth
// provider -- per the PRD's portability requirement (section 11).

import { query } from "./client";
import type {
  PublishedCriterionMark,
  PublishedPtjRow,
  PublishedSnapshotView,
} from "../export/published-view";

export type QstarUserRecord = {
  id: string;
  email: string;
  fullName: string;
  authProviderId: string | null;
  isActive: boolean;
};

type QstarUserRow = {
  id: string;
  email: string;
  full_name: string;
  auth_provider_id: string | null;
  is_active: boolean;
};

export async function findQstarUserByEmail(email: string): Promise<QstarUserRecord | null> {
  const rows = await query<QstarUserRow>(
    `select id, email, full_name, auth_provider_id, is_active
     from qstar_users
     where email = $1
     limit 1`,
    [email]
  );

  const row = rows[0];
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    authProviderId: row.auth_provider_id,
    isActive: row.is_active,
  };
}

export async function getQstarUserRoles(userId: string): Promise<string[]> {
  const rows = await query<{ role: string }>(
    `select role from qstar_user_roles where user_id = $1`,
    [userId]
  );

  return rows.map((row) => row.role);
}

// All criteria (across every cycle) this user has been assigned as
// Peneraju. Not scoped to a single "current" cycle: cycle-scoping of
// criteria access for a specific evaluation cycle is decided by later
// tasks' domain logic (e.g. the Peneraju module), which can intersect
// this list with a cycle's own criteria as needed.
export async function getQstarUserCriterionIds(userId: string): Promise<string[]> {
  const rows = await query<{ criterion_id: string }>(
    `select criterion_id from criterion_assignments where user_id = $1`,
    [userId]
  );

  return rows.map((row) => row.criterion_id);
}

// All PTJs (across every cycle) this user has been assigned to view.
// ptj_assignments is cycle-scoped in the schema (a user's PTJ
// assignment can change between cycles), but QstarSession itself is
// cycle-agnostic, so this returns the distinct set of PTJ ids the user
// has ever been assigned to; per-cycle narrowing is left to later
// tasks' domain logic.
export async function getQstarUserPtjIds(userId: string): Promise<string[]> {
  const rows = await query<{ ptj_id: string }>(
    `select distinct ptj_id from ptj_assignments where user_id = $1`,
    [userId]
  );

  return rows.map((row) => row.ptj_id);
}

// --------------------------------------------------------------------
// Task 5: Peneraju criterion workflow read queries.
// --------------------------------------------------------------------

export type ActiveCycle = {
  id: string;
  name: string;
};

// PRD 8.3 scopes Peneraju to "kriteria yang ditugaskan dalam kitaran
// aktif" (assigned criteria in the active cycle) -- there is at most
// one cycle with status = 'active' at a time.
export async function getActiveCycle(): Promise<ActiveCycle | null> {
  const rows = await query<{ id: string; name: string }>(
    `select id, name from cycles where status = 'active' limit 1`
  );

  return rows[0] ?? null;
}

export type AssignedCriterionSummary = {
  id: string;
  code: string;
  name: string;
  status: string;
};

// Criteria within a single cycle that the given criterion ids (already
// filtered to this user's assignments by the caller) resolve to,
// joined with each criterion's current submission status. A criterion
// with no criterion_submissions row yet has never been draft-saved, so
// it is reported as 'draft' (the same default the DB column itself
// uses).
export async function getAssignedCriteriaForCycle(
  cycleId: string,
  criterionIds: string[]
): Promise<AssignedCriterionSummary[]> {
  if (criterionIds.length === 0) {
    return [];
  }

  const rows = await query<{ id: string; code: string; name: string; status: string | null }>(
    `select c.id, c.code, c.name, cs.status
     from criteria c
     left join criterion_submissions cs on cs.cycle_id = c.cycle_id and cs.criterion_id = c.id
     where c.cycle_id = $1 and c.id = any($2::uuid[])
       and c.is_active = true and c.deleted_at is null
     order by c.sort_order, c.name`,
    [cycleId, criterionIds]
  );

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    status: row.status ?? "draft",
  }));
}

export type CriterionDetail = {
  id: string;
  code: string;
  name: string;
  maxScore: number;
};

export async function getCriterionDetail(
  cycleId: string,
  criterionId: string
): Promise<CriterionDetail | null> {
  const rows = await query<{ id: string; code: string; name: string; max_score: string }>(
    `select id, code, name, max_score from criteria
     where cycle_id = $1 and id = $2 and is_active = true and deleted_at is null limit 1`,
    [cycleId, criterionId]
  );

  const row = rows[0];
  if (!row) {
    return null;
  }

  return { id: row.id, code: row.code, name: row.name, maxScore: Number(row.max_score) };
}

export type PtjRecord = {
  id: string;
  name: string;
};

export async function getActivePtjs(): Promise<PtjRecord[]> {
  return query<PtjRecord>(`select id, name from ptjs where is_active order by display_order, name`);
}

// Existing scores for a (cycle, criterion), keyed by ptj_id, as
// strings -- matches the ScoreTable component's Record<string, string>
// values shape (form input values, not parsed numbers).
export async function getCriterionScores(
  cycleId: string,
  criterionId: string
): Promise<Record<string, string>> {
  const rows = await query<{ ptj_id: string; raw_score: string }>(
    `select ptj_id, raw_score from scores where cycle_id = $1 and criterion_id = $2`,
    [cycleId, criterionId]
  );

  return Object.fromEntries(rows.map((row) => [row.ptj_id, row.raw_score]));
}

export type CriterionSubmissionStatus = {
  status: string;
  returnedReason: string | null;
};

export async function getCriterionSubmissionStatus(
  cycleId: string,
  criterionId: string
): Promise<CriterionSubmissionStatus> {
  const rows = await query<{ status: string; returned_reason: string | null }>(
    `select status, returned_reason from criterion_submissions where cycle_id = $1 and criterion_id = $2 limit 1`,
    [cycleId, criterionId]
  );

  const row = rows[0];
  return { status: row?.status ?? "draft", returnedReason: row?.returned_reason ?? null };
}

export async function hasCriterionEvidence(cycleId: string, criterionId: string): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `select id from evidence_files where cycle_id = $1 and criterion_id = $2 limit 1`,
    [cycleId, criterionId]
  );

  return rows.length > 0;
}

// --------------------------------------------------------------------
// Task 6: Pentadbir user/role/assignment management read queries.
// --------------------------------------------------------------------

export type QstarUserWithRoles = {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  homePtjId: string | null;
  homePtjName: string | null;
  roles: string[];
};

// One row per qstar_users record, with a roles: string[] built up from
// the (possibly zero, possibly many) matching qstar_user_roles rows --
// a fresh user with no role yet still appears with roles: []. home_ptj_id
// (Phase C2, Peneraju only) is left-joined to ptjs for its name.
export async function listQstarUsersWithRoles(): Promise<QstarUserWithRoles[]> {
  const rows = await query<{
    id: string;
    email: string;
    full_name: string;
    is_active: boolean;
    home_ptj_id: string | null;
    home_ptj_name: string | null;
    role: string | null;
  }>(
    `select u.id, u.email, u.full_name, u.is_active, u.home_ptj_id, p.name as home_ptj_name, r.role
     from qstar_users u
     left join ptjs p on p.id = u.home_ptj_id
     left join qstar_user_roles r on r.user_id = u.id
     order by u.full_name, u.email`
  );

  const usersById = new Map<string, QstarUserWithRoles>();

  for (const row of rows) {
    let user = usersById.get(row.id);
    if (!user) {
      user = {
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        isActive: row.is_active,
        homePtjId: row.home_ptj_id,
        homePtjName: row.home_ptj_name,
        roles: [],
      };
      usersById.set(row.id, user);
    }
    if (row.role) {
      user.roles.push(row.role);
    }
  }

  return Array.from(usersById.values());
}

export type CriterionAssignmentSummary = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  componentCode: "A" | "B" | "C";
  maxScore: number;
  sortOrder: number;
  penerajuCode: string | null;
  isActive: boolean;
  assignedUsers: { id: string; fullName: string }[];
};

// All non-deleted criteria in the given cycle (active AND draft -- the
// Pentadbir "Set Kriteria dan Peneraju" page needs to manage both), each
// with its current Peneraju assignment(s) (criterion_assignments allows
// more than one Peneraju per criterion). A criterion with no assignment
// yet still appears, with an empty assignedUsers array. A soft-deleted
// criterion (deleted_at is not null) is excluded from every read.
export async function getCriteriaWithAssignmentsForCycle(
  cycleId: string
): Promise<CriterionAssignmentSummary[]> {
  const rows = await query<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    component_code: string;
    max_score: string;
    sort_order: number;
    peneraju_code: string | null;
    is_active: boolean;
    assigned_user_id: string | null;
    assigned_user_name: string | null;
  }>(
    `select c.id, c.code, c.name, c.description, c.component_code, c.max_score, c.sort_order,
            c.peneraju_code, c.is_active,
            u.id as assigned_user_id, u.full_name as assigned_user_name
     from criteria c
     left join criterion_assignments ca on ca.criterion_id = c.id
     left join qstar_users u on u.id = ca.user_id
     where c.cycle_id = $1 and c.deleted_at is null
     order by c.component_code, c.sort_order, c.name`,
    [cycleId]
  );

  const criteriaById = new Map<string, CriterionAssignmentSummary>();

  for (const row of rows) {
    let criterion = criteriaById.get(row.id);
    if (!criterion) {
      criterion = {
        id: row.id,
        code: row.code,
        name: row.name,
        description: row.description,
        componentCode: row.component_code as "A" | "B" | "C",
        maxScore: Number(row.max_score),
        sortOrder: row.sort_order,
        penerajuCode: row.peneraju_code,
        isActive: row.is_active,
        assignedUsers: [],
      };
      criteriaById.set(row.id, criterion);
    }
    if (row.assigned_user_id && row.assigned_user_name) {
      criterion.assignedUsers.push({ id: row.assigned_user_id, fullName: row.assigned_user_name });
    }
  }

  return Array.from(criteriaById.values());
}

// The set of criterion ids a given Peneraju is currently assigned to
// within a cycle -- feeds the per-Peneraju criteria access checklist
// so each checkbox can start pre-checked/unchecked correctly.
export async function getAssignedCriterionIdsForUserInCycle(
  cycleId: string,
  userId: string
): Promise<string[]> {
  const rows = await query<{ criterion_id: string }>(
    `select ca.criterion_id
     from criterion_assignments ca
     join criteria c on c.id = ca.criterion_id
     where c.cycle_id = $1 and ca.user_id = $2 and c.deleted_at is null`,
    [cycleId, userId]
  );
  return rows.map((row) => row.criterion_id);
}

export type PtjAssignmentSummary = {
  id: string;
  name: string;
  assignedUsers: { id: string; fullName: string }[];
};

// All active PTJs, each with its current ptj_assignments user(s) for
// the given cycle (ptj_assignments is cycle-scoped in the schema, so
// the join is filtered to this cycle_id rather than left unscoped).
export async function getPtjsWithAssignmentsForCycle(
  cycleId: string
): Promise<PtjAssignmentSummary[]> {
  const rows = await query<{
    id: string;
    name: string;
    assigned_user_id: string | null;
    assigned_user_name: string | null;
  }>(
    `select p.id, p.name, u.id as assigned_user_id, u.full_name as assigned_user_name
     from ptjs p
     left join ptj_assignments pa on pa.ptj_id = p.id and pa.cycle_id = $1
     left join qstar_users u on u.id = pa.user_id
     where p.is_active
     order by p.display_order, p.name`,
    [cycleId]
  );

  const ptjsById = new Map<string, PtjAssignmentSummary>();

  for (const row of rows) {
    let ptj = ptjsById.get(row.id);
    if (!ptj) {
      ptj = { id: row.id, name: row.name, assignedUsers: [] };
      ptjsById.set(row.id, ptj);
    }
    if (row.assigned_user_id && row.assigned_user_name) {
      ptj.assignedUsers.push({ id: row.assigned_user_id, fullName: row.assigned_user_name });
    }
  }

  return Array.from(ptjsById.values());
}

// --------------------------------------------------------------------
// Task 8: Pentadbir review/publish/download read queries.
// --------------------------------------------------------------------

export type CriterionReviewSummary = {
  id: string;
  code: string;
  name: string;
  componentCode: string;
  maxScore: number;
  status: string;
  returnedReason: string | null;
  submittedAt: string | null;
};

// Every criterion in a cycle plus its current criterion_submissions
// status -- the review page's per-criterion list. A criterion with no
// criterion_submissions row yet is reported as 'draft', same convention
// as getAssignedCriteriaForCycle/getCriterionSubmissionStatus above.
export async function getCriteriaWithStatusForCycle(
  cycleId: string
): Promise<CriterionReviewSummary[]> {
  const rows = await query<{
    id: string;
    code: string;
    name: string;
    component_code: string;
    max_score: string;
    status: string | null;
    returned_reason: string | null;
    submitted_at: string | null;
  }>(
    `select c.id, c.code, c.name, c.component_code, c.max_score, cs.status, cs.returned_reason, cs.submitted_at
     from criteria c
     left join criterion_submissions cs on cs.cycle_id = c.cycle_id and cs.criterion_id = c.id
     where c.cycle_id = $1 and c.is_active = true and c.deleted_at is null
     order by c.sort_order, c.code`,
    [cycleId]
  );

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    componentCode: row.component_code,
    maxScore: Number(row.max_score),
    status: row.status ?? "draft",
    returnedReason: row.returned_reason,
    submittedAt: row.submitted_at,
  }));
}

export type CriterionScoreRow = {
  ptjId: string;
  ptjName: string;
  rawScore: string;
};

// A criterion's 71 PTJ scores, joined with each PTJ's name, for the
// review page's read-only score table.
export async function getCriterionScoresWithPtjNames(
  cycleId: string,
  criterionId: string
): Promise<CriterionScoreRow[]> {
  const rows = await query<{ ptj_id: string; ptj_name: string; raw_score: string }>(
    `select s.ptj_id, p.name as ptj_name, s.raw_score
     from scores s
     join ptjs p on p.id = s.ptj_id
     where s.cycle_id = $1 and s.criterion_id = $2
     order by p.display_order, p.name`,
    [cycleId, criterionId]
  );

  return rows.map((row) => ({ ptjId: row.ptj_id, ptjName: row.ptj_name, rawScore: row.raw_score }));
}

export type EvidenceFileRecord = {
  originalFilename: string;
  storagePath: string;
};

// The one evidence file for a criterion, if any -- the review page uses
// storagePath to request a signed read URL from the EvidenceStorage
// adapter (never exposing the raw storage key to the browser directly).
export async function getCriterionEvidenceFile(
  cycleId: string,
  criterionId: string
): Promise<EvidenceFileRecord | null> {
  const rows = await query<{ original_filename: string; storage_path: string }>(
    `select original_filename, storage_path from evidence_files where cycle_id = $1 and criterion_id = $2 limit 1`,
    [cycleId, criterionId]
  );

  const row = rows[0];
  return row ? { originalFilename: row.original_filename, storagePath: row.storage_path } : null;
}

export type PublicationSnapshotSummary = {
  id: string;
  cycleId: string;
  snapshotNumber: number;
  publishedAt: string;
};

// The most recent publish/republish event for a cycle (highest
// snapshot_number), or null if the cycle has never been published --
// the review page shows "Belum diterbitkan" in that case.
export async function getLatestPublicationSnapshot(
  cycleId: string
): Promise<PublicationSnapshotSummary | null> {
  const rows = await query<{
    id: string;
    cycle_id: string;
    snapshot_number: number;
    published_at: string;
  }>(
    `select id, cycle_id, snapshot_number, published_at
     from publication_snapshots
     where cycle_id = $1
     order by snapshot_number desc
     limit 1`,
    [cycleId]
  );

  const row = rows[0];
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    cycleId: row.cycle_id,
    snapshotNumber: row.snapshot_number,
    publishedAt: row.published_at,
  };
}

export type PublishedFileRecord = {
  id: string;
  ptjId: string | null;
  fileType: string;
  originalFilename: string;
  storagePath: string;
};

// All generated output files for a snapshot (one excel_official row
// with ptjId null, plus one pdf_slip row per PTJ) -- the review page's
// download-link list.
export async function getPublishedFilesForSnapshot(
  snapshotId: string
): Promise<PublishedFileRecord[]> {
  const rows = await query<{
    id: string;
    ptj_id: string | null;
    file_type: string;
    original_filename: string;
    storage_path: string;
  }>(
    `select id, ptj_id, file_type, original_filename, storage_path
     from published_files
     where snapshot_id = $1
     order by file_type, ptj_id`,
    [snapshotId]
  );

  return rows.map((row) => ({
    id: row.id,
    ptjId: row.ptj_id,
    fileType: row.file_type,
    originalFilename: row.original_filename,
    storagePath: row.storage_path,
  }));
}

// Builds the PublishedSnapshotView (src/lib/export/published-view.ts)
// that the pure generators (generateExcel/generatePtjPdf) consume, by
// joining publication_snapshots (-> cycles.name), published_ptj_results
// (-> ptjs.name, ordered by rank), and published_criterion_results
// (-> criteria.code/name/component_code). criteriaColumns comes from
// the cycle's own criteria (not from published_criterion_results) so
// every column exists even if some PTJ is missing a mark for it, per
// the brief.
export async function getPublishedSnapshotView(
  snapshotId: string
): Promise<PublishedSnapshotView | null> {
  const snapshotRows = await query<{
    id: string;
    snapshot_number: number;
    cycle_id: string;
    cycle_name: string;
  }>(
    `select ps.id, ps.snapshot_number, ps.cycle_id, c.name as cycle_name
     from publication_snapshots ps
     join cycles c on c.id = ps.cycle_id
     where ps.id = $1`,
    [snapshotId]
  );
  const snapshot = snapshotRows[0];
  if (!snapshot) {
    return null;
  }

  const criteriaRows = await query<{
    id: string;
    code: string;
    name: string;
    component_code: string;
    peneraju_code: string | null;
  }>(
    `select id, code, name, component_code, peneraju_code from criteria where cycle_id = $1 order by component_code, code`,
    [snapshot.cycle_id]
  );
  const criteriaColumns = criteriaRows.map((row) => ({
    criterionId: row.id,
    criterionCode: row.code,
    criterionName: row.name,
    componentCode: row.component_code as "A" | "B" | "C",
    penerajuCode: row.peneraju_code,
  }));

  const ptjResultRows = await query<{
    ptj_id: string;
    ptj_name: string;
    component_a_score: string;
    component_b_score: string;
    component_c_score: string;
    total_score: string;
    star_rating: number;
    rank: number;
  }>(
    `select r.ptj_id, p.name as ptj_name, r.component_a_score, r.component_b_score,
            r.component_c_score, r.total_score, r.star_rating, r.rank
     from published_ptj_results r
     join ptjs p on p.id = r.ptj_id
     where r.snapshot_id = $1
     order by r.rank`,
    [snapshotId]
  );

  const criterionResultRows = await query<{
    ptj_id: string;
    criterion_id: string;
    raw_score: string;
    max_score: string;
    counted_in_total: boolean;
    criterion_code: string;
    criterion_name: string;
    component_code: string;
  }>(
    `select cr.ptj_id, cr.criterion_id, cr.raw_score, cr.max_score, cr.counted_in_total,
            c.code as criterion_code, c.name as criterion_name, c.component_code
     from published_criterion_results cr
     join criteria c on c.id = cr.criterion_id
     where cr.snapshot_id = $1`,
    [snapshotId]
  );

  const marksByPtjId = new Map<string, PublishedCriterionMark[]>();
  for (const row of criterionResultRows) {
    const marks = marksByPtjId.get(row.ptj_id) ?? [];
    marks.push({
      criterionId: row.criterion_id,
      criterionCode: row.criterion_code,
      criterionName: row.criterion_name,
      componentCode: row.component_code as "A" | "B" | "C",
      rawScore: Number(row.raw_score),
      maxScore: Number(row.max_score),
      countedInTotal: row.counted_in_total,
    });
    marksByPtjId.set(row.ptj_id, marks);
  }

  const ptjRows: PublishedPtjRow[] = ptjResultRows.map((row) => ({
    ptjId: row.ptj_id,
    ptjName: row.ptj_name,
    rank: row.rank,
    componentA: Number(row.component_a_score),
    componentB: Number(row.component_b_score),
    componentC: Number(row.component_c_score),
    total: Number(row.total_score),
    star: row.star_rating,
    criteria: marksByPtjId.get(row.ptj_id) ?? [],
  }));

  return {
    snapshotId: snapshot.id,
    snapshotNumber: snapshot.snapshot_number,
    cycleName: snapshot.cycle_name,
    criteriaColumns,
    ptjRows,
  };
}

// --------------------------------------------------------------------
// Task 9: Global (Keseluruhan UPM) and PTJ dashboard read queries.
// All reads here hit published_* tables only -- never scores,
// criterion_submissions, or any other draft/in-progress data -- per
// PRD 8.5's rule that dashboards show official, published results only.
// --------------------------------------------------------------------

export type PublishedCycleSummary = {
  cycleId: string;
  cycleName: string;
};

// Cycles that have at least one publication_snapshots row, most recent
// first -- backs the global dashboard's historical-cycle selector (PRD
// 8.5). A cycle with no snapshot yet (never published) is intentionally
// excluded here.
export async function listPublishedCycles(): Promise<PublishedCycleSummary[]> {
  const rows = await query<{ id: string; name: string }>(
    `select distinct c.id, c.name
     from cycles c
     join publication_snapshots ps on ps.cycle_id = c.id
     order by c.name desc`
  );

  return rows.map((row) => ({ cycleId: row.id, cycleName: row.name }));
}

export type GlobalRankingRow = {
  ptjId: string;
  ptjName: string;
  componentA: number;
  componentB: number;
  componentC: number;
  total: number;
  star: number;
  rank: number;
};

// The full published ranking, WITH scores, for a snapshot -- allowed on
// the global dashboard since PRD 8.5 makes the complete ranking visible
// to every authenticated UPM user once a cycle is published. This is
// distinct from getBenchmarkingList below, which strips scores for the
// PTJ dashboard's benchmarking list (PRD 8.4).
export async function getGlobalRanking(snapshotId: string): Promise<GlobalRankingRow[]> {
  const rows = await query<{
    ptj_id: string;
    ptj_name: string;
    component_a_score: string;
    component_b_score: string;
    component_c_score: string;
    total_score: string;
    star_rating: number;
    rank: number;
  }>(
    `select r.ptj_id, p.name as ptj_name, r.component_a_score, r.component_b_score,
            r.component_c_score, r.total_score, r.star_rating, r.rank
     from published_ptj_results r
     join ptjs p on p.id = r.ptj_id
     where r.snapshot_id = $1
     order by r.rank`,
    [snapshotId]
  );

  return rows.map((row) => ({
    ptjId: row.ptj_id,
    ptjName: row.ptj_name,
    componentA: Number(row.component_a_score),
    componentB: Number(row.component_b_score),
    componentC: Number(row.component_c_score),
    total: Number(row.total_score),
    star: row.star_rating,
    rank: row.rank,
  }));
}

export type PtjPublishedResult = {
  ptjId: string;
  ptjName: string;
  componentA: number;
  componentB: number;
  componentC: number;
  total: number;
  star: number;
  rank: number;
  ptjCount: number;
};

// One PTJ's own published totals/star/rank for a snapshot, plus the
// total number of PTJs in that snapshot (for the "rank X / N" display).
// Returns null if this PTJ has no published row in this snapshot.
export async function getPtjPublishedResult(
  snapshotId: string,
  ptjId: string
): Promise<PtjPublishedResult | null> {
  const rows = await query<{
    ptj_id: string;
    ptj_name: string;
    component_a_score: string;
    component_b_score: string;
    component_c_score: string;
    total_score: string;
    star_rating: number;
    rank: number;
    ptj_count: string;
  }>(
    `select r.ptj_id, p.name as ptj_name, r.component_a_score, r.component_b_score,
            r.component_c_score, r.total_score, r.star_rating, r.rank,
            (select count(*) from published_ptj_results where snapshot_id = $1) as ptj_count
     from published_ptj_results r
     join ptjs p on p.id = r.ptj_id
     where r.snapshot_id = $1 and r.ptj_id = $2
     limit 1`,
    [snapshotId, ptjId]
  );

  const row = rows[0];
  if (!row) {
    return null;
  }

  return {
    ptjId: row.ptj_id,
    ptjName: row.ptj_name,
    componentA: Number(row.component_a_score),
    componentB: Number(row.component_b_score),
    componentC: Number(row.component_c_score),
    total: Number(row.total_score),
    star: row.star_rating,
    rank: row.rank,
    ptjCount: Number(row.ptj_count),
  };
}

export type PtjCriterionBreakdownRow = {
  criterionId: string;
  criterionCode: string;
  criterionName: string;
  componentCode: "A" | "B" | "C";
  rawScore: number;
  maxScore: number;
  countedInTotal: boolean;
};

// A single PTJ's per-criterion published breakdown for a snapshot,
// including the two counted_in_total = false Component B criteria
// (shown but marked excluded on the PTJ dashboard, per PRD 8.4).
export async function getPtjCriterionBreakdown(
  snapshotId: string,
  ptjId: string
): Promise<PtjCriterionBreakdownRow[]> {
  const rows = await query<{
    criterion_id: string;
    criterion_code: string;
    criterion_name: string;
    component_code: string;
    raw_score: string;
    max_score: string;
    counted_in_total: boolean;
  }>(
    `select cr.criterion_id, c.code as criterion_code, c.name as criterion_name,
            c.component_code, cr.raw_score, cr.max_score, cr.counted_in_total
     from published_criterion_results cr
     join criteria c on c.id = cr.criterion_id
     where cr.snapshot_id = $1 and cr.ptj_id = $2
     order by c.component_code, c.sort_order, c.code`,
    [snapshotId, ptjId]
  );

  return rows.map((row) => ({
    criterionId: row.criterion_id,
    criterionCode: row.criterion_code,
    criterionName: row.criterion_name,
    componentCode: row.component_code as "A" | "B" | "C",
    rawScore: Number(row.raw_score),
    maxScore: Number(row.max_score),
    countedInTotal: row.counted_in_total,
  }));
}

export type BenchmarkingRow = {
  ptjName: string;
  rank: number;
};

// PRD 8.4 / acceptance criterion 9: the PTJ dashboard's benchmarking
// list must show every PTJ's name and rank only -- never total_score,
// component scores, or any criterion score. This is enforced here, in
// the query itself (only p.name and r.rank are selected), not by
// hiding columns in the UI, so no caller of this function can
// accidentally leak another PTJ's score.
export async function getBenchmarkingList(snapshotId: string): Promise<BenchmarkingRow[]> {
  const rows = await query<{ name: string; rank: number }>(
    `select p.name, r.rank
     from published_ptj_results r
     join ptjs p on p.id = r.ptj_id
     where r.snapshot_id = $1
     order by r.rank`,
    [snapshotId]
  );

  return rows.map((row) => ({ ptjName: row.name, rank: row.rank }));
}

// --------------------------------------------------------------------
// Task 4 (Pentadbir criteria CRUD / component peneraju / dashboard
// charts plan): structure read queries -- a cycle's A/B/C component
// configuration, criteria, and sub_criteria (added by the
// 202607120001 migration), plus the editability checks (published
// snapshot existence, active cycle status) the criteria-authoring
// feature needs before allowing edits.
// --------------------------------------------------------------------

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
    [cycleId]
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
  penerajuCode: string | null;
  isActive: boolean;
};

// Non-deleted criteria (active AND draft) for the Pentadbir structure/access
// pages. A soft-deleted criterion is excluded from every read.
export async function getCriteriaForStructure(cycleId: string): Promise<StructureCriterion[]> {
  const rows = await query<{
    id: string;
    component_code: string;
    code: string;
    name: string;
    description: string | null;
    max_score: string;
    sort_order: number;
    peneraju_code: string | null;
    is_active: boolean;
  }>(
    `select id, component_code, code, name, description, max_score, sort_order, peneraju_code, is_active
     from criteria where cycle_id = $1 and deleted_at is null
     order by component_code, sort_order, code`,
    [cycleId]
  );
  return rows.map((row) => ({
    id: row.id,
    componentCode: row.component_code as "A" | "B" | "C",
    code: row.code,
    name: row.name,
    description: row.description,
    maxScore: Number(row.max_score),
    sortOrder: row.sort_order,
    penerajuCode: row.peneraju_code,
    isActive: row.is_active,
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
    [cycleId]
  );
  return rows.map((row) => ({
    id: row.id,
    criterionId: row.criterion_id,
    name: row.name,
    description: row.description,
    sortOrder: row.sort_order,
  }));
}

// Whether a cycle has ever been published -- the criteria-authoring
// feature uses this to lock structural edits (adding/removing
// criteria/sub-criteria, changing max scores) once official output has
// been generated from the cycle's structure.
export async function hasPublishedSnapshotForCycle(cycleId: string): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `select id from publication_snapshots where cycle_id = $1 limit 1`,
    [cycleId]
  );
  return rows.length > 0;
}

export type ActiveCycleWithStatus = { id: string; name: string; status: string };

export async function getActiveCycleWithStatus(): Promise<ActiveCycleWithStatus | null> {
  const rows = await query<{ id: string; name: string; status: string }>(
    `select id, name, status from cycles where status = 'active' limit 1`
  );
  return rows[0] ?? null;
}
