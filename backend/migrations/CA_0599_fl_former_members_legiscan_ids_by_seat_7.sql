-- CA_0599_fl_former_members_legiscan_ids_by_seat_7.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-53-55-58).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; read back: 7 seat rows).
-- Then filled from disk (legiscan-member-fill.ts --from-disk, no LegiScan query): votes 2135 0 -> 4,509, 2220 0 -> 4,182
-- (cosponsor rows offered 254 / 251, sponsors filled 51 / 60); read back by session_id + politician_id = the vote-file
-- count for all 14 person-sessions.
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0599)';
--   then delete the filled rows of these people by politician_id in the sessions named below.
--
-- =============================================================================
-- CA_0599: LegiScan ids for 7 former Florida legislators, paired by seat
-- =============================================================================
-- WHY: bill-history task 55 (.planning/todos/2026-12-08-bill-history-55-fl-former-members-legiscan-ids.md), from task 38
-- FL. These 7 served through the held 2025 and 2026 regular sessions (2135, 2220) and left when their terms ended on
-- 2026-11-03. None holds a LegiScan row, so none of their votes in those sessions were stored. The importer last read
-- 2135 / 2220 on 2026-10-07, before the seat rule (PR #1811); neither session has changed since, so they were never
-- re-read. The seat rule reads every dated term (loadSeatCandidates), so on a re-read it would write these same rows.
--
-- HELD: each person below has a politician row with a dated term in the seat LegiScan gives (ADR 0010 § 5: a person we
-- hold gets their votes through a trusted id; a person with no politician row is skipped).
--
-- EVIDENCE (no LegiScan query; people files from local copies under .planning/research/legiscan-cache/datasets, hashes
-- for 2135 / 2220 = essentials.legiscan_dataset_state):
--   1. pairLegiscanPerson (the importer's own rule, src/lib/legiscanSeatCheck.ts) pairs each LegiScan person below with
--      exactly this politician in both files: LegiScan seat = a seat the politician held (dated office_terms row),
--      family name agrees, given name agrees, politician holds a trusted Open States id. Control over the same two
--      files: 286 already-linked person rows pair to the person holding the id, 0 to someone else, 2 refused.
--   2. The Legislature's own pages for the 2024-2026 term (curl 2026-12-08, saved in
--      .planning/research/bill-history/58-former/web/): each names the same person in the same chamber and district.
--   3. Each person's LegiScan votes (first and last date below) fall inside our dated term for that seat. No id below is
--      on any politician, and none of the 7 holds another LegiScan id.
-- Map rows are 'seat' (ADR 0009).
--
-- GATES: PRE — 7 row(s) staged; each person held the LegiScan seat under that family name on the first and the last
-- date LegiScan records a vote by them; the id is on no other person; the person holds no other LegiScan id; the person holds a trusted Open States id.
-- POST — exactly one 'seat' row per id, on the right person.
--
-- After apply: legiscan-member-fill.ts --from-disk for sessions 2135 and 2220 (LegiScan-only sessions).

BEGIN;

CREATE TEMP TABLE ca_0599_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               last_name text, legiscan_name text, files text, first_vote date, last_vote date,
                               src text) ON COMMIT DROP;
