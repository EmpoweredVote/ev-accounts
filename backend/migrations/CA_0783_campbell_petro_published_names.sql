-- CA_0783: two politicians carry the name official records and their own campaigns print for them, in
-- essentials.politicians.alternate_names:
--   Andrea Joy Campbell (Massachusetts Attorney General)        <- "Andrea Campbell"
--   Victoria Petro-Eschler (Salt Lake City Council, District 1) <- "Victoria Petro"
--
-- Why. The stance verifier matches a printed name to the person's full name, an alternate name, or the surname.
-- "campbell" is on its common-surname list, so a page that prints "Andrea Campbell" does not match, and the council's
-- minutes since 2023 print "Victoria Petro", which holds no "petro-eschler" (data error DE-66).
--
-- Evidence, read 2026-12-22:
--   Campbell: their own 2021 Boston mayoral questionnaire is headed "Andrea Campbell", website andreacampbell.org
--     (progressivemass.com, 2021-Boston-Mayoral-Candidate-Questionnai_AC.pdf); CommonWealth Beacon names
--     "Andrea Campbell (now state attorney general)" as that candidate.
--   Petro: Salt Lake City Council minutes of January 2022 list "Victoria Petro-Eschler" among the seven members
--     (utah.gov/pmn/files/814983.pdf); the minutes of 2023-03-07 and 2024-12-10 list "Victoria Petro" (1001065.pdf,
--     1228377.pdf), and the council's 2023 agenda gives them District 1 (950497.pdf).
--   One other row holds one of these names: 7fa1fd18-c121-49e1-912a-67889f574f13 "Victoria Petro", inactive, from the
--     Salt Lake City scrape (data_source ut-city-salt_lake_city), with no term and no race. It is a leftover duplicate
--     of the same council member, not a namesake; it is logged for cleanup and not touched here.
--
-- Values overwritten. Read from production 2026-12-22:
--   602f147a-90bc-4083-aeab-1d0becf088e9  Andrea Joy Campbell     alternate_names = '{}'
--   cbd6c67a-27dc-4b07-87de-4e06811443a1  Victoria Petro-Eschler  alternate_names = '{}'
-- To undo: set alternate_names back to '{}' on these two ids.
--
-- A name is added, never replaced: a second run changes nothing. No Season data, seat, term or stance is touched.

BEGIN;

UPDATE essentials.politicians p
   SET alternate_names = array_append(coalesce(p.alternate_names, '{}'), 'Andrea Campbell')
 WHERE p.id = '602f147a-90bc-4083-aeab-1d0becf088e9'
   AND p.full_name = 'Andrea Joy Campbell'
   AND NOT (coalesce(p.alternate_names, '{}') @> ARRAY['Andrea Campbell']);

UPDATE essentials.politicians p
   SET alternate_names = array_append(coalesce(p.alternate_names, '{}'), 'Victoria Petro')
 WHERE p.id = 'cbd6c67a-27dc-4b07-87de-4e06811443a1'
   AND p.full_name = 'Victoria Petro-Eschler'
   AND NOT (coalesce(p.alternate_names, '{}') @> ARRAY['Victoria Petro']);

DO $$
DECLARE
  ok integer;
  others integer;
BEGIN
  SELECT count(*) INTO ok
    FROM essentials.politicians p
   WHERE (p.id = '602f147a-90bc-4083-aeab-1d0becf088e9' AND p.full_name = 'Andrea Joy Campbell'
          AND p.alternate_names @> ARRAY['Andrea Campbell'])
      OR (p.id = 'cbd6c67a-27dc-4b07-87de-4e06811443a1' AND p.full_name = 'Victoria Petro-Eschler'
          AND p.alternate_names @> ARRAY['Victoria Petro']);
  IF ok <> 2 THEN
    RAISE EXCEPTION 'CA_0783: expected both people to carry the published name, found %', ok;
  END IF;
  SELECT count(*) INTO others
    FROM essentials.politicians p
   WHERE p.full_name IN ('Andrea Campbell', 'Victoria Petro')
     AND p.id <> '7fa1fd18-c121-49e1-912a-67889f574f13';
  IF others <> 0 THEN
    RAISE EXCEPTION 'CA_0783: % other row(s) already hold one of these names; check for a namesake first', others;
  END IF;
  RAISE NOTICE 'CA_0783: Andrea Joy Campbell carries "Andrea Campbell"; Victoria Petro-Eschler carries "Victoria Petro"';
END $$;

COMMIT;
