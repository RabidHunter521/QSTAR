-- Sistem Q-STAR UPM: published-output storage bucket.
--
-- Holds the generated official outputs (Excel, per-PTJ PDF slips) for each
-- publication snapshot. Private (public = false); the only access path is the
-- server's service-role Supabase client (src/lib/storage/supabase-published-file-storage.ts),
-- same pattern as the "evidence" bucket (202607110003). Downloads are served via
-- short-lived signed URLs generated server-side after an access check; browser
-- clients never receive the service role key.
insert into storage.buckets (id, name, public)
values ('published', 'published', false)
on conflict (id) do nothing;
