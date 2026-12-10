-- CA_0643_nc_former_legislators_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history disk-gaps run, W6 NC).
-- APPLIED to prod 2026-12-08 under Chris's blanket permission for the disk-gaps run (apply-migration-file.mjs; 6 inserted,
-- 1 upgraded). Then the NC supplement from disk (PR #2051): the session totals rose by 10,747 member votes with these ids over the six sessions
-- (dry run before 130,851 votes, after 141,598).
--
-- =============================================================================
-- CA_0643: LegiScan person ids for seven former North Carolina legislators who now hold an office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5). The NC LegiScan supplement from disk (2017-2022 and the 2018 extra
-- sessions, ADR 0010 § 3a "LegiScan supplement from disk") attaches votes only through trusted `legiscan` id-map rows.
-- CA_0635 gave each of these seven a manual Open States id from their office's own page. Here the LegiScan person of the
-- SAME SEAT is added: never by name alone. Each LegiScan record (people files in the datasets on disk NC-1421, NC-1645,
-- NC-1814, NC-1603/1606/1609; no LegiScan query) names the chamber and district of the Open States record CA_0635 cites;
-- the office pages are the copies CA_0635 saved (sha256 in .planning/research/bill-history/4-nc/pages/sha256.txt).
--
--   Tim Moore (e27f0fc2, U.S. Representative NC-14) <- LegiScan 2111 "Timothy Moore" (nickname Tim), Rep HD-111 = Open
--     States House 111 (CA_0635). https://timmoore.house.gov/about ("Speaker of the North Carolina House"). 3,189 votes (dry run).
--   Valerie P. Foushee (248c67f9, U.S. Representative NC-4) <- LegiScan 14616 "Valerie Jean Foushee", Sen SD-023 = Open
--     States Senate 23. https://foushee.house.gov/about ("State Senator for North Carolina's 23rd District"). 2,430 votes.
--   Jeff Jackson (8e0122c2, Attorney General) <- LegiScan 16249 "Jeffrey Jackson" (nickname Jeff), Sen SD-037 = Open States
--     Senate 37. https://ncdoj.gov/about-ncdoj/the-attorney-general/ ("In both the North Carolina General Assembly ...").
--     2,430 votes.
--   Don Davis (f38f8dde, U.S. Representative NC-1) <- LegiScan 2165 "Donald Davis" (Donald G., nickname Don), Sen SD-005 =
--     Open States Senate 5. https://dondavis.house.gov/about ("elected to the North Carolina State Senate"). 2,430 votes.
--   Chuck Edwards (f7763de5, U.S. Representative NC-11) <- LegiScan 18062 "Charles Edwards" (nickname Chuck), Sen SD-048 =
--     Open States Senate 48. https://edwards.house.gov/about ("three terms in the North Carolina Senate"). 2,430 votes.
--   Gregory F. Murphy (6c2a7eee, U.S. Representative NC-3) <- LegiScan 17875 "Gregory Murphy" (Gregory F.), Rep HD-009 =
--     Open States House 9. https://murphy.house.gov/bio ("North Carolina House of Representatives ... from 2015 to 2019").
--     2,172 votes.
--   Rachel Hunt (f46a2bfc, Lieutenant Governor) <- LegiScan 20517 "Rachel Hunt" (Rachel H.), Rep HD-103 = Open States House
--     103. https://ltgov.nc.gov/about/about-rachel-hunt ("served in the state legislature"). 1,826 votes. She already holds
--     an untrusted `name` row for 20517 (source legiscan-state-people); it is upgraded to manual here.
--   Read 2026-12-08: none of 2111, 14616, 16249, 2165, 18062, 17875 is held by anyone; none of the seven holds another
--   `legiscan` row; 20517 is held only by Hunt's own name row.
--
-- WHAT THIS DOES: inserts 6 rows (id_type 'legiscan', match_method 'manual') and upgrades 1 (Hunt).
-- OLD VALUES of the upgraded row (essentials.legislative_politician_id_map id 27ec4ce4-0402-4d57-a6a1-0a7de5f89a88,
--   politician f46a2bfc-628f-4991-9522-e8b75889cc6f Rachel Hunt, legiscan 20517): match_method 'name',
--   source 'legiscan-state-people', verified_at 2026-10-08T12:09:25.260Z.
-- Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan'
--     AND id_value IN ('2111', '14616', '16249', '2165', '18062', '17875') AND source LIKE '%(CA_0643)';
--   UPDATE essentials.legislative_politician_id_map SET match_method = 'name', source = 'legiscan-state-people',
--     verified_at = '2026-10-08T12:09:25.260Z' WHERE id = '27ec4ce4-0402-4d57-a6a1-0a7de5f89a88';
--   (and delete the supplement's votes for these people through the apply files' rollback ids, if wanted)
--   Idempotent: a re-run inserts 0, updates 0, and the gate passes.
-- GATE: PRE — each politician exists with the expected name and holds the CA_0635 Open States row; each new LegiScan id is
--   held by no one (or by this file on a re-run); Hunt's row is the recorded one (name, or manual from this file).
--   POST — exactly one legiscan row per id, on the right person, manual; exactly 7 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0643_nc_former_legislators_legiscan_ids.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca_0643_rows (politician_id uuid, legiscan_id text, name_like text, page text) ON COMMIT DROP;
INSERT INTO ca_0643_rows VALUES
  ('e27f0fc2-ef98-4592-ae87-f6320f2b847e', '2111',  '%Moore%',   'Rep HD-111 = Open States House 111 (CA_0635); https://timmoore.house.gov/about'),
  ('248c67f9-b8bf-4627-b358-a0f49b47abe7', '14616', '%Foushee%', 'Sen SD-023 = Open States Senate 23 (CA_0635); https://foushee.house.gov/about'),
  ('8e0122c2-8bcb-4114-87e6-faa72d5d5125', '16249', '%Jackson%', 'Sen SD-037 = Open States Senate 37 (CA_0635); https://ncdoj.gov/about-ncdoj/the-attorney-general/'),
  ('f38f8dde-2073-4a22-a577-2a96ea9c15c3', '2165',  '%Davis%',   'Sen SD-005 = Open States Senate 5 (CA_0635); https://dondavis.house.gov/about'),
  ('f7763de5-8cb1-439b-9176-2c16070c01df', '18062', '%Edwards%', 'Sen SD-048 = Open States Senate 48 (CA_0635); https://edwards.house.gov/about'),
  ('6c2a7eee-dd04-4844-801d-5acddc4facba', '17875', '%Murphy%',  'Rep HD-009 = Open States House 9 (CA_0635); https://murphy.house.gov/bio'),
  ('f46a2bfc-628f-4991-9522-e8b75889cc6f', '20517', '%Hunt%',    'Rep HD-103 = Open States House 103 (CA_0635); https://ltgov.nc.gov/about/about-rachel-hunt');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT string_agg(r.legiscan_id || ' ' || coalesce(p.full_name, 'missing'), '; ') INTO v_bad
    FROM ca_0643_rows r LEFT JOIN essentials.politicians p ON p.id = r.politician_id
   WHERE p.id IS NULL OR p.full_name NOT LIKE r.name_like;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0643 PRE: politician not the expected person: %', v_bad; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map m JOIN ca_0643_rows r ON r.politician_id = m.politician_id
   WHERE m.id_type = 'openstates' AND m.match_method = 'manual' AND m.source LIKE '%(CA_0635)%';
  IF v_n <> 7 THEN RAISE EXCEPTION 'CA_0643 PRE: % of the 7 CA_0635 Open States rows present', v_n; END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'legiscan'
     AND (m.id_value IN (SELECT legiscan_id FROM ca_0643_rows) OR m.politician_id IN (SELECT politician_id FROM ca_0643_rows))
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0643)')
     AND NOT (m.id = '27ec4ce4-0402-4d57-a6a1-0a7de5f89a88' AND m.id_value = '20517'
              AND m.politician_id = 'f46a2bfc-628f-4991-9522-e8b75889cc6f' AND m.match_method = 'name');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0643 PRE: LegiScan id or person already mapped: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT r.politician_id, 'legiscan', r.legiscan_id, 'manual',
       'manual: NC LegiScan person ' || r.legiscan_id || ' (' || r.page || '), same seat in the 2017-2022 datasets on disk, checked '
       || '2026-12-08; bill-history disk-gaps W6 (CA_0643)',
       now()
  FROM ca_0643_rows r
 WHERE r.legiscan_id <> '20517'
ON CONFLICT (id_type, id_value) DO NOTHING;

UPDATE essentials.legislative_politician_id_map m
   SET match_method = 'manual', verified_at = now(),
       source = 'manual: NC LegiScan person 20517 (' || r.page || '), same seat in the 2019-2022 datasets on disk, checked '
             || '2026-12-08; upgraded from name; bill-history disk-gaps W6 (CA_0643)'
  FROM ca_0643_rows r
 WHERE m.id = '27ec4ce4-0402-4d57-a6a1-0a7de5f89a88' AND r.legiscan_id = '20517' AND m.match_method = 'name';

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0643_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
                        AND m.match_method = 'manual');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0643 POST: not exactly one manual row on the right person for: %', v_bad; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0643)';
  IF v_n <> 7 THEN RAISE EXCEPTION 'CA_0643 POST: % map rows carry the CA_0643 tag, expected 7', v_n; END IF;
  RAISE NOTICE 'CA_0643 OK: 7 NC former legislators hold their LegiScan ids (manual)';
END $$;

COMMIT;
