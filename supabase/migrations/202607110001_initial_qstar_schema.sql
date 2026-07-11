-- Sistem Q-STAR UPM: initial portable PostgreSQL schema
--
-- Design notes (see .superpowers/sdd/task-2-report.md for full rationale):
-- * uuid primary keys via gen_random_uuid(); pgcrypto is enabled defensively
--   below so this migration is portable to a plain PostgreSQL instance that
--   is not already Supabase-provisioned.
-- * numeric(6,2) is used for values that are shown/exported as official
--   output (max scores, published component/total scores). numeric(8,4) is
--   used for the internally stored, entered score that feeds the scoring
--   formulas (component B "top 3 of 5", A/B/C sums), per PRD section 6
--   ("Markah dalaman disimpan dengan ketepatan yang mencukupi; paparan dan
--   output rasmi menggunakan dua tempat perpuluhan").
-- * Q-STAR roles, users and audit trail are stored in application-owned
--   tables (not Supabase auth metadata) per PRD section 11, so the schema
--   can be rebuilt against a non-Supabase PostgreSQL instance without
--   losing role/audit data. qstar_users.auth_provider_id is a loosely
--   coupled identifier (no foreign key into any auth-provider-specific
--   schema) so the auth provider can be swapped later.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- qstar_users: application-owned identity record, one per UPM staff
-- member who can sign in. Decoupled from the auth provider's own user
-- table so the auth provider boundary (Supabase Auth today, UPM
-- SSO/LDAP/Azure AD later) can move without losing Q-STAR identity.
-- ---------------------------------------------------------------------
create table qstar_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text not null,
  auth_provider_id text unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- qstar_user_roles: which Q-STAR role(s) a user holds. Scoping to
-- specific criteria (Peneraju) or PTJs (PTJ role) is done by the
-- criterion_assignments / ptj_assignments tables below, so a user can
-- hold a role once and be assigned to many criteria/PTJs.
-- ---------------------------------------------------------------------
create table qstar_user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references qstar_users(id) on delete cascade,
  role text not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

-- ---------------------------------------------------------------------
-- cycles: one row per annual evaluation cycle (e.g. "2025/2026"). Each
-- cycle owns its own criteria, scores, evidence, assignments and
-- publication snapshots so historical cycles remain readable as-is.
-- ---------------------------------------------------------------------
create table cycles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  academic_year text not null,
  status text not null default 'draft'
    check (status in ('draft', 'active', 'locked', 'published', 'archived')),
  starts_on date,
  ends_on date,
  created_by uuid references qstar_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- ptjs: master list of UPM administrative units (PTJ). Kept global
-- (not cycle-scoped) so a PTJ's identity and history persist across
-- cycles even if which cycles it participated in varies; participation
-- for a given cycle is expressed via ptj_assignments/scores rows that
-- reference both cycle_id and ptj_id.
-- ---------------------------------------------------------------------
create table ptjs (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  name text not null unique,
  is_active boolean not null default true,
  display_order integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- components: per-cycle configuration of the A/B/C scoring components
-- (name, weight, max score, and how many of the criteria's scores count
-- toward the total -- used by Component B's "top 3 of 5" rule).
-- ---------------------------------------------------------------------
create table components (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references cycles(id) on delete cascade,
  code text not null,
  name text not null,
  weight_percent numeric(6,2) not null,
  max_score numeric(6,2) not null,
  counts_top_n integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cycle_id, code)
);

-- ---------------------------------------------------------------------
-- criteria: per-cycle criteria/sub-criteria definitions, owned by a
-- component. component_code is checked directly on this table (per the
-- plan's exact constraint) and also tied to components via a composite
-- foreign key so a criterion's component always resolves to a real,
-- same-cycle component row. unique (cycle_id, id) exists solely so
-- downstream tables (scores, criterion_submissions, evidence_files) can
-- reference (cycle_id, id) via a composite foreign key and thereby
-- enforce that a row's cycle_id and criterion_id always agree.
-- ---------------------------------------------------------------------
create table criteria (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references cycles(id) on delete cascade,
  component_code text not null,
  code text not null,
  name text not null,
  description text,
  max_score numeric(6,2) not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cycle_id, code),
  unique (cycle_id, id),
  foreign key (cycle_id, component_code) references components(cycle_id, code)
);

-- ---------------------------------------------------------------------
-- criterion_assignments: which Peneraju user(s) are responsible for a
-- given criterion. More than one Peneraju may be assigned per criterion.
-- ---------------------------------------------------------------------
create table criterion_assignments (
  id uuid primary key default gen_random_uuid(),
  criterion_id uuid not null references criteria(id) on delete cascade,
  user_id uuid not null references qstar_users(id) on delete cascade,
  assigned_by uuid references qstar_users(id),
  created_at timestamptz not null default now(),
  unique (criterion_id, user_id)
);

-- ---------------------------------------------------------------------
-- ptj_assignments: which PTJ user(s) may view a given PTJ's own
-- dashboard/slip within a cycle. Cycle-scoped because PTJ staff
-- assignments can change from one evaluation cycle to the next.
-- ---------------------------------------------------------------------
create table ptj_assignments (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references cycles(id) on delete cascade,
  ptj_id uuid not null references ptjs(id) on delete cascade,
  user_id uuid not null references qstar_users(id) on delete cascade,
  assigned_by uuid references qstar_users(id),
  created_at timestamptz not null default now(),
  unique (cycle_id, ptj_id, user_id)
);

-- ---------------------------------------------------------------------
-- criterion_submissions: the per-criterion, per-cycle workflow state
-- (draft/submitted/returned/approved/locked). One row per (cycle,
-- criterion); every transition is additionally written to audit_events
-- with before/after values and a reason. The composite foreign key
-- (cycle_id, criterion_id) -> criteria(cycle_id, id) both implies the
-- simple criterion_id -> criteria(id) relationship and additionally
-- guarantees the referenced criterion actually belongs to this row's
-- cycle_id, so a plain criterion_id-only FK is unnecessary here.
-- ---------------------------------------------------------------------
create table criterion_submissions (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references cycles(id) on delete cascade,
  criterion_id uuid not null,
  status text not null default 'draft',
  submitted_by uuid references qstar_users(id),
  submitted_at timestamptz,
  returned_by uuid references qstar_users(id),
  returned_at timestamptz,
  returned_reason text,
  approved_by uuid references qstar_users(id),
  approved_at timestamptz,
  locked_by uuid references qstar_users(id),
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cycle_id, criterion_id),
  foreign key (cycle_id, criterion_id) references criteria(cycle_id, id) on delete cascade
);

-- ---------------------------------------------------------------------
-- scores: the entered score for one PTJ, one criterion, one cycle.
-- raw_score uses numeric(8,4) because this is the internally stored
-- calculation input for the A/B/C formulas; official/displayable output
-- (published_* tables below) rounds to numeric(6,2). The composite
-- foreign key (cycle_id, criterion_id) -> criteria(cycle_id, id) both
-- implies the simple criterion_id -> criteria(id) relationship and
-- additionally guarantees the referenced criterion actually belongs to
-- this row's cycle_id, so a plain criterion_id-only FK is unnecessary
-- here.
-- ---------------------------------------------------------------------
create table scores (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references cycles(id) on delete cascade,
  criterion_id uuid not null,
  ptj_id uuid not null references ptjs(id) on delete cascade,
  raw_score numeric(8,4) not null,
  updated_by uuid references qstar_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (cycle_id, criterion_id) references criteria(cycle_id, id) on delete cascade
);

-- ---------------------------------------------------------------------
-- evidence_files: exactly one evidence file per criterion per cycle
-- (uploaded by the Peneraju). Metadata is storage-provider-neutral per
-- PRD section 11 so files can be copied to UPM's own storage later.
-- The composite foreign key (cycle_id, criterion_id) ->
-- criteria(cycle_id, id) both implies the simple criterion_id ->
-- criteria(id) relationship and additionally guarantees the referenced
-- criterion actually belongs to this row's cycle_id, so a plain
-- criterion_id-only FK is unnecessary here.
-- ---------------------------------------------------------------------
create table evidence_files (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references cycles(id) on delete cascade,
  criterion_id uuid not null,
  original_filename text not null,
  file_extension text not null
    check (file_extension in ('doc', 'docx', 'pdf', 'xls', 'xlsx', 'png')),
  content_type text not null,
  checksum text not null,
  size_bytes bigint not null,
  storage_provider text not null default 'supabase',
  storage_path text not null,
  uploaded_by uuid references qstar_users(id),
  uploaded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (cycle_id, criterion_id) references criteria(cycle_id, id) on delete cascade
);

-- ---------------------------------------------------------------------
-- publication_snapshots: one row per official publish/republish event
-- for a cycle. Republishing after a post-publication correction creates
-- a new snapshot; earlier snapshots remain as history (PRD section 7).
-- ---------------------------------------------------------------------
create table publication_snapshots (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references cycles(id) on delete cascade,
  snapshot_number integer not null,
  published_by uuid references qstar_users(id),
  published_at timestamptz not null default now(),
  notes text,
  created_at timestamptz not null default now(),
  unique (cycle_id, snapshot_number)
);

-- ---------------------------------------------------------------------
-- published_ptj_results: frozen per-PTJ totals/star/rank for a
-- publication snapshot, used by both the PTJ dashboard and the UPM-wide
-- dashboard so both read from the same immutable snapshot data.
-- ---------------------------------------------------------------------
create table published_ptj_results (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references publication_snapshots(id) on delete cascade,
  ptj_id uuid not null references ptjs(id),
  component_a_score numeric(6,2) not null,
  component_b_score numeric(6,2) not null,
  component_c_score numeric(6,2) not null,
  total_score numeric(6,2) not null,
  star_rating smallint not null check (star_rating between 1 and 5),
  rank integer not null,
  created_at timestamptz not null default now(),
  unique (snapshot_id, ptj_id)
);

-- ---------------------------------------------------------------------
-- published_criterion_results: frozen per-PTJ, per-criterion breakdown
-- for a snapshot (drives the PDF slip's component/criterion detail).
-- counted_in_total is false for Component B's two lowest-scoring
-- criteria, which must stay visible but excluded from the total per
-- PRD section 6.
-- ---------------------------------------------------------------------
create table published_criterion_results (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references publication_snapshots(id) on delete cascade,
  ptj_id uuid not null references ptjs(id),
  criterion_id uuid not null references criteria(id),
  raw_score numeric(6,2) not null,
  max_score numeric(6,2) not null,
  counted_in_total boolean not null default true,
  created_at timestamptz not null default now(),
  unique (snapshot_id, ptj_id, criterion_id)
);

-- ---------------------------------------------------------------------
-- published_files: generated official outputs (Excel, ranking report,
-- PDF slips) tied to a snapshot. ptj_id is null for cycle-wide outputs
-- (official Excel, ranking) and set for a PTJ's own PDF slip.
-- ---------------------------------------------------------------------
create table published_files (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references publication_snapshots(id) on delete cascade,
  ptj_id uuid references ptjs(id),
  file_type text not null
    check (file_type in ('excel_official', 'ranking_report', 'pdf_slip')),
  original_filename text not null,
  storage_provider text not null default 'supabase',
  storage_path text not null,
  checksum text,
  size_bytes bigint,
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- audit_events: append-only audit trail. Records who did what, when,
-- to which cycle/criterion/PTJ, the before/after values, the reason,
-- the resulting status, and the evidence file / publication snapshot
-- involved, per PRD section 9. Application code and RLS policies must
-- never allow update or delete on this table. cycle_id intentionally
-- uses "on delete restrict" (not cascade): a cycle row delete must
-- never silently wipe its audit trail, per PRD section 9 ("Rekod audit
-- adalah tambah-sahaja dan tidak boleh dipadam"). cycle_id is nullable
-- (Task 6 fix round 1) because some events are genuinely
-- cycle-independent -- e.g. qstar_user_created/role_assigned/
-- qstar_user_deactivated are identity/access events that outlive any
-- single evaluation cycle, the same way criterion_id/ptj_id/
-- evidence_file_id/publication_snapshot_id below are already nullable
-- for events that don't have that dimension. There is no live
-- Supabase/Postgres instance provisioned anywhere in this project yet
-- (confirmed by every task since Task 3), so loosening this
-- constraint here is safe.
-- ---------------------------------------------------------------------
create table audit_events (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid references cycles(id) on delete restrict,
  criterion_id uuid references criteria(id),
  ptj_id uuid references ptjs(id),
  actor_user_id uuid references qstar_users(id),
  action text not null,
  before_value jsonb,
  after_value jsonb,
  reason text,
  status text,
  evidence_file_id uuid references evidence_files(id),
  publication_snapshot_id uuid references publication_snapshots(id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Key constraints (verbatim per implementation plan)
-- ---------------------------------------------------------------------

alter table qstar_users
  add constraint qstar_users_upm_email check (email ~* '^[A-Z0-9._%+-]+@upm\.edu\.my$');

alter table qstar_user_roles
  add constraint qstar_user_roles_role check (role in ('pentadbir', 'peneraju', 'ptj'));

alter table criteria
  add constraint criteria_component_code check (component_code in ('A', 'B', 'C'));

alter table criterion_submissions
  add constraint criterion_submissions_status check (status in ('draft', 'submitted', 'returned', 'approved', 'locked'));

alter table scores
  add constraint scores_non_negative check (raw_score >= 0);

create unique index one_score_per_ptj_criterion
  on scores(cycle_id, criterion_id, ptj_id);

create unique index one_evidence_per_criterion_submission
  on evidence_files(cycle_id, criterion_id);

-- Mirrors criteria_component_code above for the components table's own
-- code column (not required verbatim by the plan, but keeps the two
-- tables consistent since criteria.component_code is tied to
-- components.code via a composite foreign key).
alter table components
  add constraint components_code check (code in ('A', 'B', 'C'));
