-- CA_0576 — hold a LegiScan dataset copy that Storage refused, and let job-health see every missing copy.
--
-- WHY
--   The weekly jobs (ev-jobs-legiscan: legiscan, federal-votes) save each downloaded dataset ZIP to the private
--   bucket `legiscan-datasets` (CA_0382, backend/src/lib/legiscan/archive.ts) so research reads our copy instead of
--   downloading it from LegiScan again. LegiScan paused our key on 2026-11-13 for repeat downloads of unchanged
--   datasets. When a save failed, the job threw the ZIP away: the only way back was that same repeat download. On
--   2026-12-06 Storage's 50 MB limit refused the US 119th Congress ZIP (session 2199, hash 3c8e5cb2cd…), the
--   dataset was imported anyway, and its copy is gone until LegiScan publishes a new version.
--
-- WHAT
--   1. ops.legiscan_archive_hold: a ZIP the bucket refused, kept until a later run saves it. The legiscan step tries
--      every held row at the start of each run (archive.ts drainHeld) and deletes it once saved. LegiScan is never
--      asked for the file again. Usually empty; the code caps it (HOLD_CAP_BYTES) before inserting.
--   2. ops.legiscan_archive_gaps(): every imported dataset (essentials.legiscan_dataset_state, one row per LegiScan
--      session at its imported hash) with no copy in the bucket, and whether it is held. SECURITY DEFINER because
--      ev_api (the jobs' role) cannot read storage.objects; it returns only session ids, hashes and dates.
--      job-health rule (k) reads it daily. It is the bucket itself, not a run's log, so it sees a gap from any cause.
--
--   Measured on prod 2026-12-07 before this file: 70 dataset_state rows, 21 objects in the bucket; of the 20 rows
--   imported since 2026-11-13, 19 have a copy and 1 does not (federal 2199, the 2026-12-06 refusal). The ~50 rows
--   imported before 2026-11-13 never had a copy (saving did not exist): rule (k) counts them as backlog.
--
-- SIZE: small. ops.legiscan_archive_hold is normally empty; the gap function reads ~70 state rows and the bucket's
--   objects through idx_objects_bucket_id_name (bucket_id leads).
-- OVERWRITES: nothing. New table and function only.
-- IDEMPOTENT: IF NOT EXISTS, CREATE OR REPLACE, DROP POLICY IF EXISTS, REVOKE/GRANT.
-- REVERSAL: DROP FUNCTION ops.legiscan_archive_gaps(); DROP TABLE ops.legiscan_archive_hold;
--   (held ZIPs are lost; the code logs a failed hold and carries on).

BEGIN;

CREATE SCHEMA IF NOT EXISTS ops;

CREATE TABLE IF NOT EXISTS ops.legiscan_archive_hold (
  session_id      integer     NOT NULL,
  dataset_hash    text        NOT NULL CHECK (dataset_hash ~ '^[0-9a-fA-F]{6,64}$'),
  state           text        NOT NULL CHECK (state ~ '^[A-Z]{2}$'),
  zip             bytea       NOT NULL,
  zip_bytes       integer     NOT NULL CHECK (zip_bytes > 0),
  held_at         timestamptz NOT NULL DEFAULT now(),
  -- Retries by drainHeld after the run that held it. 0 = not retried yet (the next run will).
  attempts        integer     NOT NULL DEFAULT 0,
  last_attempt_at timestamptz,
  last_error      text,
  PRIMARY KEY (session_id, dataset_hash)
);

COMMENT ON TABLE ops.legiscan_archive_hold IS
  'A LegiScan dataset ZIP the legiscan-datasets bucket refused, kept until a later run saves it (CA_0576, '
  'backend/src/lib/legiscan/archive.ts). Never re-downloaded from LegiScan. Normally empty.';

REVOKE ALL ON ops.legiscan_archive_hold FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ops.legiscan_archive_hold TO ev_api;

ALTER TABLE ops.legiscan_archive_hold ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS legiscan_archive_hold_ev_api_all ON ops.legiscan_archive_hold;
CREATE POLICY legiscan_archive_hold_ev_api_all ON ops.legiscan_archive_hold
  FOR ALL TO ev_api USING (true) WITH CHECK (true);

-- One row per imported dataset with no copy in the bucket. A copy is `<ST>/<session_id>/<hash>.zip` or `.tar.zst`
-- (archive.ts); the state code is not stored in dataset_state, so the object is matched on session and hash.
CREATE OR REPLACE FUNCTION ops.legiscan_archive_gaps()
RETURNS TABLE (
  jurisdiction  text,
  session_id    integer,
  dataset_hash  text,
  imported_at   timestamptz,
  held          boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.jurisdiction, s.legiscan_session_id, s.dataset_hash, s.imported_at,
         EXISTS (SELECT 1 FROM ops.legiscan_archive_hold h
                  WHERE h.session_id = s.legiscan_session_id AND h.dataset_hash = s.dataset_hash)
    FROM essentials.legiscan_dataset_state s
   WHERE NOT EXISTS (
           SELECT 1 FROM storage.objects o
            WHERE o.bucket_id = 'legiscan-datasets'
              AND o.archived_at IS NULL
              AND NOT coalesce(o.is_delete_marker, false)
              AND o.name IN (
                    concat_ws('/', split_part(o.name, '/', 1), s.legiscan_session_id::text, s.dataset_hash || '.zip'),
                    concat_ws('/', split_part(o.name, '/', 1), s.legiscan_session_id::text, s.dataset_hash || '.tar.zst')))
   ORDER BY s.imported_at DESC;
$$;

COMMENT ON FUNCTION ops.legiscan_archive_gaps() IS
  'Imported LegiScan datasets with no copy in the legiscan-datasets bucket, and whether each is held in '
  'ops.legiscan_archive_hold (CA_0576). Read by job-health rule (k).';

REVOKE ALL ON FUNCTION ops.legiscan_archive_gaps() FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA ops TO ev_api;
GRANT EXECUTE ON FUNCTION ops.legiscan_archive_gaps() TO ev_api;

-- Post-verify, with positive controls: a fake imported dataset with no copy must appear as a gap (not held), then
-- as held once a hold row exists, and a real dataset with a copy must not appear. The fake rows are removed here.
DO $$
DECLARE
  n_fake int;
  fake_held boolean;
  n_total int;
  n_copied_listed int;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'ops.legiscan_archive_hold'::regclass) THEN
    RAISE EXCEPTION 'CA_0576: RLS is not enabled on ops.legiscan_archive_hold';
  END IF;
  IF has_table_privilege('anon', 'ops.legiscan_archive_hold', 'SELECT')
     OR has_table_privilege('authenticated', 'ops.legiscan_archive_hold', 'SELECT') THEN
    RAISE EXCEPTION 'CA_0576: anon or authenticated can read ops.legiscan_archive_hold';
  END IF;
  IF NOT (has_table_privilege('ev_api', 'ops.legiscan_archive_hold', 'SELECT')
          AND has_table_privilege('ev_api', 'ops.legiscan_archive_hold', 'INSERT')
          AND has_table_privilege('ev_api', 'ops.legiscan_archive_hold', 'UPDATE')
          AND has_table_privilege('ev_api', 'ops.legiscan_archive_hold', 'DELETE')) THEN
    RAISE EXCEPTION 'CA_0576: ev_api lacks a privilege on ops.legiscan_archive_hold';
  END IF;
  IF has_function_privilege('anon', 'ops.legiscan_archive_gaps()', 'EXECUTE')
     OR NOT has_function_privilege('ev_api', 'ops.legiscan_archive_gaps()', 'EXECUTE') THEN
    RAISE EXCEPTION 'CA_0576: wrong EXECUTE grants on ops.legiscan_archive_gaps()';
  END IF;

  -- Control 1: a fake imported dataset with no copy is a gap, not held. Session 899576 is inside the range
  -- CA_0480 allows (1..900000) and far above any real LegiScan session (~2,300 in 2026); asserted unused first.
  IF EXISTS (SELECT 1 FROM essentials.legiscan_dataset_state WHERE legiscan_session_id = 899576) THEN
    RAISE EXCEPTION 'CA_0576: control session 899576 is a real row; pick another';
  END IF;
  INSERT INTO essentials.legiscan_dataset_state (legiscan_session_id, jurisdiction, dataset_hash, bridge_count, bills, imported_at)
  VALUES (899576, 'ca_0576 control', 'c0ffee0576', 0, 1, now());
  SELECT count(*), bool_or(g.held) INTO n_fake, fake_held FROM ops.legiscan_archive_gaps() g WHERE g.session_id = 899576;
  IF n_fake <> 1 OR fake_held THEN
    RAISE EXCEPTION 'CA_0576: control 1 — fake gap seen % time(s), held=%', n_fake, fake_held;
  END IF;

  -- Control 2: once held, the same gap reads held.
  INSERT INTO ops.legiscan_archive_hold (session_id, dataset_hash, state, zip, zip_bytes)
  VALUES (899576, 'c0ffee0576', 'ZZ', '\x504b', 2);
  SELECT bool_or(g.held) INTO fake_held FROM ops.legiscan_archive_gaps() g WHERE g.session_id = 899576;
  IF fake_held IS NOT TRUE THEN
    RAISE EXCEPTION 'CA_0576: control 2 — a held gap did not read held';
  END IF;
  DELETE FROM ops.legiscan_archive_hold WHERE session_id = 899576;
  DELETE FROM essentials.legiscan_dataset_state WHERE legiscan_session_id = 899576;

  -- Control 3: datasets that DO have a copy are not listed. Count the rows examined, not only the hits.
  SELECT count(*) INTO n_total FROM essentials.legiscan_dataset_state;
  SELECT count(*) INTO n_copied_listed
    FROM ops.legiscan_archive_gaps() g
   WHERE EXISTS (SELECT 1 FROM storage.objects o
                  WHERE o.bucket_id = 'legiscan-datasets' AND o.archived_at IS NULL
                    AND o.name LIKE '%/' || g.session_id || '/' || g.dataset_hash || '.%');
  IF n_copied_listed <> 0 THEN
    RAISE EXCEPTION 'CA_0576: control 3 — % dataset(s) with a copy listed as gaps', n_copied_listed;
  END IF;
  RAISE NOTICE 'CA_0576: % dataset_state rows, % gaps (% since 2026-11-13)', n_total,
    (SELECT count(*) FROM ops.legiscan_archive_gaps()),
    (SELECT count(*) FROM ops.legiscan_archive_gaps() g WHERE g.imported_at >= '2026-11-13');
END $$;

COMMIT;
