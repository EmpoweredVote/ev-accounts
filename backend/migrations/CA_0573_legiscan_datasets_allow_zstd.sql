-- CA_0573_legiscan_datasets_allow_zstd.sql
-- Let the legiscan-datasets bucket (CA_0382) accept the tar.zst copy of a dataset too big to keep as a ZIP.
--
-- Created 2026-12-07 with Chris Andrews. Steward slot CA_0573.
--
-- WHY. Storage's project-wide upload limit (50 MB) applies on top of this bucket's own 500 MB. On 2026-12-06 it refused
-- the US 119th Congress ZIP (session 2199, >= 63.5 MiB) with a 413, so no federal copy has ever been kept. The weekly
-- job now repacks any ZIP over 45 MiB as <dataset_hash>.tar.zst (src/lib/legiscan/compactArchive.ts): the same files,
-- checked file by file against the ZIP's own CRC-32, ~6 MiB for the US dataset. It uploads with content type
-- application/zstd, which this bucket refuses until this migration adds it. The upload limit itself is unchanged:
-- raising it would widen every bucket that has no limit of its own (Chris, 2026-12-06 and 2026-12-07).
--
-- OVERWRITES one value: storage.buckets.allowed_mime_types for id 'legiscan-datasets'.
--   OLD: {application/zip}            (set by CA_0382, measured on prod 2026-12-07)
--   NEW: {application/zip,application/zstd}
-- Nothing else on the bucket changes: still private, 524288000-byte limit, no storage.objects policy.
--
-- ⚠ CA_0382's own check (allowed_mime_types = {application/zip}) is false after this. It ran once, at apply; do not
--   re-run CA_0382.
--
-- STATUS: APPLIED to prod 2026-12-07 via apply-migration-file.mjs (operator approval: Chris Andrews, "yes").
--   Dry run OK before, plus a tamper control (a wrong new value fails the post-check). Read back after:
--   {application/zip,application/zstd}, private, 524288000. Control objects: a ZZ/0/control.tar.zst upload with the
--   service key succeeded and read back; a text/plain upload was refused; both removed, ZZ/0 left empty.
--
-- ROLLBACK (delete any .tar.zst objects first, or they stay readable but no new one can be written):
--   update storage.buckets set allowed_mime_types = array['application/zip'] where id = 'legiscan-datasets';

begin;

do $$
declare b record;
begin
  select public, file_size_limit, allowed_mime_types into b from storage.buckets where id = 'legiscan-datasets';
  if not found then raise exception 'CA_0573: bucket legiscan-datasets missing (CA_0382 first)'; end if;
  if b.allowed_mime_types is distinct from array['application/zip'] then
    raise exception 'CA_0573: allowed_mime_types is %, expected {application/zip}; read it before changing it', b.allowed_mime_types;
  end if;
end $$;

update storage.buckets
   set allowed_mime_types = array['application/zip', 'application/zstd']
 where id = 'legiscan-datasets';

do $$
declare b record;
begin
  select public, file_size_limit, allowed_mime_types into b from storage.buckets where id = 'legiscan-datasets';
  if b.allowed_mime_types is distinct from array['application/zip', 'application/zstd'] then
    raise exception 'CA_0573: allowed_mime_types is % after the update', b.allowed_mime_types;
  end if;
  if b.public then raise exception 'CA_0573: bucket legiscan-datasets is PUBLIC; it must be private'; end if;
  if b.file_size_limit is distinct from 524288000 then
    raise exception 'CA_0573: file_size_limit changed to %', b.file_size_limit;
  end if;
  if exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and (coalesce(qual, '') || coalesce(with_check, '')) like '%legiscan-datasets%'
  ) then
    raise exception 'CA_0573: a storage.objects policy mentions legiscan-datasets; the bucket must stay service-role only';
  end if;
end $$;

commit;
