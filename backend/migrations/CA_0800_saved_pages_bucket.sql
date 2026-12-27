-- Migration CA_0800_saved_pages_bucket: the private bucket that keeps the saved research pages
--
-- WHY: essentials.saved_page_files (CA_0799) records each file; the bytes need one private home that every session can read,
--   instead of topic folders on one Mac. Approved by Chris Andrews with the design, 2026-12-27.
-- WHAT: bucket `saved-pages`. Private. 50 MB a file, the project-wide limit. No list of types: a saved page is whatever the
--   site sent. Objects are <first two of sha256>/<sha256>.<ext>. No policy on storage.objects names this bucket, so only the
--   service role reads or writes it. Never public: voters get a link to the original page. Follows CA_0777.
-- Creates only; overwrites no value. Idempotent (ON CONFLICT DO NOTHING; the gate re-checks an existing bucket).
-- Slot: CA_0800, reserved 2026-12-27 through the steward allocator.
--
-- ROLLBACK (empty the bucket first in the dashboard): delete from storage.buckets where id = 'saved-pages';

begin;

insert into storage.buckets (id, name, public, file_size_limit)
values ('saved-pages', 'saved-pages', false, 52428800)
on conflict (id) do nothing;

do $$
declare b record;
begin
  select public, file_size_limit into b from storage.buckets where id = 'saved-pages';
  if not found then raise exception 'CA_0800: bucket saved-pages missing'; end if;
  if b.public then raise exception 'CA_0800: bucket saved-pages is PUBLIC; it must be private'; end if;
  if b.file_size_limit is distinct from 52428800 then raise exception 'CA_0800: unexpected file_size_limit %', b.file_size_limit; end if;
  -- No policy may open this bucket: neither one that names it, nor one with no bucket condition at all.
  if exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and roles && array['public', 'anon', 'authenticated']::name[]
      and ((coalesce(qual, '') || coalesce(with_check, '')) like '%saved-pages%'
           or (coalesce(qual, '') || coalesce(with_check, '')) not like '%bucket_id%')
  ) then
    raise exception 'CA_0800: a storage.objects policy could open saved-pages; the bucket must stay service-role only';
  end if;
end $$;

commit;
