-- supabase/migrations/202607120001_qstar_structure_and_ptj_category.sql
-- Pentadbir criteria-authoring feature (2026-07-12).
--
-- sub_criteria: a DESCRIPTIVE breakdown layer under a criterion. It has
-- NO marks column -- marks stay at criterion level, so the Peneraju
-- scoring table, scoring engine, snapshot, Excel and PDF are unchanged.
-- ptjs.category: an optional administrative grouping (Fakulti / Pusat /
-- Bahagian / Kolej) used only by the Dashboard Keseluruhan group charts.

create table sub_criteria (
  id uuid primary key default gen_random_uuid(),
  criterion_id uuid not null references criteria(id) on delete cascade,
  name text not null,
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index sub_criteria_criterion_id_idx on sub_criteria(criterion_id);

alter table ptjs add column category text;
