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
import { recordAuditEvent } from "../domain/audit";
import { ALLOWED_EVIDENCE_EXTENSIONS, canSubmitCriterion } from "../storage/evidence-storage";
import { createSupabaseEvidenceStorage } from "../storage/supabase-evidence-storage";
import type { StoredEvidence } from "../storage/evidence-storage";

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
