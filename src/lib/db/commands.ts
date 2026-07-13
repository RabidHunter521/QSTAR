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

import { query, withTransaction, type Tx } from "./client";
import { recordAuditEvent } from "../domain/audit";
import { ALLOWED_EVIDENCE_EXTENSIONS, canSubmitCriterion } from "../storage/evidence-storage";
import { createSupabaseEvidenceStorage } from "../storage/supabase-evidence-storage";
import type { StoredEvidence } from "../storage/evidence-storage";
import { isUpmEmail } from "../auth/qstar-session";
import { createSupabaseAuthProvider } from "../auth/supabase-auth-provider";
import { canPublishCycle, type CriterionPublicationStatus } from "../domain/publication";
import { computeCycleSnapshot } from "../domain/snapshot";
import { createSupabasePublishedFileStorage } from "../storage/supabase-published-file-storage";
import { generateExcel } from "../export/excel";
import { generatePtjPdf } from "../export/pdf";
import { getPublishedSnapshotView, hasPublishedSnapshotForCycle } from "./queries";
import { isCycleStructureEditable, validateComponentTotals } from "../domain/criteria-structure";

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
// createQstarUser, assignRole, and deactivateQstarUser pass
// cycleId: null -- user creation, role assignment, and deactivation
// are genuinely cycle-independent operations (a user account, a role,
// and an active/inactive flag all outlive any single evaluation
// cycle), unlike assignCriterion/assignPtjUser which have a natural
// cycle to attach to. audit_events.cycle_id is nullable in the schema
// specifically to support this (Task 6 fix round 1; see
// task-6-report.md) -- an earlier version of this file fell back to
// "whichever cycle happens to be active" and threw when none was
// active, which both misrepresented the audit trail and, worse, could
// leave a mutation committed with no audit row at all if the throw
// happened after the insert/update above. Passing null instead is
// correct and requires no active cycle to exist.
// --------------------------------------------------------------------

export type CreateQstarUserInput = {
  email: string;
  fullName: string;
  temporaryPassword: string;
  initialRole: "pentadbir" | "peneraju" | "ptj";
  // Optional home PTJ (Phase C2), set only for Peneraju accounts. Purely
  // informational -- see the 202607130001 migration.
  homePtjId?: string | null;
  actorUserId?: string;
};

