-- CA_0758: two Arizona legislators carry the other name their vote records print, in essentials.politicians.alternate_names:
--   Rep. Rachel Keshel  <- "Rachel Jones"   (House, 2023-2024; her earlier surname)
--   Sen. J.D. Mesnard   <- "Javan Mesnard"  (the member list in the LegiScan datasets)
--
-- Why. Each voted for a 2023 ranked-choice ban (HB2552, SB1265). The verifier matches a member to the person's full name or
-- an alternate name, so both were held out of the Season 3 draft although the vote and the member id were certain.
--
-- Evidence (saved pages and files read 2026-12-22):
--   apps.azleg.gov floor vote on HB2552, 2023-03-01: "Rachel Jones", Yea. House District 17 in the 56th Legislature is Rachel
--   Jones and in the 57th Rachel Keshel, one LegiScan member id for both (24239), already linked to 6a1417b8-...
--   apps.azleg.gov floor vote on SB1265, 2023-02-28: "J.D. Mesnard", Yea. The 2023 member list names the Senate District 13
--   member "Javan Mesnard", LegiScan member id 10696, already linked to 09ae25a4-...
--   No politician row is named "Rachel Jones" or "Javan Mesnard" (read 2026-12-22).
--
-- Values overwritten. Read from production 2026-12-22:
--   6a1417b8-cdcd-43f2-a63d-533beaefc563  Rachel Keshel  alternate_names = '{}'
--   09ae25a4-9244-455a-960a-b95223bb52d8  J.D. Mesnard   alternate_names = '{}'
-- To undo: set alternate_names back to '{}' on these two ids.
--
-- A name is added, never replaced: a second run changes nothing. No Season data, seat, term or stance is touched.

BEGIN;

UPDATE essentials.politicians p
   SET alternate_names = array_append(coalesce(p.alternate_names, '{}'), 'Rachel Jones')
 WHERE p.id = '6a1417b8-cdcd-43f2-a63d-533beaefc563'
   AND p.full_name = 'Rachel Keshel'
   AND NOT (coalesce(p.alternate_names, '{}') @> ARRAY['Rachel Jones']);

UPDATE essentials.politicians p
   SET alternate_names = array_append(coalesce(p.alternate_names, '{}'), 'Javan Mesnard')
 WHERE p.id = '09ae25a4-9244-455a-960a-b95223bb52d8'
   AND p.full_name = 'J.D. Mesnard'
   AND NOT (coalesce(p.alternate_names, '{}') @> ARRAY['Javan Mesnard']);

DO $$
DECLARE
  ok integer;
BEGIN
  SELECT count(*) INTO ok
    FROM essentials.politicians p
   WHERE (p.id = '6a1417b8-cdcd-43f2-a63d-533beaefc563' AND p.full_name = 'Rachel Keshel' AND p.alternate_names @> ARRAY['Rachel Jones'])
      OR (p.id = '09ae25a4-9244-455a-960a-b95223bb52d8' AND p.full_name = 'J.D. Mesnard' AND p.alternate_names @> ARRAY['Javan Mesnard']);
  IF ok <> 2 THEN
    RAISE EXCEPTION 'CA_0758: expected both legislators to carry their other name, found %', ok;
  END IF;
END $$;

COMMIT;
