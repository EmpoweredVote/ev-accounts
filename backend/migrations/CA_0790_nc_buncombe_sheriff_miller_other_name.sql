-- CA_0790: Sheriff Quentin E. Miller (Buncombe County, NC) carries the spelling the sources print, "Quentin Miller", in
-- essentials.politicians.alternate_names.
--
-- Why. The verifier matches a page to the person's full name or an alternate name. The page with the sheriff's gun-policy
-- statement writes "Quentin Miller", so the result was held out of the Season 3 draft (data error DE-194).
--
-- Checked on production 2026-12-24: this is the only politician row with the last name Miller and "Quentin" in its name.
--
-- Values overwritten. Read from production 2026-12-24:
--   22d149c9-9f77-44e9-8faa-328eb909c868  Quentin E. Miller  alternate_names = '{}'
-- To undo: set alternate_names back to '{}' on this id.
--
-- A name is added, never replaced: a second run changes nothing. No Season data, seat, term or stance is touched.

BEGIN;

UPDATE essentials.politicians p
   SET alternate_names = array_append(coalesce(p.alternate_names, '{}'), 'Quentin Miller')
 WHERE p.id = '22d149c9-9f77-44e9-8faa-328eb909c868'
   AND p.full_name = 'Quentin E. Miller'
   AND NOT (coalesce(p.alternate_names, '{}') @> ARRAY['Quentin Miller']);

DO $$
DECLARE
  ok integer;
BEGIN
  SELECT count(*) INTO ok
    FROM essentials.politicians p
   WHERE p.id = '22d149c9-9f77-44e9-8faa-328eb909c868'
     AND p.full_name = 'Quentin E. Miller'
     AND p.alternate_names @> ARRAY['Quentin Miller'];
  IF ok <> 1 THEN
    RAISE EXCEPTION 'CA_0790: expected the sheriff to carry the other name, found %', ok;
  END IF;
END $$;

COMMIT;
