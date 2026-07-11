// getQstarSession() resolves the authenticated Supabase user (via the
// auth-provider boundary, never trusted directly) to the stable Q-STAR
// identity and role/assignment data that live in the app's own tables
// (qstar_users, qstar_user_roles, criterion_assignments,
// ptj_assignments). This is the only place role claims should be read
// from for authorization -- never from the auth provider's own user
// object or metadata, per the PRD's portability requirement (section
// 11: "Peranan Q-STAR mesti disimpan dalam jadual aplikasi sendiri,
// bukan dalam metadata pengguna yang boleh diubah oleh pengguna.").
//
// Deliberately kept in its own module, separate from
// src/lib/auth/qstar-session.ts: this file (transitively, via the
// Supabase auth provider and src/lib/db/*) imports "next/headers" and
// "pg", which only run on the server. qstar-session.ts's isUpmEmail()
// is also imported directly by the client-side login form (for the
// pre-submit domain check), so it must stay free of any server-only
// imports -- colocating getQstarSession() there would pull "pg" and
// "next/headers" into the browser bundle and break the client build.

import { isUpmEmail, type QstarRole, type QstarSession } from "./qstar-session";
import { createSupabaseAuthProvider } from "./supabase-auth-provider";
import {
  findQstarUserByEmail,
  getQstarUserCriterionIds,
  getQstarUserPtjIds,
  getQstarUserRoles,
} from "../db/queries";

function isQstarRole(value: string): value is QstarRole {
  return value === "pentadbir" || value === "peneraju" || value === "ptj";
}

export async function getQstarSession(): Promise<QstarSession | null> {
  const authProvider = createSupabaseAuthProvider();
  const authUser = await authProvider.getCurrentAuthUser();

  if (!authUser || !isUpmEmail(authUser.email)) {
    return null;
  }

  const qstarUser = await findQstarUserByEmail(authUser.email);

  // A Supabase-authenticated user with no matching qstar_users row (or
  // one that has been deactivated by a Pentadbir) has no stable Q-STAR
  // identity yet. Per the portability constraint, Q-STAR roles and
  // identity live only in the app's own tables, never in auth-provider
  // metadata -- so this is treated as "no session" rather than
  // fabricating a session with zero roles/assignments.
  if (!qstarUser || !qstarUser.isActive) {
    return null;
  }

  const [roleRows, criterionIds, ptjIds] = await Promise.all([
    getQstarUserRoles(qstarUser.id),
    getQstarUserCriterionIds(qstarUser.id),
    getQstarUserPtjIds(qstarUser.id),
  ]);

  return {
    authUserId: authUser.id,
    qstarUserId: qstarUser.id,
    email: qstarUser.email,
    roles: roleRows.filter(isQstarRole),
    criterionIds,
    ptjIds,
  };
}
