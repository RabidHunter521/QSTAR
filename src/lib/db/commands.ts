// Write/command DB functions for Sistem Q-STAR UPM.
// Populated incrementally by each task as specific write use cases
// (submitting scores, approving, locking, publishing, audit writes,
// etc.) are implemented on top of src/lib/db/client.ts.
//
// Task 5 adds the Peneraju criterion workflow commands: saving a score
// draft, submitting a criterion, and uploading its evidence file. All
// three use the plain query() helper (not an ORM) -- same rationale as
// src/lib/db/queries.ts (Task 3): RLS has zero policies on these
// tables, so application code is the only reader/writer. Every write
// that changes workflow state or data is paired with an audit_events
// row via src/lib/domain/audit.ts, per PRD section 9.

import { query } from "./client";
import { getActiveCycle } from "./queries";
import { recordAuditEvent } from "../domain/audit";
import { ALLOWED_EVIDENCE_EXTENSIONS, canSubmitCriterion } from "../storage/evidence-storage";
import { createSupabaseEvidenceStorage } from "../storage/supabase-evidence-storage";
import type { StoredEvidence } from "../storage/evidence-storage";
import { isUpmEmail } from "../auth/qstar-session";
import { createSupabaseAuthProvider } from "../auth/supabase-auth-provider";

export type SaveCriterionDraftInput = {
  cycleId: string;
  criterionId: string;
  actorUserId: string;
  scores: { ptjId: string; score: number }[];
};

export type SubmitCriterionInput = {
  cycleId: string;
  criterionId: string;
  actorUserId: string;
};

export type SaveCriterionEvidenceInput = {
  cycleId: string;
  criterionId: string;
  uploadedByUserId: string;
  originalName: string;
  contentType: string;
  bytes: ArrayBuffer;
};

// Statuses in which a criterion's scores/submission may still be
// edited by its Peneraju: a fresh row (no criterion_submissions row
// yet, i.e. status undefined) or one explicitly in 'draft' or
// 'returned'. Once 'submitted', 'approved', or 'locked', the criterion
// is out of the Peneraju's hands -- editing further would silently
// undo whatever a Pentadbir has already reviewed/approved/locked,
// undermining the finalization guarantee the lock/publish pipeline
// depends on (PRD section 7).
const EDITABLE_STATUSES = new Set(["draft", "returned"]);

function assertCriterionIsEditable(status: string | undefined): void {
  if (status !== undefined && !EDITABLE_STATUSES.has(status)) {
    throw new Error(
      `Kriteria ini berstatus "${status}" dan tidak boleh disunting lagi oleh Peneraju.`,
    );
  }
}

// Saves (or updates) one PTJ's score for a criterion, and ensures a
// criterion_submissions row exists in 'draft' status. Scores may only
// be edited while the criterion is still in an editable status (no row
// yet, 'draft', or 'returned') -- see assertCriterionIsEditable above.
// A plain draft save must also never downgrade a row that has already
// moved past draft -- "on conflict ... do nothing" below only creates
// the row if it doesn't exist yet; it never overwrites an existing
// row's status.
export async function saveCriterionDraft(input: SaveCriterionDraftInput): Promise<void> {
  const submissionRows = await query<{ status: string }>(
    `select status from criterion_submissions where cycle_id = $1 and criterion_id = $2`,
    [input.cycleId, input.criterionId],
  );
  assertCriterionIsEditable(submissionRows[0]?.status);

  for (const { ptjId, score } of input.scores) {
    await query(
      `insert into scores (cycle_id, criterion_id, ptj_id, raw_score, updated_by)
       values ($1, $2, $3, $4, $5)
       on conflict (cycle_id, criterion_id, ptj_id)
       do update set raw_score = excluded.raw_score, updated_by = excluded.updated_by, updated_at = now()`,
      [input.cycleId, input.criterionId, ptjId, score, input.actorUserId],
    );
  }

  await query(
    `insert into criterion_submissions (cycle_id, criterion_id, status)
     values ($1, $2, 'draft')
     on conflict (cycle_id, criterion_id) do nothing`,
    [input.cycleId, input.criterionId],
  );

  await recordAuditEvent({
    cycleId: input.cycleId,
    criterionId: input.criterionId,
    actorUserId: input.actorUserId,
    action: "criterion_draft_saved",
    afterValue: input.scores,
  });
}

