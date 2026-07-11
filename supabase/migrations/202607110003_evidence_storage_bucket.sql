-- Sistem Q-STAR UPM: evidence storage bucket.
--
-- Task 2's RLS migration enabled RLS on every Q-STAR table but never
-- created a Supabase Storage bucket for evidence files (the plan never
-- specified storage bucket content for that migration). This bucket is
-- private (public = false); the only access path is the server's
-- service-role Supabase client (src/lib/storage/supabase-evidence-storage.ts),
-- consistent with 202607110002_rls_and_storage.sql's existing pattern of
-- "no anon/browser access, only server-side service credentials, access
-- rules enforced in application code" (see PRD section 11 / that
-- migration's own comment). No storage.objects RLS policies are added
-- for anon/authenticated roles: the service role bypasses RLS by
-- default, and a private bucket with zero grants is the safest default
-- until/unless a later task needs direct browser upload.
insert into storage.buckets (id, name, public)
values ('evidence', 'evidence', false)
on conflict (id) do nothing;
