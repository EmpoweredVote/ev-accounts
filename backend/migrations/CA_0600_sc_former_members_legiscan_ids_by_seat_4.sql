-- CA_0600_sc_former_members_legiscan_ids_by_seat_4.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-53-55-58).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; read back: 4 seat rows).
-- Then filled from disk (legiscan-member-fill.ts --from-disk, no LegiScan query): votes 2007 0 -> 3,718, 2194 0 -> 4,736
-- (cosponsor rows offered 1,859 / 3,188, sponsors filled 50 / 51); read back by session_id + politician_id = the
-- vote-file count for all 7 person-sessions.
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0600)';
--   then delete the filled rows of these people by politician_id in the sessions named below.
--
-- =============================================================================
-- CA_0600: LegiScan ids for 4 former South Carolina legislators, paired by seat
-- =============================================================================
-- WHY: bill-history task 58 (.planning/todos/2026-12-08-bill-history-58-former-members-legiscan-ids-va-fl-sc.md), from
-- task 38 SC. These 4 served in the held 2023-2024 and/or 2025-2026 sessions (2007, 2194) and have left (Climer resigned
-- 2026-11-03 and is U.S. Representative-elect for SC-5; the three House members' terms ended 2026-11-08). None holds a
-- LegiScan row, so none of their votes in those sessions were stored. 2007 / 2194 were last read 2026-10-08 / 10-18,
-- before the seat rule (PR #1811), and are unchanged since. The seat rule reads every dated term (loadSeatCandidates),
-- so on a re-read it would write these same rows.
-- 🔴 NAMESAKE: LegiScan 26272 "Luke Rankin" (Rep HD-014, b. 1997) is our Luke S. Rankin, NOT Senator Luke A. Rankin
-- (SD-33, LegiScan 2360, already linked to his own politician row). The SD-33 senator is the namesake tamper below.
--
-- HELD: each person below has a politician row with a dated term in the seat LegiScan gives (ADR 0010 § 5: a person we
-- hold gets their votes through a trusted id; a person with no politician row is skipped).
--
-- EVIDENCE (no LegiScan query; people files from local copies under .planning/research/legiscan-cache/datasets, hashes
-- for 2007 / 2194 = essentials.legiscan_dataset_state):
--   1. pairLegiscanPerson (the importer's own rule) pairs each LegiScan person below with exactly this politician in
--      every file that lists them: LegiScan seat = a seat the politician held (dated office_terms row), family and given
--      name agree (LegiScan "Frank Atkinson" has middle/nickname Lucas; "Davey Hiott" nickname David; "Wes Climer" first
--      name David), politician holds a trusted Open States id. Control over the same two files: 298 already-linked
--      person rows pair to the person holding the id, 0 to someone else, 1 refused.
--   2. The 2026 South Carolina Legislative Manual (scstatehouse.gov/man26/, curl 2026-12-08, saved in
--      .planning/research/bill-history/58-former/web/) lists each in the same chamber and district. (Climer's member page,
--      member.php?code=0356818139, now heads him "Senate District 5" (the site's own error or a display of his new U.S.
--      House district 5; not read further): the Manual, LegiScan and our dated term all give Senate District 15.)
--   3. Each person's LegiScan votes (first and last date below) fall inside our dated term for that seat. No id below is
--      on any politician, and none of the 4 holds another LegiScan id.
-- Map rows are 'seat' (ADR 0009).
--
-- GATES: PRE — 4 row(s) staged; each person held the LegiScan seat under that family name on the first and the last
-- date LegiScan records a vote by them; the id is on no other person; the person holds no other LegiScan id; the person holds a trusted Open States id.
-- POST — exactly one 'seat' row per id, on the right person.
--
-- After apply: legiscan-member-fill.ts --from-disk for sessions 2007 and 2194 (LegiScan-only sessions).

BEGIN;

CREATE TEMP TABLE ca_0600_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               last_name text, legiscan_name text, files text, first_vote date, last_vote date,
                               src text) ON COMMIT DROP;
INSERT INTO ca_0600_rows VALUES
  ('4c07dfea-0219-410e-a1f8-baf079c012d4', '18031', 'STATE_UPPER', 'State Senate District 15', 'Climer', 'Wes Climer', '2007 2194', DATE '2023-01-19', DATE '2026-08-11', 'scstatehouse.gov/man26/06_SenOff-Mem.pdf (2026 Legislative Manual, read 2026-12-08): CLIMER, David Wesley "Wes" [R] (Dist. No. 15, York Co.), prev. serv. in Sen. 2017-25'),
  ('e3449327-3875-4654-8670-b1db689916d2', '18085', 'STATE_LOWER', 'State House District 57', 'Atkinson', 'Frank Atkinson', '2007 2194', DATE '2023-01-19', DATE '2026-08-25', 'scstatehouse.gov/man26/16_HseOff-mem.pdf (2026 Legislative Manual, read 2026-12-08): ATKINSON, Lucas [R] (Dist. No. 57, Horry-Marion-Williamsburg Cos.); member.php?code=0066477265 "Former Representative Lucas Atkinson", sessions 122-126'),
  ('632234ec-2b47-47f4-9070-c0d7d00e139a', '2253', 'STATE_LOWER', 'State House District 4', 'Hiott', 'Davey Hiott', '2007 2194', DATE '2023-01-19', DATE '2026-08-25', 'scstatehouse.gov/man26/16_HseOff-mem.pdf (2026 Legislative Manual, read 2026-12-08): HIOTT, David R. [R] (Dist. No. 4, Pickens Co.), House Majority Leader 2022-; member.php?code=0848863535 District 4, sessions 116-126'),
  ('4f8e9b8f-87c7-4767-8902-6df646a6525d', '26272', 'STATE_LOWER', 'State House District 14', 'Rankin', 'Luke Rankin', '2194', DATE '2025-01-16', DATE '2026-08-25', 'scstatehouse.gov/man26/16_HseOff-mem.pdf (2026 Legislative Manual, read 2026-12-08): RANKIN, Luke S. [R] (Dist. No. 14, Laurens Co.), b. 1997, prev. serv. in House 2025; member.php?code=1510227092 "Former Representative Luke S. Rankin"');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca_0600_rows;
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0600 PRE: % rows staged, expected 4', v_n; END IF;

  -- The person held the LegiScan seat, under that family name, on the first and the last date LegiScan has a vote by
  -- them (a dated term, current or closed: these are former members).
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca_0600_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_terms ot
       JOIN essentials.offices o ON o.id = ot.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = ot.politician_id
      WHERE ot.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('SC', '45') AND d.label = r.district_label AND lower(p.last_name) = lower(r.last_name)
        AND (ot.term_start IS NULL OR ot.term_start::date <= r.first_vote)
        AND (ot.term_end IS NULL OR ot.term_end::date >= r.last_vote));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0600 PRE: did not hold the LegiScan seat under that name across the vote dates: %', v_bad; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca_0600_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0600 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca_0600_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0600 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The seat rule's own condition: the person holds a trusted Open States id.
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0600_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.politician_id AND m.id_type = 'openstates'
                        AND m.match_method IN ('seat', 'id_crosswalk', 'manual'));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0600 PRE: no trusted Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       'seat rule (pairLegiscanPerson) on LegiScan SC people files ' || r.files || ': ' || r.legiscan_name || ' at ' ||
       r.district_label || '; ' || r.src || ' (CA_0600)',
       'seat'
  FROM ca_0600_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0600_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = 'seat' AND m.source LIKE '%(CA_0600)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0600 POST: not exactly one seat row on the right person for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0600 OK: 4 former SC legislator(s) hold their LegiScan id (seat)';
END $$;

COMMIT;