// Submits a criterion for review, per PRD 8.3: all 71 PTJ scores must
// be entered and the criterion's one evidence file must be uploaded.
// Throws (rather than silently no-oping) when those conditions are not
// met -- the caller/UI is responsible for surfacing the error.
export async function submitCriterion(input: SubmitCriterionInput): Promise<void> {
  const submissionRows = await query<{ status: string }>(
    `select status from criterion_submissions where cycle_id = $1 and criterion_id = $2`,
    [input.cycleId, input.criterionId],
  );
  const previousStatus = submissionRows[0]?.status ?? "draft";
  assertCriterionIsEditable(submissionRows[0]?.status);

  const criterionRows = await query<{ max_score: string }>(
    `select max_score from criteria where cycle_id = $1 and id = $2`,
    [input.cycleId, input.criterionId],
  );
  const criterion = criterionRows[0];
  if (!criterion) {
    throw new Error("Kriteria tidak wujud dalam kitaran ini.");
  }
  const maxScore = Number(criterion.max_score);

  const scoreRows = await query<{ score_count: string; over_max_count: string }>(
    `select count(*) as score_count, count(*) filter (where raw_score > $3) as over_max_count
     from scores where cycle_id = $1 and criterion_id = $2`,
    [input.cycleId, input.criterionId, maxScore],
  );
  const scoreCount = Number(scoreRows[0]?.score_count ?? 0);
  const overMaxCount = Number(scoreRows[0]?.over_max_count ?? 0);

  if (overMaxCount > 0) {
    throw new Error("Terdapat markah PTJ yang melebihi markah maksimum kriteria ini.");
  }

  const evidenceRows = await query<{ id: string }>(
    `select id from evidence_files where cycle_id = $1 and criterion_id = $2`,
    [input.cycleId, input.criterionId],
  );
  const hasEvidence = evidenceRows.length > 0;

  if (!canSubmitCriterion(scoreCount, hasEvidence)) {
    throw new Error(
      "Kriteria ini belum lengkap: 71 markah PTJ dan satu fail bukti diperlukan sebelum boleh dihantar.",
    );
  }

  await query(
    `update criterion_submissions
     set status = 'submitted', submitted_by = $1, submitted_at = now()
     where cycle_id = $2 and criterion_id = $3`,
    [input.actorUserId, input.cycleId, input.criterionId],
  );

  await recordAuditEvent({
    cycleId: input.cycleId,
    criterionId: input.criterionId,
    actorUserId: input.actorUserId,
    action: "criterion_submitted",
    beforeValue: { status: previousStatus },
    afterValue: { status: "submitted" },
  });
}

