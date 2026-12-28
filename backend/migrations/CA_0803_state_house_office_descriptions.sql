-- CA_0803 — Office descriptions for the state house titles that had none.
--
-- A profile looks its description up by office title and district type. 'State Representative' had a row for STATE_LOWER;
-- 'Representative' (22 states), 'Delegate' (MD, VA), 'Assemblymember' (NV), Idaho's two seat titles, Washington's two position
-- titles, Wisconsin's title and Maine's tribal seats did not, so about 2,800 seats showed no description.
--
-- TEXT: the existing 'State Representative' description, reworded only to fit the title.
--   Tribal Representative: the Maine House roster lists these members as "Non-Voting Tribal Member"
--   (legislature.maine.gov/house/MemberProfiles, read 2026-12-28).
-- Massachusetts titles name the district ("Representative, 11th Bristol District") and are not covered here.
-- @profile-decision: no-newcomer — adds description text only
-- ROLLBACK: DELETE FROM essentials.position_descriptions WHERE source = 'manual (CA_0803)';

BEGIN;

INSERT INTO essentials.position_descriptions (normalized_position_name, district_type, description, source)
SELECT v.title, 'STATE_LOWER', v.txt, 'manual (CA_0803)'
  FROM (
    SELECT t.title, t.plural || ' are members of the lower chamber of the state legislature. They are responsible for voting on: bills related to public policy matters, levels for state spending, raises or decreases in taxes, and whether to uphold or override gubernatorial vetoes.' AS txt
      FROM (VALUES
        ('Representative', 'Representatives'),
        ('Representative, Seat A', 'Representatives'),
        ('Representative, Seat B', 'Representatives'),
        ('State Representative (Position 1)', 'State Representatives'),
        ('State Representative (Position 2)', 'State Representatives'),
        ('Representative to the Assembly', 'Representatives to the Assembly'),
        ('Delegate', 'Delegates'),
        ('Assemblymember', 'Assemblymembers')) t(title, plural)
    UNION ALL
    SELECT 'Tribal Representative', 'Tribal Representatives sit in the Maine House of Representatives on behalf of a tribal nation. They are non-voting members of the House.'
  ) v
 WHERE NOT EXISTS (SELECT 1 FROM essentials.position_descriptions x WHERE x.normalized_position_name = v.title AND x.district_type = 'STATE_LOWER');

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.position_descriptions WHERE source = 'manual (CA_0803)' AND district_type = 'STATE_LOWER' AND description <> '';
  IF n <> 9 THEN RAISE EXCEPTION 'CA_0803 V1: % descriptions, expected 9', n; END IF;
  -- The page joins on (title, district type): a second row for one title would show the person twice.
  SELECT count(*) INTO n FROM (SELECT 1 FROM essentials.position_descriptions WHERE district_type = 'STATE_LOWER' GROUP BY normalized_position_name HAVING count(*) > 1) d;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0803 V2: % state house titles have two descriptions', n; END IF;
  RAISE NOTICE 'CA_0803: 9 descriptions added';
END $$;

COMMIT;
