// Supabase-backed implementation of the PublishedFileStorage boundary
// (src/lib/storage/published-file-storage.ts). Mirrors
// src/lib/storage/supabase-evidence-storage.ts's structure exactly: a
// class implementing the interface plus a factory function, reading
// configuration from env, and a service-role (never anon/publishable)
// key client, because the "published" bucket
// (supabase/migrations/202607110004_published_files_bucket.sql) is
// private -- application code is the only reader/writer, matching
// 202607110002_rls_and_storage.sql's "no anon/browser access" pattern.

import { createClient } from "@supabase/supabase-js";
import { createHash } from "crypto";
import type {
  PublishedFileStorage,
  PutPublishedFileInput,
  StoredPublishedFile,
} from "./published-file-storage";

const PUBLISHED_BUCKET = "published";

function getSupabaseEnv(): { url: string; serviceRoleKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set to use the Supabase published-file storage adapter."
    );
  }

  return { url, serviceRoleKey };
}

// Builds the storage key for a published file. pdf_slip includes ptjId
// so 71 per-PTJ PDFs for the same snapshot don't collide with each
// other; excel_official/ranking_report are cycle-wide (one per
// snapshot) and keyed by original filename instead.
function buildStorageKey(input: PutPublishedFileInput): string {
  if (input.fileType === "pdf_slip") {
    if (!input.ptjId) {
      throw new Error("ptjId is required when fileType is 'pdf_slip'.");
    }
    return `${input.snapshotId}/pdf_slip/${input.ptjId}.pdf`;
  }

  return `${input.snapshotId}/${input.fileType}/${input.originalName}`;
}

export class SupabasePublishedFileStorage implements PublishedFileStorage {
  async putPublishedFile(input: PutPublishedFileInput): Promise<StoredPublishedFile> {
    const { url, serviceRoleKey } = getSupabaseEnv();
    const supabase = createClient(url, serviceRoleKey);

    const storageKey = buildStorageKey(input);
    const sha256 = createHash("sha256").update(Buffer.from(input.bytes)).digest("hex");

    const { error } = await supabase.storage.from(PUBLISHED_BUCKET).upload(storageKey, input.bytes, {
      contentType: input.contentType,
      upsert: true, // generateCycleOutputs is idempotent -- re-running for the same snapshot replaces the same files.
    });

    if (error) {
      throw new Error(`Gagal memuat naik fail terbitan: ${error.message}`);
    }

    return {
      storageProvider: "supabase",
      storageKey,
      originalName: input.originalName,
      contentType: input.contentType,
      sizeBytes: input.bytes.byteLength,
      sha256,
    };
  }

  async getSignedReadUrl(storageKey: string): Promise<string> {
    const { url, serviceRoleKey } = getSupabaseEnv();
    const supabase = createClient(url, serviceRoleKey);

    const { data, error } = await supabase.storage
      .from(PUBLISHED_BUCKET)
      .createSignedUrl(storageKey, 60 * 10); // 10-minute expiry.

    if (error || !data) {
      throw new Error(`Gagal menjana pautan muat turun: ${error?.message ?? "ralat tidak diketahui"}`);
    }

    return data.signedUrl;
  }
}

export function createSupabasePublishedFileStorage(): PublishedFileStorage {
  return new SupabasePublishedFileStorage();
}