// Uploads a criterion's evidence file (via the EvidenceStorage
// adapter) and persists its metadata into evidence_files. The
// "on conflict (cycle_id, criterion_id) do update" implements PRD
// 8.3's "replace evidence before locking": a Peneraju may re-upload to
// replace the criterion's one evidence file at any point before it is
// locked.
export async function saveCriterionEvidence(input: SaveCriterionEvidenceInput): Promise<StoredEvidence> {
  const extension = input.originalName.split(".").pop()?.toLowerCase() ?? "";

  if (!isAllowedEvidenceExtension(extension)) {
    throw new Error(
      `Jenis fail tidak disokong. Fail mesti salah satu daripada: ${ALLOWED_EVIDENCE_EXTENSIONS.join(", ")}.`,
    );
  }

  const storage = createSupabaseEvidenceStorage();
  const stored = await storage.putEvidence({
    cycleId: input.cycleId,
    criterionId: input.criterionId,
    uploadedByUserId: input.uploadedByUserId,
    originalName: input.originalName,
    contentType: input.contentType,
    bytes: input.bytes,
  });

  await query(
    `insert into evidence_files (cycle_id, criterion_id, original_filename, file_extension, content_type, checksum, size_bytes, storage_provider, storage_path, uploaded_by)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     on conflict (cycle_id, criterion_id) do update
       set original_filename = excluded.original_filename,
           file_extension = excluded.file_extension,
           content_type = excluded.content_type,
           checksum = excluded.checksum,
           size_bytes = excluded.size_bytes,
           storage_path = excluded.storage_path,
           uploaded_by = excluded.uploaded_by,
           uploaded_at = now()`,
    [
      input.cycleId,
      input.criterionId,
      stored.originalName,
      extension,
      stored.contentType,
      stored.sha256,
      stored.sizeBytes,
      stored.storageProvider,
      stored.storageKey,
      input.uploadedByUserId,
    ],
  );

  await recordAuditEvent({
    cycleId: input.cycleId,
    criterionId: input.criterionId,
    actorUserId: input.uploadedByUserId,
    action: "criterion_evidence_uploaded",
    afterValue: {
      originalFilename: stored.originalName,
      sizeBytes: stored.sizeBytes,
      sha256: stored.sha256,
    },
  });

  return stored;
}

function isAllowedEvidenceExtension(
  extension: string,
): extension is (typeof ALLOWED_EVIDENCE_EXTENSIONS)[number] {
  return (ALLOWED_EVIDENCE_EXTENSIONS as readonly string[]).includes(extension);
}

// --------------------------------------------------------------------
// Task 6: Pentadbir user, role, and assignment management commands.
//
// Every command below writes an audit_events row via recordAuditEvent.
// audit_events.cycle_id is NOT NULL in the schema
// (supabase/migrations/202607110001_initial_qstar_schema.sql), but
// user creation, role assignment, and deactivation are genuinely
// cycle-agnostic operations (a user account, a role, and an
// active/inactive flag all outlive any single evaluation cycle) --
// unlike assignCriterion/assignPtjUser, their own inputs carry no
// cycleId. resolveAuditCycleId() below falls back to the active cycle
// for these, the same "current cycle" concept already used throughout
// this codebase (getActiveCycle, PRD 8.3). This is a design decision
// not spelled out in the task brief; see task-6-report.md for the
// resulting operational dependency this creates for Task 9's seed
// script (it must seed a cycle before bootstrapping the first
// Pentadbir account, or this throws).
// --------------------------------------------------------------------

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

async function resolveAuditCycleId(): Promise<string> {
  const activeCycle = await getActiveCycle();
  if (!activeCycle) {
    throw new Error(
      "Tiada kitaran aktif; tidak dapat merekod peristiwa audit untuk tindakan ini.",
    );
  }
  return activeCycle.id;
}

// Creates a Q-STAR user end-to-end: an auth-provider account (via the
// AuthProvider boundary), the app-owned qstar_users identity row, and
// its initial role. actorUserId is optional/nullable so Task 9's seed
// script can call this to bootstrap the very first Pentadbir account,
// which by definition has no prior actor to attribute the audit event
// to.
//
// Known, accepted limitation: if the qstar_users/qstar_user_roles
// inserts below fail after the auth-provider account has already been
// created (e.g. a duplicate email race), this function does not roll
// back the orphaned auth-provider account. Cross-system distributed
// rollback (e.g. a compensating auth.admin.deleteUser call, which has
// its own failure modes) is out of scope for this task's size -- see
// task-6-report.md.
export async function createQstarUser(
  input: CreateQstarUserInput,
): Promise<{ id: string; email: string }> {
  const email = input.email.trim();

  if (!isUpmEmail(email)) {
    throw new Error("Emel mesti menggunakan domain @upm.edu.my.");
  }

  const authProvider = createSupabaseAuthProvider();
  const authUser = await authProvider.createUser(email, input.temporaryPassword);

  const userRows = await query<{ id: string; email: string }>(
    `insert into qstar_users (email, full_name, auth_provider_id, is_active)
     values ($1, $2, $3, true)
     returning id, email`,
    [email, input.fullName, authUser.id],
  );
  const user = userRows[0];
  if (!user) {
    throw new Error("Gagal mencipta rekod pengguna Q-STAR.");
  }

  await query(
    `insert into qstar_user_roles (user_id, role) values ($1, $2)`,
    [user.id, input.initialRole],
  );

  const cycleId = await resolveAuditCycleId();
  await recordAuditEvent({
    cycleId,
    actorUserId: input.actorUserId ?? null,
    action: "qstar_user_created",
    afterValue: { userId: user.id, email: user.email, initialRole: input.initialRole },
  });

  return { id: user.id, email: user.email };
}

