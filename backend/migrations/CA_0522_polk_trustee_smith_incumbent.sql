-- CA_0522 — Polk Township (Monroe County IN): Scott E Smith's two 2026 trustee race rows say is_incumbent = true.
-- Created 2026-12-05 with Chris Andrews. Steward slot CA_0522.
--
-- WHY
--   CA_0497 seated Smith on the Polk Township Trustee office (11be4cdb) from 2023-01-01. That is the office his 2026
--   primary and general trustee races hang off, so office_terms now say he held the seat on both election days, while the
--   cached race_candidates.is_incumbent still says false. Master CI's `check:incumbency` went red on the next push
--   (b35587d, "drift rows: 2"), exactly the case backend/migrations/_templates/office_terms_incumbency_guard.sql describes.
--
-- WHICH SIDE IS RIGHT (read the person, not the predicate)
--   Smith is the sitting trustee, so the race rows are stale and the term is right:
--   - Monroe County 2022 General Election cumulative results (unofficial, run 2022-11-09, page 10, read as an image):
--     POLK TOWNSHIP TRUSTEE, SCOTT E SMITH, REP, 79 votes, unopposed. Copy:
--     https://bsquarebulletin.com/wp-content/uploads/2022/11/Sent-morning-of-11-09-2022-2022-General-Unofficial-Cumumlative-results.pdf
--   - The county township directory (in.gov/counties/monroe, read 2026-12-05) lists Scott Smith as Polk trustee.
--   So on 2026-05-05 and 2026-11-03 he held the seat he was running for: incumbent.
--
-- OLD VALUES: both rows is_incumbent = false.
--   159ce5eb-ac52-4036-8c1c-0fcb1b54a5c8 (2026-05-05 primary), 9b88e2cb-b08f-46df-90b6-1dc306e5b330 (2026-11-03 general).
--   Reverse: UPDATE essentials.race_candidates SET is_incumbent = false WHERE id IN (<the two ids>);
--
-- GATE
--   Pre: exactly these two rows, Smith's, on races of office 11be4cdb, stored false, and the reconcile predicate (copied
--   from the template) now says true for both. Post: both stored true and the predicate agrees.
--   Controls, one change each, watched failing in dry runs 2026-12-05: a third id (a Gordon row, predicate false) -> pre;
--   one of the two rows left unflipped -> post.
--
-- No office_terms write, so no incumbency-decision line is owed. Not a geofence write: no warm-up.
-- APPLY, from backend/:  node scripts/apply-migration-file.mjs migrations/CA_0522_polk_trustee_smith_incumbent.sql
-- APPLIED 2026-12-05 (Chris Andrews): both rows true; check:incumbency drift rows 2 -> 0; reachability at baseline.
-- IDEMPOTENT: a second run finds both rows true and the pre-check refuses with "already applied".

BEGIN;

CREATE TEMP TABLE _ca0522_rows (id uuid PRIMARY KEY) ON COMMIT DROP;
INSERT INTO _ca0522_rows VALUES ('159ce5eb-ac52-4036-8c1c-0fcb1b54a5c8'), ('9b88e2cb-b08f-46df-90b6-1dc306e5b330');

CREATE TEMP VIEW _ca0522_state AS
SELECT rc.id, rc.politician_id, r.office_id, rc.is_incumbent AS stored,
       EXISTS (SELECT 1 FROM essentials.office_terms t
                 JOIN essentials.offices o2 ON o2.id = t.office_id
                WHERE t.politician_id = rc.politician_id
                  AND (t.office_id = r.office_id
                       OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                  AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                  AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
              ) AS expected
  FROM essentials.race_candidates rc
  JOIN essentials.races     r  ON r.id  = rc.race_id
  JOIN essentials.offices   ro ON ro.id = r.office_id
  JOIN essentials.elections e  ON e.id  = r.election_id
 WHERE rc.id IN (SELECT id FROM _ca0522_rows);

DO $$
DECLARE n_rows int; n_ok int; n_true int;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE politician_id = '4e663791-4b3a-4df3-8cd1-aff5a133d100'
                                      AND office_id = '11be4cdb-141e-4675-a78e-8fecf45d9416' AND NOT stored AND expected),
         count(*) FILTER (WHERE stored)
    INTO n_rows, n_ok, n_true FROM _ca0522_state;
  IF n_true = n_rows AND n_rows = 2 THEN RAISE EXCEPTION 'CA_0522: both rows already true; already applied?'; END IF;
  IF n_rows <> (SELECT count(*) FROM _ca0522_rows) OR n_ok <> 2 OR n_rows <> 2 THEN
    RAISE EXCEPTION 'CA_0522: expected 2 Smith Polk-trustee rows stored false / expected true; % rows, % match', n_rows, n_ok;
  END IF;
END $$;

UPDATE essentials.race_candidates SET is_incumbent = true
 WHERE id IN (SELECT id FROM _ca0522_rows) AND is_incumbent = false;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ca0522_state WHERE stored AND expected;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0522: only % of 2 rows now stored true with the predicate agreeing', n; END IF;
  RAISE NOTICE 'CA_0522: Scott E Smith marked incumbent on his 2 Polk trustee race rows';
END $$;

COMMIT;
