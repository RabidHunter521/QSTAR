# Sistem Q-STAR UPM Migration and Handover

## Scope
This guide moves Sistem Q-STAR UPM from the initial Next.js + Supabase environment to a UPM-managed stack while preserving users, role assignments, PTJ assignments, cycles, criteria, scores, evidence metadata, evidence files, audit events, publication snapshots, Excel files, and PDFs.

This system stores auth and storage behind provider interfaces (PRD section 11): `AuthProvider` (`src/lib/auth/auth-provider.ts`), `EvidenceStorage` (`src/lib/storage/evidence-storage.ts`), and `PublishedFileStorage` (`src/lib/storage/published-file-storage.ts`). Moving off Supabase means implementing UPM-backed versions of these three interfaces (e.g. UPM SSO for `AuthProvider`, a UPM object store for `EvidenceStorage` / `PublishedFileStorage`) and wiring the new implementations in at the factory functions (`createSupabaseAuthProvider`, `createSupabaseEvidenceStorage`, `createSupabasePublishedFileStorage`). None of this requires touching workflow, scoring, or audit logic — those layers only depend on the interfaces, never on Supabase directly.

There are TWO Supabase Storage buckets to migrate, not one:
- `evidence` (private) — Peneraju-uploaded evidence files, one per criterion per cycle. See `supabase/migrations/202607110003_evidence_storage_bucket.sql`.
- `published` (private) — generated official outputs (Excel workbook, per-PTJ PDF slips) for each publication snapshot. See `supabase/migrations/202607110004_published_files_bucket.sql`.

## Export From Supabase
1. Freeze Pentadbir writes during the export window.
2. Export PostgreSQL roles, schema, and data using Supabase CLI database dump commands.
3. Export objects from BOTH storage buckets — `evidence` (Peneraju evidence files) and `published` (generated official Excel and per-PTJ PDF outputs).
4. Export environment configuration without exposing production secrets in shared documents.

## Restore To UPM Staging
1. Restore schema migrations.
2. Restore data.
3. Copy files from BOTH buckets (`evidence` and `published`) to the UPM storage provider.
4. Configure the auth provider adapter for UPM SSO or UPM-approved email/password login.
5. Configure the storage provider adapter(s) for the UPM evidence store and the UPM published-output store.

## Integrity Checks
Run `npm run verify:handover` and compare counts for users, roles, cycles, PTJ, criteria, scores, evidence metadata, storage objects, audit events, publication snapshots, published PTJ results, Excel files, and PDFs.

Specifically:
- The `evidence_files` table count must match the object count in the `evidence` bucket.
- The `published_files` table count must match the object count in the `published` bucket. Note that `published_files` includes one `excel_official` row per snapshot plus one `pdf_slip` row per PTJ (so for a snapshot covering all 71 PTJ, expect 1 + 71 = 72 `published_files` rows for that snapshot, assuming a `ranking_report` file type is not also generated).

## Cutover
1. Put the old system in read-only mode.
2. Run a final export and restore delta.
3. Run integrity checks.
4. Switch DNS or deployment routing to the UPM environment.
5. Keep the old system available read-only until UPM signs off.

## Rollback
If integrity checks fail, keep users on the old system, preserve the failed staging logs, and repeat restore after fixing the cause.
