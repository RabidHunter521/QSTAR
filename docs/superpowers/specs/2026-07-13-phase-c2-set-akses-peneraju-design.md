# Phase C2 — Set Akses Pengguna Peneraju

**Date:** 2026-07-13
**Branch:** `pentadbir-structure-charts`
**Status:** Approved design (item 7b, second of four Phase C sub-features)

## Context

C2 owns Peneraju **account** management: name, home PTJ, email, and which
criteria each Peneraju may access. The existing `/pentadbir/peneraju` page
already does Peneraju creation + a per-Peneraju criteria-access checklist
(`createPenerajuAction`, `saveAccessAction`); C2 extends it per item 7b:
add a home PTJ (dropdown of all 71), and allow editing and removing Peneraju
accounts.

Decisions:
- Home PTJ is one of the 71, informational only (does not scope scoring) —
  from the C-phase brainstorming.
- Email is **read-only** on edit: it is tied to the Supabase auth-provider
  login, so changing it means re-provisioning the auth account (out of scope
  for this page). Name + home PTJ are editable; changing an email means
  deactivate + re-create.
- "Remove" = deactivate (reuses `deactivateQstarUser`); no hard delete
  (consistent with the append-only-audit / soft-delete stance in C1).

## Data model

Migration `202607130001_qstar_peneraju_home_ptj.sql` (idempotent, applied as
a one-off like C1's):

```sql
alter table qstar_users add column if not exists home_ptj_id uuid references ptjs(id);
```

Nullable; set only for Peneraju. No effect on scoring or access — purely
identification, shown on this page and available to C4's FORMAT display if
useful.

## Commands (src/lib/db/commands.ts)

- `createQstarUser` — extend `CreateQstarUserInput` with optional
  `homePtjId: string | null`; include it in the `qstar_users` insert.
  Generic callers (the plain user-create form) pass nothing (null).
- `updatePenerajuInfo({ userId, fullName, homePtjId, actorUserId })` — NEW.
  Re-checks nothing DB-side beyond existence; updates `full_name` +
  `home_ptj_id`, writes an audit event. Does not touch email or roles.
- `deactivateQstarUser` — reused for "remove" (already exists).

## Queries (src/lib/db/queries.ts)

- Extend `QstarUserWithRoles` (used by `listQstarUsersWithRoles`) with
  `homePtjId: string | null` and `homePtjName: string | null` (left join
  `ptjs`). Additive — existing consumers (the old criteria page) ignore the
  new fields.

## Server Actions (src/app/(app)/pentadbir/peneraju/actions.ts)

- `createPenerajuAction` — read a `homePtjId` form field (optional), pass to
  `createQstarUser`.
- `updatePenerajuAction(penerajuId, prev, formData)` — NEW; reads fullName +
  homePtjId, calls `updatePenerajuInfo`.
- `removePenerajuAction(penerajuId, prev, formData)` — NEW; calls
  `deactivateQstarUser`.
- `saveAccessAction` — unchanged (criteria-access checklist).

## UI (src/app/(app)/pentadbir/peneraju/page.tsx)

Keep the page title "Set Akses Pengguna Peneraju" (rename from "Akses
kriteria Peneraju"). Sections:

1. **Tambah Peneraju baharu** — existing create form + a new PTJ `<select>`
   (all 71 active PTJs, optional).
2. **Senarai Peneraju** (new table) — one row per active Peneraju: Nama,
   Emel (read-only), PTJ, with an inline **edit** form (name + PTJ dropdown)
   and a **Buang** (deactivate) button.
3. **Pilih Peneraju** + **criteria-access checklist** — unchanged; the
   checklist still edits `criterion_assignments` for the selected Peneraju,
   scoped to non-deleted criteria (already gated in C1).

## Testing / Verification

- Build clean; full suite green (modulo the pre-existing `access.test.ts`).
- Rolled-back live-DB smoke test of the `home_ptj_id` insert/update.
- Live browser (pentadbir): create a Peneraju with a PTJ, edit its name/PTJ,
  confirm the row updates; verify the access checklist still saves.

## Out of scope

- C3 (Semakan), C4 (Kelulusan + FORMAT Excel).
- In-place email change (auth-provider re-provisioning).
