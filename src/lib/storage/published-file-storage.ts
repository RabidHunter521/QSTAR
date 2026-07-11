// Published-file storage boundary (PRD section 11: the storage provider
// must be swappable, just like the auth provider -- Supabase Storage is
// the first implementation, but application code only ever depends on
// this interface, never on @supabase/supabase-js directly). Mirrors
// src/lib/storage/evidence-storage.ts's shape exactly; see
// src/lib/storage/supabase-published-file-storage.ts for the
// Supabase-backed implementation.

export type PublishedFileType = "excel_official" | "ranking_report" | "pdf_slip";

export type PutPublishedFileInput = {
  snapshotId: string;
  fileType: PublishedFileType;
  ptjId?: string; // set for per-PTJ pdf_slip; omitted for cycle-wide excel_official
  originalName: string;
  contentType: string;
  bytes: Uint8Array;
};

export type StoredPublishedFile = {
  storageProvider: "supabase";
  storageKey: string;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
};

export interface PublishedFileStorage {
  putPublishedFile(input: PutPublishedFileInput): Promise<StoredPublishedFile>;
  getSignedReadUrl(storageKey: string): Promise<string>;
}
