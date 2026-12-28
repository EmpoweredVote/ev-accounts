-- Migration CA_0786_bill_text_archive_copy: a bill text may be recorded as an Internet Archive copy of the state's page
--
-- WHY: 149 Tennessee texts already on file came from the Internet Archive's snapshot of capitol.tn.gov (the site refuses
--   our requests). essentials.bill_text_documents.obtained_from (CA_0776) had no word for that, so the import was refused.
--   Calling them 'state-site' would be untrue. source_url stays the state's own address; `method` names the snapshot.
-- WHAT: replaces the CHECK on obtained_from with the same list plus 'archive-copy'. No row changes.
-- OLD VALUE (CA_0776): obtained_from IN ('state-site', 'state-api', 'federal-bulk', 'legiscan-copy').
-- Idempotent. Slot: CA_0786, reserved 2026-12-22 through the steward allocator.
--
-- ROLLBACK (only while no row says 'archive-copy'): drop the constraint and add it again with the old list above.

begin;

alter table essentials.bill_text_documents drop constraint if exists bill_text_documents_obtained_from_check;
alter table essentials.bill_text_documents add constraint bill_text_documents_obtained_from_check
  check (obtained_from in ('state-site', 'state-api', 'federal-bulk', 'legiscan-copy', 'archive-copy'));

do $$
declare defs text[]; allowed text[];
begin
  select array_agg(pg_get_constraintdef(oid)) into defs from pg_constraint
   where conrelid = 'essentials.bill_text_documents'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%obtained_from%';
  if coalesce(array_length(defs, 1), 0) <> 1 then raise exception 'CA_0786: expected one check on obtained_from, found %', defs; end if;
  select array_agg(m[1] order by m[1]) into allowed from regexp_matches(defs[1], '''([a-z-]+)''', 'g') m;
  if allowed is distinct from array['archive-copy', 'federal-bulk', 'legiscan-copy', 'state-api', 'state-site'] then
    raise exception 'CA_0786: unexpected list %', allowed;
  end if;
end $$;

commit;
