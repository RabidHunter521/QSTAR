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
