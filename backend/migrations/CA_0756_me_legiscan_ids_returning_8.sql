-- CA_0756_me_legiscan_ids_returning_8.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-18 UTC.
-- APPLIED to prod 2026-12-18 (npm run db:apply-public; gate passed: 6 inserted, 2 upgraded, Stewart unchanged). Dry run
-- first; eight tampered copies watched failing at the intended guard (wrong surname; person not seated; id held by
-- another; person holds another id; 7 rows staged; name rows not upgraded -> POST; rows written as 'name' -> POST;
-- Stewart's row changed -> POST Stewart). Logs: 57-me-pt2/controls/.
-- FILL (2026-12-18, Chris's yes), from the dataset folders on disk, no LegiScan query; files in 57-me-pt2/:
--   131 merge re-run first: Joseph C. Perry (07dea81a, LegiScan 8768) got a manual Open States id 2026-12-09, after the
--       last merge; the re-run replaced his 533 LegiScan votes with the 533 Open States ones (0 disagreements, 0
--       LegiScan votes lost; session 78,956 votes before and after). Deleted rows: rollback-ME-131-perry-rerun.jsonl.
--   add-only needed one planner change (mergeHeld.ts planAddOnly, same PR): a dataset row on a LegiScan roll call
--       roll-call-copies.tsv lists as a copy is not written (the merge deletes copy rows; the member's row on the roll
--       call it copies stands for it). Controls: Schmersal-Burgess 131 20/20 and Harriman 132 198/198 reproduced.
--   131 add-only, Faulkingham, Gattine, Theriault, Landry: +78 LegiScan votes (19/20/20/19; each now 553 = Open States
--       + LegiScan, as Schmersal-Burgess). Curry LEFT OUT: his rows change a pairing decision the merge made
--       ("change the merge's decisions ... roll calls paired"); his 607 Open States votes are held.
--   132 add-only, Faulkingham, Curry, Gattine, Ray: +1 LegiScan vote (Curry); the rest are held from Open States.
--   Inserted ids: rollback-ME-131-addonly.jsonl, rollback-ME-132-addonly.jsonl. Counts: votes-before/after.txt.
--
-- =============================================================================
-- CA_0756: LegiScan ids for 8 returning Maine legislators (131st/132nd), by seat
-- =============================================================================
-- WHY: bill-history task 57 part 2 (.planning/todos/bill-history-parked/2026-12-08-bill-history-57-me-after-dec13-and-
-- legiscan-ids.md) and task 38 § Maine. Eight sitting Maine legislators served in the 131st (LegiScan 2013) or the
-- 132nd (LegiScan 2181). Six held no LegiScan id; two (Schmersal-Burgess 23280, Harriman 26634) held an untrusted
-- 'name' row that the importer wrote on 2026-10-08. Both sessions are 'openstates+legiscan' (Open States base, LegiScan
-- supplement): their Open States votes are held already; a LegiScan id lets openstates-merge.ts --add-only write the
-- LegiScan rows the merge keeps (roll calls Open States lacks, members it leaves out of a paired one).
--
-- EVIDENCE (no LegiScan query; datasets downloaded from legiscan.com 2026-12-16, on disk at
-- .planning/research/legiscan-cache/datasets/ME-2013 and ME-2181; hashes c7f60030... and 6bf22548... equal
-- essentials.legiscan_dataset_state for 2013 and 2181):
--   1. pairLegiscanPerson (the importer's own rule) over both people files pairs five rows below with exactly this
--      politician ('seat'): Theriault 23287 HD-001 (2013), Landry 21221 HD-075 (2013), Ray 25955 HD-040 (2181),
--      Schmersal-Burgess 23280 HD-077 (2013 + 2181), Harriman 26634 HD-094 (2181). Control: 307 people-file rows that
--      already hold a LegiScan id pair to the person holding it; 0 pair to someone else; 7 refused (the rule's known
--      refusals of a correct link, e.g. Stewart's nickname; none is changed here). Every row printed:
--      .planning/research/bill-history/57-me-pt2/pair-2013-2181.tsv.
--   2. The rule refuses three on the given name only (seat and family name agree, one candidate at the seat); linked
--      here by hand ('manual'), each on the Maine Legislature's own page (fetched with curl 2026-12-18, saved in
--      57-me-pt2/pages/):
--      - Faulkingham 21205 "William Faulkingham" HD-012 (2013 + 2181) = our Billy Bob Faulkingham. legislature.maine.gov
--        /District6: Sen. Billy Bob Faulkingham, email William.Faulkingham@legislature.maine.gov, "Legislative Service:
--        Senate 133; House 129-132."
--      - Curry 22240 "Glenn Curry" SD-011 (2013 + 2181) = our Chip Curry. legislature.maine.gov/District11: Sen. Chip
--        Curry, Senate District 11, "Legislative Service: Senate 130-133": he held SD-11 through both sessions, so no
--        other person can be LegiScan's SD-011 Curry.
--      - Gattine 14717 "Andrew Gattine" HD-126 (2013 + 2181) = our Drew Gattine. House profile 68: Drew Gattine,
--        District 126, email andrew.gattine@legislature.maine.gov, "House: 126, 127, 128, 129, 131, 132, 133".
--   3. House profiles (legislature.maine.gov/house/house/MemberProfiles/Details/<n>) for the 'seat' rows: Theriault 1453
--      District 1 "House: 131, 133"; Landry 1374 District 75 "House: 129, 130, 131, 133"; Ray 3114 District 40
--      "House: 132, 133"; Schmersal-Burgess 1483 District 77 "House: 131, 132, 133"; Harriman 3141 District 94
--      "House: 132, 133". Each sat in that district in each session LegiScan lists them (the districts are those of the
--      2022 redistricting, in force from the 131st). The earlier holders LegiScan lists at two of these seats are other
--      people with their own ids: HD-040 2013 Stanley Zeigler 18212, HD-094 2013 Kristen Cloutier 21195.
--   4. No id below is on any other politician, and none of the eight holds another LegiScan id (gate).
--
-- WHAT THIS DOES: inserts 6 'legiscan' rows (3 'seat', 3 'manual') and upgrades the 2 'name' rows to 'seat'.
-- OLD VALUES of the two upgraded rows (UPDATE overwrites match_method, source, verified_at):
--   64a22915-bdc8-49f2-93f2-4eb55bafbe3e  b08821e4 (Schmersal-Burgess)  23280  name  2026-10-08T12:29:42.065Z  'legiscan-state-people'
--   9792724d-f7a0-45e4-a68c-164a29a0dea7  9664affa (Harriman)           26634  name  2026-10-08T12:29:49.476Z  'legiscan-state-people'
-- 🔴 Harold "Trey" Stewart's row (18206, id_crosswalk, ae0ff73a) is NOT touched: the seat rule refuses him on the
-- nickname, but the link is right (task 57). The gate asserts it is unchanged.
-- Idempotent: a re-run writes 0 rows and the gates pass.
-- After apply: openstates-merge.ts --add-only for ME 131 and 132 (the six newly linked), --control for the two whose
-- LegiScan rows the merge already kept.
-- Reversible: delete the 6 inserted rows, restore the 2 old values above, delete the add-only rows by politician_id.

BEGIN;

CREATE TEMP TABLE ca0756_rows (politician_id uuid, legiscan_id text, match_method text, last_name text,
                               legiscan_name text, legiscan_seat text, page text) ON COMMIT DROP;
INSERT INTO ca0756_rows VALUES
  ('8d66667b-aa90-43b0-95e6-74a17aa43271', '23287', 'seat',   'Theriault',         'Austin Theriault',        'HD-001 (2013)',        'house/house/MemberProfiles/Details/1453'),
  ('a49b7aee-f0d5-4211-811d-129ed685f22b', '21221', 'seat',   'Landry',            'Scott Landry',            'HD-075 (2013)',        'house/house/MemberProfiles/Details/1374'),
  ('bf3d8a5d-f5a6-4bfa-b144-513898d12ed5', '25955', 'seat',   'Ray',               'D. Ray',                  'HD-040 (2181)',        'house/house/MemberProfiles/Details/3114'),
  ('b08821e4-7a92-498c-97f2-13138777e8ae', '23280', 'seat',   'Schmersal-Burgess', 'Tammy Schmersal-Burgess', 'HD-077 (2013 + 2181)', 'house/house/MemberProfiles/Details/1483'),
  ('9664affa-96b6-461f-976e-6cdf077cbf11', '26634', 'seat',   'Harriman',          'Scott Harriman',          'HD-094 (2181)',        'house/house/MemberProfiles/Details/3141'),
  ('993299cd-a7b5-4246-a8f2-57e6eb7df1b9', '21205', 'manual', 'Faulkingham',       'William Faulkingham',     'HD-012 (2013 + 2181)', 'District6'),
  ('ff20c338-594f-4f9b-b667-08c29dc735b8', '22240', 'manual', 'Curry',             'Glenn Curry',             'SD-011 (2013 + 2181)', 'District11'),
  ('f7303b7d-0e06-4037-b9a4-9c7d12f37d6e', '14717', 'manual', 'Gattine',           'Andrew Gattine',          'HD-126 (2013 + 2181)', 'house/house/MemberProfiles/Details/68');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0756_rows;
  IF v_n <> 8 THEN RAISE EXCEPTION 'CA_0756 PRE: % rows staged, expected 8', v_n; END IF;

  -- Each uuid is the named person, and holds a trusted Open States id (the base the add-only merge writes beside).
  SELECT string_agg(r.politician_id || ' ' || r.last_name, ', ') INTO v_bad
    FROM ca0756_rows r LEFT JOIN essentials.politicians p ON p.id = r.politician_id
   WHERE p.id IS NULL OR p.last_name IS DISTINCT FROM r.last_name
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.politician_id = r.politician_id
                      AND m.id_type = 'openstates' AND m.match_method IN ('seat', 'id_crosswalk', 'manual'));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0756 PRE: uuid is not the named person with a trusted Open States id: %', v_bad; END IF;

  -- Each sits in a Maine legislative seat now (all eight are returning members).
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca0756_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och JOIN essentials.offices o ON o.id = och.office_id
                       JOIN essentials.districts d ON d.id = o.district_id
                      WHERE och.politician_id = r.politician_id AND d.district_type IN ('STATE_UPPER', 'STATE_LOWER')
                        AND upper(d.state) IN ('ME', '23'));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0756 PRE: not seated in the Maine Legislature: %', v_bad; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0756_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0756 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca0756_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0756 PRE: politician already holds another LegiScan id: %', v_bad; END IF;
END $$;

UPDATE essentials.legislative_politician_id_map m
   SET match_method = 'seat', verified_at = now(),
       source = 'seat rule (pairLegiscanPerson) on LegiScan ME 2013 + 2181 people files: ' || r.legiscan_name || ' ' ||
                r.legiscan_seat || '; legislature.maine.gov/' || r.page || ' (read 2026-12-18) gives the same district ' ||
                'in that session (CA_0756; was a name row)'
  FROM ca0756_rows r
 WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
   AND m.match_method = 'name';

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       CASE r.match_method
         WHEN 'seat' THEN 'seat rule (pairLegiscanPerson) on LegiScan ME 2013 + 2181 people files: '
         ELSE 'by hand (the seat rule refuses the given name only) on LegiScan ME 2013 + 2181 people files: ' END
       || r.legiscan_name || ' ' || r.legiscan_seat || '; legislature.maine.gov/' || r.page
       || ' (read 2026-12-18) gives the same chamber and district for that session (CA_0756)',
       r.match_method
  FROM ca0756_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca0756_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = r.match_method);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0756 POST: not exactly one trusted row on the right person for: %', v_bad; END IF;

  -- Stewart's link is untouched.
  IF NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                  WHERE m.id = 'ae0ff73a-f69e-4fae-8ae4-8b0e66b1124a' AND m.id_type = 'legiscan' AND m.id_value = '18206'
                    AND m.politician_id = '9a76f4d8-61d0-4a4b-a5d2-cff71b608f05' AND m.match_method = 'id_crosswalk')
     OR (SELECT count(*) FROM essentials.legislative_politician_id_map m
          WHERE m.id_type = 'legiscan' AND m.id_value = '18206') <> 1 THEN
    RAISE EXCEPTION 'CA_0756 POST: Harold "Trey" Stewart''s LegiScan link 18206 changed';
  END IF;
  RAISE NOTICE 'CA_0756 OK: 8 Maine legislators hold a trusted LegiScan id (5 seat, 3 manual); Stewart unchanged';
END $$;

COMMIT;