// Grants an additional role to an existing user. Idempotent: assigning
// a role the user already holds is a no-op (unique (user_id, role)).
export async function assignRole(input: AssignRoleInput): Promise<void> {
  await query(
    `insert into qstar_user_roles (user_id, role)
     values ($1, $2)
     on conflict (user_id, role) do nothing`,
    [input.userId, input.role],
  );

  const cycleId = await resolveAuditCycleId();
  await recordAuditEvent({
    cycleId,
    actorUserId: input.actorUserId,
    action: "role_assigned",
    afterValue: { userId: input.userId, role: input.role },
  });
}

// Assigns a Peneraju to a criterion. Unlike createQstarUser/assignRole,
// this has a natural cycleId: the criterion's own cycle_id, looked up
// directly rather than assumed to be the active cycle, so assignments
// can still be corrected against a non-active (e.g. locked) cycle if
// ever needed.
export async function assignCriterion(input: AssignCriterionInput): Promise<void> {
  const criterionRows = await query<{ cycle_id: string }>(
    `select cycle_id from criteria where id = $1`,
    [input.criterionId],
  );
  const criterion = criterionRows[0];
  if (!criterion) {
    throw new Error("Kriteria tidak wujud.");
  }

  await query(
    `insert into criterion_assignments (criterion_id, user_id, assigned_by)
     values ($1, $2, $3)
     on conflict (criterion_id, user_id) do nothing`,
    [input.criterionId, input.userId, input.assignedBy],
  );

  await recordAuditEvent({
    cycleId: criterion.cycle_id,
    criterionId: input.criterionId,
    actorUserId: input.assignedBy,
    action: "criterion_assigned",
    afterValue: { criterionId: input.criterionId, userId: input.userId },
  });
}

// Assigns a PTJ-role user to view a given PTJ within a cycle.
export async function assignPtjUser(input: AssignPtjUserInput): Promise<void> {
  await query(
    `insert into ptj_assignments (cycle_id, ptj_id, user_id, assigned_by)
     values ($1, $2, $3, $4)
     on conflict (cycle_id, ptj_id, user_id) do nothing`,
    [input.cycleId, input.ptjId, input.userId, input.assignedBy],
  );

  await recordAuditEvent({
    cycleId: input.cycleId,
    actorUserId: input.assignedBy,
    action: "ptj_user_assigned",
    afterValue: { ptjId: input.ptjId, userId: input.userId },
  });
}

// Revokes a user's access entirely (getQstarSession()'s is_active
// check, Task 3). All-or-nothing by design for this pass -- granular
// per-role/per-assignment revoke is out of scope.
export async function deactivateQstarUser(input: DeactivateQstarUserInput): Promise<void> {
  await query(
    `update qstar_users set is_active = false, updated_at = now() where id = $1`,
    [input.userId],
  );

  const cycleId = await resolveAuditCycleId();
  await recordAuditEvent({
    cycleId,
    actorUserId: input.actorUserId,
    action: "qstar_user_deactivated",
    afterValue: { userId: input.userId },
  });
}
