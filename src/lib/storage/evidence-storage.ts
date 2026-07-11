// Evidence storage boundary (PRD section 11: the storage provider must
// be swappable, just like the auth provider -- Supabase Storage is the
// first implementation, but application code only ever depends on this
// interface, never on @supabase/supabase-js directly). See
// src/lib/storage/supabase-evidence-storage.ts for the Supabase-backed
// implementation.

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

// Lowercase, no leading dot -- matches evidence_files_file_extension's
// check constraint values exactly (supabase/migrations/202607110001_initial_qstar_schema.sql).
export const ALLOWED_EVIDENCE_EXTENSIONS = ["doc", "docx", "pdf", "xls", "xlsx", "png"] as const;

// PRD 8.3: a criterion can only be submitted once all 71 PTJ scores are
// entered and its one evidence file has been uploaded.
export function canSubmitCriterion(scoreCount: number, hasEvidence: boolean): boolean {
  return scoreCount === 71 && hasEvidence;
}
