-- CA_0822: three sitting state legislators carry, in essentials.politicians.alternate_names, the name the
-- vote record prints for them:
--   Del. Ellen H. McLaughlin (VA HD-36)     <- "Ellen Campbell"
--   Sen. Emily M. Jordan (VA SD-17)         <- "Emily Brewer"         (House of Delegates, 2018-2024)
--   Sen. Billy Bob Faulkingham (ME SD-6)    <- "William Faulkingham"
--
-- Why. The Stage 5 tools match a printed name to the person's full name or an alternate name, so these three had
-- votes on file and no line for them (DE-133). Chris Andrews approved adding the names on 2026-12-28.
--
-- Evidence that each is one person (rows in essentials.legislative_politician_id_map, read 2026-12-28):
--   McLaughlin   legiscan 24376 (Rep HD-036 in the 2023 session), matched on the seat and the Open States id, CA_0531.
--   Jordan       legiscan 19473, Emily M. Brewer: Senate of Virginia member S116, House 2018-2024, Senate SD-17 from
--                2024, married Andrew Jordan; LIS credits SR127 and SJ168 (2026) to Emily M. Jordan. CA_0570.
--   Faulkingham  legiscan 21205, William Faulkingham HD-012; legislature.maine.gov/District6 gives the same chamber
--                and district for that session. CA_0756.
--   No other politician row is named "Ellen ... Campbell", "Emily ... Brewer" or "William ... Faulkingham" (read 2026-12-28).
--
-- Values overwritten, read from production 2026-12-28:
--   94a1f084-689c-4774-8d36-fff2212af94d  Ellen H. McLaughlin    alternate_names = '{}'
--   a6774628-e5fd-423e-822a-32c2d59f09af  Emily M. Jordan        alternate_names = '{}'
--   993299cd-a7b5-4246-a8f2-57e6eb7df1b9  Billy Bob Faulkingham  alternate_names = '{}'
-- To undo: set alternate_names back to '{}' on these three ids.
--
-- A name is added, never replaced: a second run changes nothing. No seat, term, stance or season data is touched.

BEGIN;

UPDATE essentials.politicians p
   SET alternate_names = array_append(coalesce(p.alternate_names, '{}'), v.other_name)
  FROM (VALUES
    ('94a1f084-689c-4774-8d36-fff2212af94d'::uuid, 'Ellen H. McLaughlin',   'Ellen Campbell'),
    ('a6774628-e5fd-423e-822a-32c2d59f09af'::uuid, 'Emily M. Jordan',       'Emily Brewer'),
    ('993299cd-a7b5-4246-a8f2-57e6eb7df1b9'::uuid, 'Billy Bob Faulkingham', 'William Faulkingham')
  ) AS v(id, full_name, other_name)
 WHERE p.id = v.id
   AND p.full_name = v.full_name                        -- the id still names the person this was written for
   AND NOT (coalesce(p.alternate_names, '{}') @> ARRAY[v.other_name]);

DO $$
DECLARE
  ok integer;
BEGIN
  SELECT count(*) INTO ok
    FROM essentials.politicians p
   WHERE (p.id = '94a1f084-689c-4774-8d36-fff2212af94d' AND p.full_name = 'Ellen H. McLaughlin'
          AND p.alternate_names @> ARRAY['Ellen Campbell'])
      OR (p.id = 'a6774628-e5fd-423e-822a-32c2d59f09af' AND p.full_name = 'Emily M. Jordan'
          AND p.alternate_names @> ARRAY['Emily Brewer'])
      OR (p.id = '993299cd-a7b5-4246-a8f2-57e6eb7df1b9' AND p.full_name = 'Billy Bob Faulkingham'
          AND p.alternate_names @> ARRAY['William Faulkingham']);
  IF ok <> 3 THEN
    RAISE EXCEPTION 'CA_0822: expected all three people to carry the other name, found %', ok;
  END IF;
  RAISE NOTICE 'CA_0822: all three people carry the name their vote record prints';
END $$;

COMMIT;
