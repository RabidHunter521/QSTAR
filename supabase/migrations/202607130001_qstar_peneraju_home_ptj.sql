-- supabase/migrations/202607130001_qstar_peneraju_home_ptj.sql
-- Phase C2 (Set Akses Pengguna Peneraju), 2026-07-13.
--
-- home_ptj_id: the Peneraju's home PTJ (one of the 71), set on the "Set
-- Akses Pengguna Peneraju" page. Informational/identification only -- it
-- does NOT scope which criteria a Peneraju scores or which PTJs' marks they
-- enter (Peneraju still score all 71 PTJs on their assigned criteria).
-- Nullable; only Peneraju accounts set it.
--
-- Idempotent (ADD COLUMN IF NOT EXISTS) so it can be applied as a one-off
-- against the live database.

alter table qstar_users add column if not exists home_ptj_id uuid references ptjs(id);
