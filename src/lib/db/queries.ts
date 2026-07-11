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
    `select id, code, name, max_score from criteria where cycle_id = $1 and id = $2 limit 1`,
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
  roles: string[];
};

// One row per qstar_users record, with a roles: string[] built up from
// the (possibly zero, possibly many) matching qstar_user_roles rows --
// a fresh user with no role yet still appears with roles: [].
export async function listQstarUsersWithRoles(): Promise<QstarUserWithRoles[]> {
  const rows = await query<{
    id: string;
    email: string;
    full_name: string;
    is_active: boolean;
    role: string | null;
  }>(
    `select u.id, u.email, u.full_name, u.is_active, r.role
     from qstar_users u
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
  assignedUsers: { id: string; fullName: string }[];
};

// All criteria in the given cycle, each with its current Peneraju
// assignment(s) (criterion_assignments allows more than one Peneraju
// per criterion). A criterion with no assignment yet still appears,
// with an empty assignedUsers array.
export async function getCriteriaWithAssignmentsForCycle(
  cycleId: string
): Promise<CriterionAssignmentSummary[]> {
  const rows = await query<{
    id: string;
    code: string;
    name: string;
    assigned_user_id: string | null;
    assigned_user_name: string | null;
  }>(
    `select c.id, c.code, c.name, u.id as assigned_user_id, u.full_name as assigned_user_name
     from criteria c
     left join criterion_assignments ca on ca.criterion_id = c.id
     left join qstar_users u on u.id = ca.user_id
     where c.cycle_id = $1
     order by c.sort_order, c.name`,
    [cycleId]
  );

  const criteriaById = new Map<string, CriterionAssignmentSummary>();

  for (const row of rows) {
    let criterion = criteriaById.get(row.id);
    if (!criterion) {
      criterion = { id: row.id, code: row.code, name: row.name, assignedUsers: [] };
      criteriaById.set(row.id, criterion);
    }
    if (row.assigned_user_id && row.assigned_user_name) {
      criterion.assignedUsers.push({ id: row.assigned_user_id, fullName: row.assigned_user_name });
    }
  }

  return Array.from(criteriaById.values());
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
