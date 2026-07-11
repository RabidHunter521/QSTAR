// Supabase-backed implementation of the EvidenceStorage boundary
// (src/lib/storage/evidence-storage.ts). Mirrors the pattern
// established by src/lib/auth/supabase-auth-provider.ts: a class
// implementing the interface plus a factory function, reading
// configuration from env. Unlike the auth provider, this client is
// created with the service-role key (never the anon/publishable key)
// because the "evidence" bucket (supabase/migrations/202607110003_evidence_storage_bucket.sql)
// is private -- application code is the only reader/writer, matching
// 202607110002_rls_and_storage.sql's "no anon/browser access" pattern.

import { createClient } from "@supabase/supabase-js";
import { createHash } from "crypto";
import type { EvidenceStorage, PutEvidenceInput, StoredEvidence } from "./evidence-storage";

const EVIDENCE_BUCKET = "evidence";

function getSupabaseEnv(): { url: string; serviceRoleKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set to use the Supabase evidence storage adapter."
    );
  }

  return { url, serviceRoleKey };
}

export class SupabaseEvidenceStorage implements EvidenceStorage {
  async putEvidence(input: PutEvidenceInput): Promise<StoredEvidence> {
    const { url, serviceRoleKey } = getSupabaseEnv();
    const supabase = createClient(url, serviceRoleKey);

    const storageKey = `${input.cycleId}/${input.criterionId}/${input.originalName}`;
    const sha256 = createHash("sha256").update(Buffer.from(input.bytes)).digest("hex");

    const { error } = await supabase.storage.from(EVIDENCE_BUCKET).upload(storageKey, input.bytes, {
      contentType: input.contentType,
      upsert: true, // PRD 8.3: evidence may be replaced before the criterion is locked.
    });

    if (error) {
      throw new Error(`Gagal memuat naik fail bukti: ${error.message}`);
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
      .from(EVIDENCE_BUCKET)
      .createSignedUrl(storageKey, 60 * 10); // 10-minute expiry.

    if (error || !data) {
      throw new Error(`Gagal menjana pautan bukti: ${error?.message ?? "ralat tidak diketahui"}`);
    }

    return data.signedUrl;
  }
}

export function createSupabaseEvidenceStorage(): EvidenceStorage {
  return new SupabaseEvidenceStorage();
}
