-- Sistem Q-STAR UPM: enable Row Level Security on all Q-STAR tables.
--
-- No policies are defined here. Application server routes (Next.js
-- route handlers / server actions) connect using the Supabase service
-- role / a service-level Postgres credential and are the only path
-- that reads or writes these tables. Per-role, per-cycle, per-criterion
-- and per-PTJ access rules are enforced in application code at
-- src/lib/domain/access.ts (not yet implemented -- added by a later
-- task), not via browser-facing RLS policies, because the PRD requires
-- role/assignment logic to live in the application/domain layer so it
-- is portable away from Supabase-specific features (see PRD section 11).
-- Enabling RLS with no policies still ensures that if a browser client
-- were ever handed a non-service key, it would see zero rows by
-- default. Browser clients must never receive the service role key.

alter table qstar_users enable row level security;
alter table qstar_user_roles enable row level security;
alter table cycles enable row level security;
alter table ptjs enable row level security;
alter table components enable row level security;
alter table criteria enable row level security;
alter table criterion_assignments enable row level security;
alter table ptj_assignments enable row level security;
alter table criterion_submissions enable row level security;
alter table scores enable row level security;
alter table evidence_files enable row level security;
alter table audit_events enable row level security;
alter table publication_snapshots enable row level security;
alter table published_ptj_results enable row level security;
alter table published_criterion_results enable row level security;
alter table published_files enable row level security;
