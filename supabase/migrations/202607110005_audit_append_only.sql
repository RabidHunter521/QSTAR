-- Sistem Q-STAR UPM: enforce the append-only audit trail at the database
-- level (PRD section 9: "Rekod audit adalah tambah-sahaja dan tidak boleh
-- dipadam" -- audit records are append-only and must never be deleted).
--
-- Until now this was upheld only by convention: application code never
-- issues UPDATE or DELETE against audit_events. But RLS on the table has
-- no policies and the application connects with the service-role
-- credential, which bypasses RLS entirely -- so nothing at the database
-- level actually prevents a stray future UPDATE/DELETE (from a new code
-- path, an ad-hoc query, or a compromised service key) from silently
-- rewriting or erasing history. This trigger closes that gap: it fires
-- for every row-level UPDATE or DELETE regardless of the connecting role
-- (triggers are not bypassed by service-role the way RLS is) and raises
-- an exception, so the audit trail is genuinely immutable once written.
--
-- INSERT is intentionally NOT restricted -- appending new events is the
-- whole point of the table.

create or replace function qstar_forbid_audit_mutation()
  returns trigger
  language plpgsql
as $$
begin
  raise exception
    'audit_events ialah tambah-sahaja: operasi % tidak dibenarkan (PRD 9).', tg_op;
end;
$$;

create trigger audit_events_no_update_delete
  before update or delete on audit_events
  for each row
  execute function qstar_forbid_audit_mutation();
