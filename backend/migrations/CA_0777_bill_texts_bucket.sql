-- Migration CA_0777_bill_texts_bucket: the private bucket that keeps the shared bill texts
--
-- WHY: essentials.bill_text_documents (CA_0776) records each saved bill text; the bytes need one private home that every
--   session can read, instead of topic folders on one Mac. Plan: .planning/todos/2026-12-22-shared-bill-text-store-PLAN.md.
-- WHAT: bucket `bill-texts`. Private. Types: PDF, HTML, XML (Congress's bulk data) and plain text (text made from an
--   original). 50 MB a file, the project-wide limit. Originals are <state>/<sha256>.<ext>; made text sits beside them.
--   No policy on storage.objects names this bucket, so only the service role can read or write it. Never public: voters
--   get a link to the state's own page. Follows CA_0432 (local-record-sources).
-- Creates only; overwrites no value. Idempotent (ON CONFLICT DO NOTHING; the gate re-checks an existing bucket).
-- Slot: CA_0777, reserved 2026-12-22 through the steward allocator.
--
-- ROLLBACK (empty the bucket first in the dashboard): delete from storage.buckets where id = 'bill-texts';

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bill-texts', 'bill-texts', false, 52428800, array['application/pdf', 'text/html', 'application/xml', 'text/plain'])
on conflict (id) do nothing;

do $$
declare b record;
begin
  select public, file_size_limit, allowed_mime_types into b from storage.buckets where id = 'bill-texts';
  if not found then raise exception 'CA_0777: bucket bill-texts missing'; end if;
  if b.public then raise exception 'CA_0777: bucket bill-texts is PUBLIC; it must be private'; end if;
  if b.file_size_limit is distinct from 52428800 then raise exception 'CA_0777: unexpected file_size_limit %', b.file_size_limit; end if;
  if b.allowed_mime_types is distinct from array['application/pdf', 'text/html', 'application/xml', 'text/plain'] then
    raise exception 'CA_0777: unexpected allowed_mime_types %', b.allowed_mime_types;
  end if;
  -- No policy may open this bucket: neither one that names it, nor one with no bucket condition at all.
  if exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and roles && array['public', 'anon', 'authenticated']::name[]
      and ((coalesce(qual, '') || coalesce(with_check, '')) like '%bill-texts%'
           or (coalesce(qual, '') || coalesce(with_check, '')) not like '%bucket_id%')
  ) then
    raise exception 'CA_0777: a storage.objects policy could open bill-texts; the bucket must stay service-role only';
  end if;
end $$;

commit;