export type UpdatePenerajuInfoInput = {
  userId: string;
  fullName: string;
  homePtjId: string | null;
  actorUserId: string;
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
    `insert into qstar_users (email, full_name, auth_provider_id, is_active, home_ptj_id)
     values ($1, $2, $3, true, $4)
     returning id, email`,
    [email, input.fullName, authUser.id, input.homePtjId ?? null],
  );
  const user = userRows[0];
  if (!user) {
    throw new Error("Gagal mencipta rekod pengguna Q-STAR.");
  }

  await query(
    `insert into qstar_user_roles (user_id, role) values ($1, $2)`,
    [user.id, input.initialRole],
  );

  await recordAuditEvent({
    cycleId: null,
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

  await recordAuditEvent({
    cycleId: null,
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

export type UnassignCriterionInput = { criterionId: string; userId: string; actorUserId: string };

// Revokes a single Peneraju's access to a single criterion (the
// counterpart to assignCriterion, used by the per-Peneraju criteria
// access checklist so a criterion unchecked in the UI actually loses
// its criterion_assignments row rather than only appearing revoked).
export async function unassignCriterion(input: UnassignCriterionInput): Promise<void> {
  const criterionRows = await query<{ cycle_id: string }>(
    `select cycle_id from criteria where id = $1`,
    [input.criterionId],
  );
  const criterion = criterionRows[0];
  if (!criterion) {
    throw new Error("Kriteria tidak wujud.");
  }

  await query(
    `delete from criterion_assignments where criterion_id = $1 and user_id = $2`,
    [input.criterionId, input.userId],
  );

  await recordAuditEvent({
    cycleId: criterion.cycle_id,
    criterionId: input.criterionId,
    actorUserId: input.actorUserId,
    action: "criterion_unassigned",
    beforeValue: { criterionId: input.criterionId, userId: input.userId },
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

  await recordAuditEvent({
    cycleId: null,
    actorUserId: input.actorUserId,
    action: "qstar_user_deactivated",
    afterValue: { userId: input.userId },
  });
}

// Updates a Peneraju's editable account info (Phase C2): full name + home
// PTJ. Email/roles are intentionally untouched -- email is tied to the
// auth-provider login (changing it means re-provisioning that account), so
// this page keeps it read-only.
export async function updatePenerajuInfo(input: UpdatePenerajuInfoInput): Promise<void> {
  const beforeRows = await query<{ full_name: string; home_ptj_id: string | null }>(
    `select full_name, home_ptj_id from qstar_users where id = $1`,
    [input.userId],
  );
  const before = beforeRows[0];
  if (!before) {
    throw new Error("Pengguna tidak wujud.");
  }

  await query(
    `update qstar_users set full_name = $2, home_ptj_id = $3, updated_at = now() where id = $1`,
    [input.userId, input.fullName, input.homePtjId],
  );

  await recordAuditEvent({
    cycleId: null,
    actorUserId: input.actorUserId,
    action: "peneraju_info_updated",
    beforeValue: { fullName: before.full_name, homePtjId: before.home_ptj_id },
    afterValue: { fullName: input.fullName, homePtjId: input.homePtjId },
  });
}

// --------------------------------------------------------------------
// Task 7: Pentadbir review/approve/lock/publish commands (data layer).
//
// State machine reminder (PRD section 7, "Lulus -> Kunci -> Terbit"):
// draft -> submitted (Peneraju, Task 5) -> returned | approved
// (Pentadbir review) -> locked (as part of publishCycle) -> published
// (immutable published_* rows exist). returnCriterion/approveCriterion
// only ever transition FROM 'submitted' -- a criterion that is still
// draft/returned belongs to the Peneraju, and one already
// approved/locked has moved past the point where a fresh
// return-or-approve decision makes sense. Every transition here reads
// current status first and throws (never silently no-ops) when the
// transition isn't legal, matching submitCriterion's convention above.
// --------------------------------------------------------------------

export type ReturnCriterionInput = {
  cycleId: string;
  criterionId: string;
  actorUserId: string;
  reason: string;
};

export type AdminEditScoreInput = {
  cycleId: string;
  criterionId: string;
  ptjId: string;
  actorUserId: string;
  newScore: number;
  reason: string;
};

export type ApproveCriterionInput = {
  cycleId: string;
  criterionId: string;
  actorUserId: string;
};

export type PublishCycleInput = { cycleId: string; actorUserId: string };

function assertNonEmptyReason(reason: string, context: string): void {
  if (reason.trim().length === 0) {
    throw new Error(`Sebab diperlukan untuk ${context}.`);
  }
}

// Pentadbir returns a submitted criterion to its Peneraju for
// correction. Only legal from 'submitted' -- a criterion that hasn't
// been submitted yet has nothing to return, and one already
// approved/locked has moved past review.
export async function returnCriterion(input: ReturnCriterionInput): Promise<void> {
  assertNonEmptyReason(input.reason, "memulangkan kriteria");

  const submissionRows = await query<{ status: string }>(
    `select status from criterion_submissions where cycle_id = $1 and criterion_id = $2`,
    [input.cycleId, input.criterionId],
  );
  const currentStatus = submissionRows[0]?.status;
  if (currentStatus !== "submitted") {
    throw new Error("Hanya kriteria berstatus 'submitted' boleh dipulangkan.");
  }

  await query(
    `update criterion_submissions
     set status = 'returned', returned_by = $1, returned_at = now(), returned_reason = $2
     where cycle_id = $3 and criterion_id = $4`,
    [input.actorUserId, input.reason, input.cycleId, input.criterionId],
  );

  await recordAuditEvent({
    cycleId: input.cycleId,
    criterionId: input.criterionId,
    actorUserId: input.actorUserId,
    action: "criterion_returned",
    reason: input.reason,
    beforeValue: { status: "submitted" },
    afterValue: { status: "returned" },
  });
}

// Pentadbir approves a submitted criterion. Only legal from
// 'submitted'.
export async function approveCriterion(input: ApproveCriterionInput): Promise<void> {
  const submissionRows = await query<{ status: string }>(
    `select status from criterion_submissions where cycle_id = $1 and criterion_id = $2`,
    [input.cycleId, input.criterionId],
  );
  const currentStatus = submissionRows[0]?.status;
  if (currentStatus !== "submitted") {
    throw new Error("Hanya kriteria berstatus 'submitted' boleh diluluskan.");
  }

  await query(
    `update criterion_submissions
     set status = 'approved', approved_by = $1, approved_at = now()
     where cycle_id = $2 and criterion_id = $3`,
    [input.actorUserId, input.cycleId, input.criterionId],
  );

  await recordAuditEvent({
    cycleId: input.cycleId,
    criterionId: input.criterionId,
    actorUserId: input.actorUserId,
    action: "criterion_approved",
    beforeValue: { status: "submitted" },
    afterValue: { status: "approved" },
  });
}

export type ApproveAllSubmittedCriteriaInput = { cycleId: string; actorUserId: string };

// C4's "Luluskan Semua": bulk-approves every criterion currently
// 'submitted' in the cycle, applying the same submitted -> approved
// transition + 'criterion_approved' audit event approveCriterion uses,
// one per criterion. Runs in a single transaction so either every
// eligible criterion is approved or none is. Safely a no-op (returns 0)
// when nothing is submitted -- the final publish gate (canPublishCycle)
// still enforces that everything is approved/locked before Terbitkan.
export async function approveAllSubmittedCriteria(
  input: ApproveAllSubmittedCriteriaInput,
): Promise<{ approvedCount: number }> {
  return withTransaction(async (tx) => {
    const submittedRows = await tx.query<{ criterion_id: string }>(
      `select criterion_id from criterion_submissions where cycle_id = $1 and status = 'submitted'`,
      [input.cycleId],
    );

    for (const row of submittedRows) {
      await tx.query(
        `update criterion_submissions
         set status = 'approved', approved_by = $1, approved_at = now()
         where cycle_id = $2 and criterion_id = $3 and status = 'submitted'`,
        [input.actorUserId, input.cycleId, row.criterion_id],
      );

      await recordAuditEvent(
        {
          cycleId: input.cycleId,
          criterionId: row.criterion_id,
          actorUserId: input.actorUserId,
          action: "criterion_approved",
          beforeValue: { status: "submitted" },
          afterValue: { status: "approved" },
        },
        tx,
      );
    }

    return { approvedCount: submittedRows.length };
  });
}

// Pentadbir corrects a single PTJ's score during review. Permitted only
// before publication and only while the criterion is 'submitted' or
// 'approved' -- a 'draft'/'returned' criterion still belongs to the
// Peneraju, and a 'locked' one is finalized (publishCycle locks every
// approved criterion, so once locked no further edits are allowed
// outside of a fresh cycle/republish).
export async function adminEditScore(input: AdminEditScoreInput): Promise<void> {
  assertNonEmptyReason(input.reason, "menyunting markah");

  const criterionRows = await query<{ max_score: string }>(
    `select max_score from criteria where cycle_id = $1 and id = $2`,
    [input.cycleId, input.criterionId],
  );
  const criterion = criterionRows[0];
  if (!criterion) {
    throw new Error("Kriteria tidak wujud dalam kitaran ini.");
  }
  const maxScore = Number(criterion.max_score);

  const submissionRows = await query<{ status: string }>(
    `select status from criterion_submissions where cycle_id = $1 and criterion_id = $2`,
    [input.cycleId, input.criterionId],
  );
  const currentStatus = submissionRows[0]?.status;
  if (currentStatus !== "submitted" && currentStatus !== "approved") {
    throw new Error(
      "Markah hanya boleh disunting oleh Pentadbir semasa kriteria berstatus 'submitted' atau 'approved'.",
    );
  }

  if (input.newScore < 0 || input.newScore > maxScore) {
    throw new Error(`Markah mesti di antara 0 dan ${maxScore}.`);
  }

  const previousScoreRows = await query<{ raw_score: string }>(
    `select raw_score from scores where cycle_id = $1 and criterion_id = $2 and ptj_id = $3`,
    [input.cycleId, input.criterionId, input.ptjId],
  );
  const previousScore = previousScoreRows[0] ? Number(previousScoreRows[0].raw_score) : null;

  await query(
    `insert into scores (cycle_id, criterion_id, ptj_id, raw_score, updated_by)
     values ($1, $2, $3, $4, $5)
     on conflict (cycle_id, criterion_id, ptj_id)
     do update set raw_score = excluded.raw_score, updated_by = excluded.updated_by, updated_at = now()`,
    [input.cycleId, input.criterionId, input.ptjId, input.newScore, input.actorUserId],
  );

  await recordAuditEvent({
    cycleId: input.cycleId,
    criterionId: input.criterionId,
    actorUserId: input.actorUserId,
    action: "admin_score_edited",
    reason: input.reason,
    beforeValue: { ptjId: input.ptjId, rawScore: previousScore },
    afterValue: { ptjId: input.ptjId, rawScore: input.newScore },
  });
}

// Internal helper: moves one criterion from 'approved' to 'locked'
// within a caller-supplied transaction. Idempotent -- a criterion
// already 'locked' is left as-is (the where clause only matches
// 'approved' rows). Not exported for UI use; only publishCycle calls
// this as its Kunci ("lock") step (PRD 7: Lulus -> Kunci -> Terbit).
async function lockCriterion(
  tx: Tx,
  cycleId: string,
  criterionId: string,
  actorUserId: string,
): Promise<void> {
  await tx.query(
    `update criterion_submissions set status = 'locked', locked_by = $1, locked_at = now()
     where cycle_id = $2 and criterion_id = $3 and status = 'approved'`,
    [actorUserId, cycleId, criterionId],
  );

  await recordAuditEvent(
    {
      cycleId,
      criterionId,
      actorUserId,
      action: "criterion_locked",
      afterValue: { status: "locked" },
    },
    tx,
  );
}

// Publishes a cycle: gates on canPublishCycle (Task 4's rule -- every
// criterion must be approved or locked, never re-derived here), locks
// every still-approved criterion (Kunci), computes the immutable
// per-PTJ/per-criterion snapshot (computeCycleSnapshot, pure), and
// writes publication_snapshots + published_ptj_results +
// published_criterion_results + the publish audit event. Everything
// (reads, gate check, and writes) runs inside one withTransaction so
// the snapshot is computed from a consistent view and a gate rejection
// rolls back with nothing written. published_files is intentionally
// NOT written here -- Task 8's file-generation step writes it against
// this same snapshotId once the Excel/PDF outputs exist.
export async function publishCycle(
  input: PublishCycleInput,
): Promise<{ snapshotId: string; snapshotNumber: number }> {
  return withTransaction(async (tx) => {
    // 1. Gate: build CyclePublicationState from EVERY criterion in the
    // cycle, left-joined against criterion_submissions and defaulting a
    // missing row to 'draft' (the schema's own column default). A fresh
    // cycle's criteria have no criterion_submissions row at all until a
    // Peneraju's first saveCriterionDraft call creates one -- selecting
    // only from criterion_submissions (as this query originally did)
    // silently sees zero criteria in that state and reports "this cycle
    // has no criteria to publish" instead of "these 14 criteria are
    // still draft", which is a materially different and misleading
    // rejection reason. Caught live: a freshly seeded cycle with 14
    // criteria and zero criterion_submissions rows produced exactly this
    // wrong message before this fix.
    // Only active, non-deleted criteria participate in publish (Phase C1
    // Draft->Activate gate): a still-drafting or soft-deleted criterion has
    // no Peneraju-visible submission workflow, so it must never block
    // publish or be scored into the snapshot.
    const subs = await tx.query<{ criterion_id: string; status: string | null }>(
      `select c.id as criterion_id, cs.status
       from criteria c
       left join criterion_submissions cs on cs.cycle_id = c.cycle_id and cs.criterion_id = c.id
       where c.cycle_id = $1 and c.is_active = true and c.deleted_at is null`,
      [input.cycleId],
    );
    const decision = canPublishCycle({
      cycleId: input.cycleId,
      criteria: subs.map((s) => ({
        criterionId: s.criterion_id,
        status: (s.status ?? "draft") as CriterionPublicationStatus,
      })),
    });
    if (!decision.canPublish) {
      throw new Error(decision.reason); // rolls back (nothing written yet)
    }

    // 2. Read the data the snapshot is computed from (consistent view).
    const ptjs = await tx.query<{ id: string; name: string }>(
      `select id, name from ptjs where is_active order by display_order, name`,
    );
    const criteria = await tx.query<{ id: string; component_code: string; max_score: string }>(
      `select id, component_code, max_score from criteria
       where cycle_id = $1 and is_active = true and deleted_at is null`,
      [input.cycleId],
    );
    const scores = await tx.query<{ ptj_id: string; criterion_id: string; raw_score: string }>(
      `select ptj_id, criterion_id, raw_score from scores where cycle_id = $1`,
      [input.cycleId],
    );

    // 3. Pure computation.
    const snapshot = computeCycleSnapshot({
      ptjs: ptjs.map((p) => ({ id: p.id, name: p.name })),
      criteria: criteria.map((c) => ({
        criterionId: c.id,
        componentCode: c.component_code as "A" | "B" | "C",
        maxScore: Number(c.max_score),
      })),
      scores: scores.map((s) => ({
        ptjId: s.ptj_id,
        criterionId: s.criterion_id,
        rawScore: Number(s.raw_score),
      })),
    });

    // 4. Next snapshot_number for this cycle (re-publish -> new snapshot).
    const numRows = await tx.query<{ next: string }>(
      `select coalesce(max(snapshot_number), 0) + 1 as next from publication_snapshots where cycle_id = $1`,
      [input.cycleId],
    );
    const snapshotNumber = Number(numRows[0]!.next);

    const snapRows = await tx.query<{ id: string }>(
      `insert into publication_snapshots (cycle_id, snapshot_number, published_by)
       values ($1, $2, $3) returning id`,
      [input.cycleId, snapshotNumber, input.actorUserId],
    );
    const snapshotId = snapRows[0]!.id;

    // 5. Lock every still-approved criterion (Kunci step). Only
    // criteria currently 'approved' are locked here -- one already
    // 'locked' from an earlier publish is left untouched by
    // lockCriterion's own guard, but skipping it here as well avoids
    // writing a spurious extra "criterion_locked" audit event for a
    // criterion that was locked in a previous snapshot's publish.
    for (const s of subs) {
      if (s.status === "approved") {
        await lockCriterion(tx, input.cycleId, s.criterion_id, input.actorUserId);
      }
    }

    // 6. Immutable per-PTJ + per-criterion results.
    for (const r of snapshot.results) {
      await tx.query(
        `insert into published_ptj_results
           (snapshot_id, ptj_id, component_a_score, component_b_score, component_c_score, total_score, star_rating, rank)
         values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [snapshotId, r.ptjId, r.componentA, r.componentB, r.componentC, r.total, r.star, r.rank],
      );
      for (const c of r.criteria) {
        await tx.query(
          `insert into published_criterion_results
             (snapshot_id, ptj_id, criterion_id, raw_score, max_score, counted_in_total)
           values ($1,$2,$3,$4,$5,$6)`,
          [snapshotId, r.ptjId, c.criterionId, c.rawScore, c.maxScore, c.countedInTotal],
        );
      }
    }

    // 7. Audit on the same transaction.
    await recordAuditEvent(
      {
        cycleId: input.cycleId,
        actorUserId: input.actorUserId,
        action: "cycle_published",
        afterValue: { snapshotId, snapshotNumber, ptjCount: snapshot.results.length },
      },
      tx,
    );

    return { snapshotId, snapshotNumber };
  });
}

// --------------------------------------------------------------------
// Task 8: turns an immutable publication snapshot (publishCycle, above)
// into the official Excel + per-PTJ PDF files and records them in
// published_files.
// --------------------------------------------------------------------

export type GenerateCycleOutputsInput = { snapshotId: string; actorUserId: string };

// Idempotency semantics (fix round 1): the guard is on the COMPLETE
// expected set, not "any row exists". The expected output set for a
// snapshot is exactly 1 Excel + one PDF slip per PTJ
// (= 1 + view.ptjRows.length). A plain "count > 0 -> return" guard was
// wrong: because the 71 PDFs are generated/uploaded/inserted
// sequentially with no transaction, a failure partway (e.g. storage
// upload #37 throws) leaves a PARTIAL set written, after which every
// future call would see count > 0 and early-return forever, stranding
// the remaining slips permanently (recoverable only by republishing,
// which mints a whole new immutable snapshot just to route around a
// file-generation blip). Instead: return early only when the full set
// already exists; otherwise proceed, but skip each individual file
// whose published_files row already exists (by snapshot_id + file_type
// + ptj_id). Combined with putPublishedFile's upsert: true (which makes
// re-uploading a given file harmless), a retry after a partial failure
// finishes exactly the missing files and ends with the full set, and a
// retry after a complete run does nothing. No transaction is needed:
// the per-file skip check keeps the operation safely re-runnable.
export async function generateCycleOutputs(input: GenerateCycleOutputsInput): Promise<void> {
  const view = await getPublishedSnapshotView(input.snapshotId);
  if (!view) {
    throw new Error("Snapshot penerbitan tidak wujud.");
  }

  const expectedCount = 1 + view.ptjRows.length; // 1 Excel + one PDF per PTJ.

  const existingRows = await query<{ count: number }>(
    `select count(*)::int as count from published_files where snapshot_id = $1`,
    [input.snapshotId],
  );
  if ((existingRows[0]?.count ?? 0) >= expectedCount) {
    return; // Full output set already generated for this snapshot -- no-op.
  }

  // Which files are already recorded (so a partial retry writes only the
  // gaps rather than duplicating rows -- published_files has no unique
  // constraint on (snapshot_id, file_type, ptj_id)).
  const doneRows = await query<{ file_type: string; ptj_id: string | null }>(
    `select file_type, ptj_id from published_files where snapshot_id = $1`,
    [input.snapshotId],
  );
  const excelDone = doneRows.some((row) => row.file_type === "excel_official");
  const donePdfPtjIds = new Set(
    doneRows.filter((row) => row.file_type === "pdf_slip" && row.ptj_id).map((row) => row.ptj_id),
  );

  const cycleRows = await query<{ cycle_id: string }>(
    `select cycle_id from publication_snapshots where id = $1`,
    [input.snapshotId],
  );
  const cycleId = cycleRows[0]?.cycle_id ?? null;

  const storage = createSupabasePublishedFileStorage();
  let filesWritten = 0;

  // 1. Cycle-wide official Excel (ptj_id = null). Skip if already done.
  if (!excelDone) {
    const excelBytes = await generateExcel(view);
    const excelFilename = `keputusan-snapshot-${view.snapshotNumber}.xlsx`;
    const storedExcel = await storage.putPublishedFile({
      snapshotId: input.snapshotId,
      fileType: "excel_official",
      originalName: excelFilename,
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      bytes: excelBytes,
    });

    await query(
      `insert into published_files (snapshot_id, ptj_id, file_type, original_filename, storage_provider, storage_path, checksum, size_bytes)
       values ($1, null, 'excel_official', $2, $3, $4, $5, $6)`,
      [
        input.snapshotId,
        storedExcel.originalName,
        storedExcel.storageProvider,
        storedExcel.storageKey,
        storedExcel.sha256,
        storedExcel.sizeBytes,
      ],
    );
    filesWritten += 1;
  }

  // 2. One PDF slip per PTJ (SAME snapshotId as the Excel above --
  // acceptance criterion 8: one snapshot ID drives Excel/PDF/dashboard).
  // Skip any PTJ whose slip is already recorded.
  for (const ptj of view.ptjRows) {
    if (donePdfPtjIds.has(ptj.ptjId)) {
      continue;
    }

    const pdfBytes = await generatePtjPdf(view, ptj.ptjId);
    const pdfFilename = `slip-${ptj.ptjName}-snapshot-${view.snapshotNumber}.pdf`;
    const storedPdf = await storage.putPublishedFile({
      snapshotId: input.snapshotId,
      fileType: "pdf_slip",
      ptjId: ptj.ptjId,
      originalName: pdfFilename,
      contentType: "application/pdf",
      bytes: pdfBytes,
    });

    await query(
      `insert into published_files (snapshot_id, ptj_id, file_type, original_filename, storage_provider, storage_path, checksum, size_bytes)
       values ($1, $2, 'pdf_slip', $3, $4, $5, $6, $7)`,
      [
        input.snapshotId,
        ptj.ptjId,
        storedPdf.originalName,
        storedPdf.storageProvider,
        storedPdf.storageKey,
        storedPdf.sha256,
        storedPdf.sizeBytes,
      ],
    );
    filesWritten += 1;
  }

  await recordAuditEvent({
    cycleId,
    actorUserId: input.actorUserId,
    action: "cycle_outputs_generated",
    afterValue: { snapshotId: input.snapshotId, filesWritten, expectedCount },
  });
}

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
  penerajuCode: string | null;
  actorUserId: string;
};

export type UpdateCriterionInput = {
  criterionId: string;
  name: string;
  description: string | null;
  componentCode: "A" | "B" | "C";
  maxScore: number;
  sortOrder: number;
  penerajuCode: string | null;
  reason: string;
  actorUserId: string;
};

export type DeleteCriterionInput = { criterionId: string; actorUserId: string };

export type SetCriterionActiveInput = {
  criterionId: string;
  active: boolean;
  actorUserId: string;
};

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

  // New criteria start inactive (draft): they must be explicitly activated
  // before they propagate to the Peneraju/scoring/publish reads (is_active
  // Draft->Activate gate, Phase C1). The is_active column defaults to true
  // for the pre-existing seeded rows, so it is set explicitly to false here.
  const rows = await query<{ id: string }>(
    `insert into criteria (cycle_id, component_code, code, name, description, max_score, sort_order, peneraju_code, is_active)
     values ($1, $2, $3, $4, $5, $6, $7, $8, false)
     returning id`,
    [
      input.cycleId,
      input.componentCode,
      input.code,
      input.name,
      input.description,
      input.maxScore,
      input.sortOrder,
      input.penerajuCode,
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
      penerajuCode: input.penerajuCode,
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
    peneraju_code: string | null;
  }>(
    `select component_code, code, name, description, max_score, sort_order, peneraju_code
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
       set component_code = $2, name = $3, description = $4, max_score = $5, sort_order = $6,
           peneraju_code = $7, updated_at = now()
     where id = $1`,
    [
      input.criterionId,
      input.componentCode,
      input.name,
      input.description,
      input.maxScore,
      input.sortOrder,
      input.penerajuCode,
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
      penerajuCode: before.peneraju_code,
    },
    afterValue: {
      componentCode: input.componentCode,
      name: input.name,
      description: input.description,
      maxScore: input.maxScore,
      sortOrder: input.sortOrder,
      penerajuCode: input.penerajuCode,
    },
    reason: input.reason,
  });
}

// deleteCriterion: SOFT delete (Phase C1). A hard `delete from criteria`
// is impossible under the append-only audit trail: audit_events.criterion_id
// is a NO-ACTION FK with a BEFORE UPDATE OR DELETE trigger
// (audit_events_no_update_delete, migration 202607110005), and every
// criterion created here already has a 'criterion_created' audit_events row,
// so the hard DELETE violates the FK -- and even a criterion with zero prior
// audit rows fails on this function's own trailing audit insert against the
// just-deleted parent (verified live, Task 5). Nulling the audit row (ON
// DELETE SET NULL) is likewise blocked by the append-only trigger.
//
// Resolution: set deleted_at (and clear is_active). The row + its immutable
// audit history survive; every read excludes deleted_at is not null, so the
// criterion disappears from the Pentadbir list, the Peneraju pages, scoring
// and publish. Blocked once any submission or score exists for the criterion
// (deleting mid-evaluation would silently hide entered marks -- surface a
// clear error instead) and once the cycle structure is frozen.
export async function deleteCriterion(input: DeleteCriterionInput): Promise<void> {
  const cycleId = await getCriterionCycleId(input.criterionId);
  await assertCycleStructureEditable(cycleId);

  const scoreCountRows = await query<{ count: string }>(
    `select count(*) as count from scores where criterion_id = $1`,
    [input.criterionId],
  );
  const submissionCountRows = await query<{ count: string }>(
    `select count(*) as count from criterion_submissions
     where criterion_id = $1 and cycle_id = $2`,
    [input.criterionId, cycleId],
  );
  const affectedScores = Number(scoreCountRows[0]!.count);
  const submissions = Number(submissionCountRows[0]!.count);
  if (affectedScores > 0 || submissions > 0) {
    throw new Error(
      "Kriteria ini sudah mempunyai markah atau penghantaran. Nyahaktifkan sahaja; ia tidak boleh dipadam.",
    );
  }

  const rows = await query<{ deleted_at: string | null }>(
    `update criteria set deleted_at = now(), is_active = false, updated_at = now()
     where id = $1 and deleted_at is null
     returning deleted_at`,
    [input.criterionId],
  );
  if (rows.length === 0) {
    // Already deleted (or nonexistent) -- idempotent no-op, no audit noise.
    return;
  }

  await recordAuditEvent({
    cycleId,
    criterionId: input.criterionId,
    actorUserId: input.actorUserId,
    action: "criterion_deleted",
    beforeValue: { criterionId: input.criterionId, affectedScores },
  });
}

// setCriterionActive: the Draft->Activate gate. Activation is refused unless
// the criterion's component still sums to its required max (A=60/B=30/C=10)
// over the active, non-deleted criteria *including* this candidate -- so a
// half-drafted structure can never propagate to the Peneraju/scoring/publish
// reads in an invalid state. Deactivation just flips the flag.
export async function setCriterionActive(input: SetCriterionActiveInput): Promise<void> {
  const cycleId = await getCriterionCycleId(input.criterionId);
  await assertCycleStructureEditable(cycleId);

  const critRows = await query<{ component_code: string; deleted_at: string | null }>(
    `select component_code, deleted_at from criteria where id = $1`,
    [input.criterionId],
  );
  const crit = critRows[0];
  if (!crit) {
    throw new Error("Kriteria tidak wujud.");
  }
  if (crit.deleted_at) {
    throw new Error("Kriteria telah dipadam.");
  }

  if (input.active) {
    const compRows = await query<{ max_score: string; counts_top_n: number | null }>(
      `select max_score, counts_top_n from components where cycle_id = $1 and code = $2`,
      [cycleId, crit.component_code],
    );
    const comp = compRows[0];
    if (!comp) {
      throw new Error("Komponen tidak wujud.");
    }

    // Active + not-deleted criteria for this component, plus this candidate.
    const activeRows = await query<{ max_score: string }>(
      `select max_score from criteria
       where cycle_id = $1 and component_code = $2 and deleted_at is null
         and (is_active = true or id = $3)`,
      [cycleId, crit.component_code, input.criterionId],
    );
    const validity = validateComponentTotals(
      {
        componentCode: crit.component_code as "A" | "B" | "C",
        maxScore: Number(comp.max_score),
        countsTopN: comp.counts_top_n,
      },
      activeRows.map((row) => ({ maxScore: Number(row.max_score) })),
    );
    if (!validity.valid) {
      throw new Error(
        `Tidak boleh diaktifkan: jumlah markah penuh komponen ${crit.component_code} (${validity.configuredMax}) tidak sepadan dengan wajaran diperlukan (${validity.requiredMax}).`,
      );
    }
  }

  await query(`update criteria set is_active = $2, updated_at = now() where id = $1`, [
    input.criterionId,
    input.active,
  ]);

  await recordAuditEvent({
    cycleId,
    criterionId: input.criterionId,
    actorUserId: input.actorUserId,
    action: input.active ? "criterion_activated" : "criterion_deactivated",
  });
}