INSERT INTO ca_0599_rows VALUES
  ('95ff6d76-ad35-4597-9868-22ee1cfd0775', '19954', 'STATE_UPPER', 'State Senate District 8', 'Wright', 'Tommy Wright', '2135 2220', DATE '2025-02-18', DATE '2026-03-13', 'flsenate.gov/Senators/2024-2026/S8 (read 2026-12-08): Senator Tom A. Wright, District 8, 2024-2026'),
  ('5d552dfc-c52d-45ec-8988-73152ebaf403', '19960', 'STATE_LOWER', 'State House District 64', 'Valdés', 'Susan Valdes', '2135 2220', DATE '2025-02-05', DATE '2026-03-13', 'flhouse.gov details.aspx?MemberId=4752&LegislativeTermId=91 (read 2026-12-08): Susan L. Valdés, 2024 - 2026, District: 64'),
  ('6de37c78-a6f2-49be-b46f-66e12cac451a', '20418', 'STATE_LOWER', 'State House District 85', 'Overdorf', 'Toby Overdorf', '2135 2220', DATE '2025-02-05', DATE '2026-03-13', 'flhouse.gov details.aspx?MemberId=4728&LegislativeTermId=91 (read 2026-12-08): Tobin Rogers "Toby" Overdorf, 2024 - 2026, District: 85'),
  ('56f2cd8a-a3e5-40de-89df-24872eea9ba6', '21887', 'STATE_LOWER', 'State House District 21', 'Hinson', 'Yvonne Hayes Hinson', '2135 2220', DATE '2025-02-04', DATE '2026-03-13', 'flhouse.gov details.aspx?MemberId=4768&LegislativeTermId=91 (read 2026-12-08): Yvonne Hayes Hinson, 2024 - 2026, District: 21'),
  ('d89e41dc-7008-407a-a89c-398550a1691a', '21920', 'STATE_LOWER', 'State House District 62', 'Rayner', 'Michele Rayner-Goolsby', '2135 2220', DATE '2025-02-19', DATE '2026-03-13', 'flhouse.gov details.aspx?MemberId=4781&LegislativeTermId=91 (read 2026-12-08): Michele K. Rayner, 2024 - 2026, District: 62'),
  ('03e7ab40-a2d6-42c0-a888-a8df7f8e9b1e', '23318', 'STATE_LOWER', 'State House District 43', 'López', 'Johanna Lopez', '2135 2220', DATE '2025-02-04', DATE '2026-03-13', 'flhouse.gov details.aspx?MemberId=4875&LegislativeTermId=91 (read 2026-12-08): Johanna López, 2024 - 2026, District: 43'),
  ('c5ac64a3-d03d-49b0-a3f6-228acb3085d7', '23341', 'STATE_LOWER', 'State House District 106', 'Basabe', 'Fabian Basabe', '2135 2220', DATE '2025-03-04', DATE '2026-03-13', 'flhouse.gov details.aspx?MemberId=4900&LegislativeTermId=91 (read 2026-12-08): Fabián Basabe, 2024 - 2026, District: 106');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca_0599_rows;
  IF v_n <> 7 THEN RAISE EXCEPTION 'CA_0599 PRE: % rows staged, expected 7', v_n; END IF;

  -- The person held the LegiScan seat, under that family name, on the first and the last date LegiScan has a vote by
  -- them (a dated term, current or closed: these are former members).
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca_0599_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_terms ot
       JOIN essentials.offices o ON o.id = ot.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = ot.politician_id
      WHERE ot.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('FL', '12') AND d.label = r.district_label AND lower(p.last_name) = lower(r.last_name)
        AND (ot.term_start IS NULL OR ot.term_start::date <= r.first_vote)
        AND (ot.term_end IS NULL OR ot.term_end::date >= r.last_vote));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0599 PRE: did not hold the LegiScan seat under that name across the vote dates: %', v_bad; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca_0599_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0599 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca_0599_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0599 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The seat rule's own condition: the person holds a trusted Open States id.
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0599_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.politician_id AND m.id_type = 'openstates'
                        AND m.match_method IN ('seat', 'id_crosswalk', 'manual'));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0599 PRE: no trusted Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       'seat rule (pairLegiscanPerson) on LegiScan FL people files ' || r.files || ': ' || r.legiscan_name || ' at ' ||
       r.district_label || '; ' || r.src || ' (CA_0599)',
       'seat'
  FROM ca_0599_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0599_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = 'seat' AND m.source LIKE '%(CA_0599)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0599 POST: not exactly one seat row on the right person for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0599 OK: 7 former FL legislator(s) hold their LegiScan id (seat)';
END $$;

COMMIT;
