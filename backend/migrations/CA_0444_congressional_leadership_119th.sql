-- Migration CA_0444_congressional_leadership_119th: every current leadership role in Congress, both parties
--
-- WHY: essentials.legislative_leadership_roles held two federal rows, both on one side: Pete Aguilar and Ted W. Lieu,
--   the House Democratic Caucus Chair and Vice Chair (old EV-Backend importer, source 'congress-legislators'). There
--   was no Speaker, no President pro tempore, no floor leader or whip, and no Republican Conference officer. A record
--   page that shows one party's caucus officers and not the other's is uneven, which Empowered Vote does not allow.
--   CA_0443 named this gap and left it to a separate load. This is that load.
--
-- SOURCE: unitedstates/congress-legislators, `leadership_roles` in legislators-current.yaml (main branch, fetched
--   2026-11-29; last commit 2026-11-14). Its current roles (no `end`) were cross-checked one by one against:
--     Senate: https://www.senate.gov/senators/leadership.htm ("current leadership and officers for the 119th Congress")
--     House:  https://www.house.gov/leadership and https://clerk.house.gov/ (Leadership panel)
--   People are matched by bioguide id (essentials.politicians.bioguide_id). On 2026-11-29 each of the 26 ids below
--   resolved to exactly one active politician who holds a current House or Senate seat.
--
--   One disagreement, settled for the official pages: congress-legislators still lists Kevin Hern (H001082) as House
--   Republican Policy Committee Chair. house.gov, clerk.house.gov and republicanpolicy.house.gov all name Jay
--   Obernolte (O000019). The Republican Conference elected Obernolte on Wednesday 2026-04-15, after Hern left the
--   post to run for the Senate (Hern's release of that day, hern.house.gov DocumentID=4170; E&E News 2026-04-16,
--   "House Republicans tap Obernolte for policy role"). Hern's 2025-2026 term is not loaded: this migration loads
--   current roles only.
--
-- WHAT IS LOADED (25 new rows; the 2 existing rows are checked and left as they are):
--   role_kind 'chamber_office' (shown under its own title, which names no party; no public_title):
--     Speaker of the House, House Majority/Minority Leader and Whip, Assistant House Minority Leader,
--     President Pro Tempore of the Senate, Senate Majority/Minority Leader and Whip.
--     "Majority" and "minority" describe a party's standing in the chamber, not which party it is, and a voter needs
--     them to read the role. They pass CA_0443's CHECK and keep no public_title.
--     The Assistant House Minority Leader (Joe Neguse; house.gov: "Assists the Democratic Leader") is grouped with
--     the floor leadership, as congress-legislators titles it.
--   role_kind 'party_caucus' (official title kept in `title` for checking against the source; public_title shown):
--     conference/caucus chairs, vice chairs, secretaries and deputy secretaries, and each party's policy, steering,
--     communications and outreach committee officers.
--     Public titles follow CA_0443's pattern ("Chair of their party's House caucus"), with two choices:
--       - "caucus" is used for both parties. House and Senate Republicans call theirs a "Conference" and House
--         Democrats a "Caucus", so keeping the official word would name the party by another route.
--       - Bernie Sanders is an independent who sits with the Democratic caucus, so his title says "their caucus's"
--         rather than "their party's", which would be false.
--
-- LEFT OUT ON PURPOSE: the Senate page lists Tim Scott as "Republican Senatorial Committee Chair" (the NRSC). That is
--   a party campaign committee, which elects the party's candidates; it holds no office in the chamber. Neither source
--   lists its Democratic counterpart (DSCC), nor either House campaign committee (NRCC, DCCC). Loading one party's
--   campaign chair alone would recreate the unevenness this migration removes. If campaign committees are wanted,
--   load all four together.
--
-- OVERWRITTEN VALUES: none. Only INSERTs. The two existing federal rows (Aguilar c3cdedd2-..., Lieu 4365faa8-...)
--   and CA_0442's five local officer rows are not touched; the post-verify checks they are unchanged.
--
-- REFRESH: leadership changes each Congress, and sometimes within one (the Obernolte change above). This table has
--   no importer in ev-accounts, so nothing will update it by itself.
--   - The 120th Congress convenes 2027-01-03. Each party has already chosen (or is choosing) its leaders for it in
--     November-December 2026, and the Speaker and President pro tempore are elected on the floor that day.
--   - After 2027-01-03, a follow-up migration must (1) set is_current = false and end_date = '2027-01-03' on every
--     row this file loaded (match source LIKE '%CA_0444%' plus the two older 'congress-legislators' rows) and
--     (2) load the 120th Congress roles the same way: congress-legislators `leadership_roles`, cross-checked against
--     senate.gov/senators/leadership.htm, house.gov/leadership and clerk.house.gov, matched by bioguide id.
--   - Between Congresses, re-run that cross-check when a leader resigns, dies or leaves for another office.
--
-- Slot: CA_0444, reserved through the steward. Not applied by this commit. Idempotent: each row is inserted only if
--   the same politician does not already hold a current row with the same title.

BEGIN;

CREATE TEMP TABLE ca0444_roles (
  bioguide     text NOT NULL,
  expect_name  text NOT NULL,
  chamber      text NOT NULL,
  title        text NOT NULL,
  role_kind    text NOT NULL,
  public_title text,
  start_date   date NOT NULL,
  src          text NOT NULL
) ON COMMIT DROP;

INSERT INTO ca0444_roles VALUES
  -- House, chamber offices
  ('J000299', 'Mike Johnson',       'house',  'Speaker of the House',            'chamber_office', NULL, '2025-01-03', 'congress-legislators'),
  ('S001176', 'Steve Scalise',      'house',  'House Majority Leader',           'chamber_office', NULL, '2025-01-03', 'congress-legislators'),
  ('E000294', 'Tom Emmer',          'house',  'House Majority Whip',             'chamber_office', NULL, '2025-01-03', 'congress-legislators'),
  ('J000294', 'Hakeem S. Jeffries', 'house',  'House Minority Leader',           'chamber_office', NULL, '2025-01-03', 'congress-legislators'),
  ('C001101', 'Katherine Clark',    'house',  'House Minority Whip',             'chamber_office', NULL, '2025-01-03', 'congress-legislators'),
  ('N000191', 'Joe Neguse',         'house',  'Assistant House Minority Leader', 'chamber_office', NULL, '2025-01-03', 'congress-legislators'),
  -- House, party caucus offices
  ('M001136', 'Lisa C. McClain',    'house',  'House Republican Conference Chair',       'party_caucus',
     'Chair of their party''s House caucus',            '2025-01-03', 'congress-legislators'),
  ('O000019', 'Jay Obernolte',      'house',  'House Republican Policy Committee Chair', 'party_caucus',
     'Chair of their party''s House policy committee',  '2026-04-15', 'house.gov/leadership + clerk.house.gov'),
  -- Senate, chamber offices
  ('G000386', 'Chuck Grassley',     'senate', 'President Pro Tempore of the Senate', 'chamber_office', NULL, '2025-01-03', 'congress-legislators'),
  ('T000250', 'John Thune',         'senate', 'Senate Majority Leader',              'chamber_office', NULL, '2025-01-03', 'congress-legislators'),
  ('B001261', 'John Barrasso',      'senate', 'Senate Majority Whip',                'chamber_office', NULL, '2025-01-03', 'congress-legislators'),
  ('S000148', 'Chuck Schumer',      'senate', 'Senate Minority Leader',              'chamber_office', NULL, '2025-01-03', 'congress-legislators'),
  ('D000563', 'Richard Durbin',     'senate', 'Senate Minority Whip',                'chamber_office', NULL, '2025-01-03', 'congress-legislators'),
  -- Senate, party caucus offices
  ('C001095', 'Tom Cotton',             'senate', 'Senate Republican Conference Chair',       'party_caucus',
     'Chair of their party''s Senate caucus',                           '2025-01-03', 'congress-legislators'),
  ('L000575', 'James Lankford',         'senate', 'Senate Republican Conference Vice Chair',  'party_caucus',
     'Vice Chair of their party''s Senate caucus',                      '2025-01-03', 'congress-legislators'),
  ('C001047', 'Shelley Moore Capito',   'senate', 'Senate Republican Policy Committee Chair', 'party_caucus',
     'Chair of their party''s Senate policy committee',                 '2025-01-03', 'congress-legislators'),
  ('K000367', 'Amy Klobuchar',          'senate', 'Senate Democratic Steering Committee Chair', 'party_caucus',
     'Chair of their party''s Senate steering and policy committee',    '2025-01-03', 'congress-legislators'),
  ('B001288', 'Cory Booker',            'senate', 'Senate Democratic Strategic Communications Committee Chair', 'party_caucus',
     'Chair of their party''s Senate strategic communications committee', '2025-01-03', 'congress-legislators'),
  ('W000817', 'Elizabeth Warren',       'senate', 'Senate Democratic Conference Vice Chair',  'party_caucus',
     'Vice Chair of their party''s Senate caucus',                      '2025-01-03', 'congress-legislators'),
  ('W000805', 'Mark Warner',            'senate', 'Senate Democratic Conference Vice Chair',  'party_caucus',
     'Vice Chair of their party''s Senate caucus',                      '2025-01-03', 'congress-legislators'),
  ('S000033', 'Bernie Sanders',         'senate', 'Senate Democratic Outreach Chair',         'party_caucus',
     'Chair of their caucus''s Senate outreach committee',              '2025-01-03', 'congress-legislators'),
  ('C001113', 'Catherine Cortez Masto', 'senate', 'Senate Democratic Outreach Vice Chair',    'party_caucus',
     'Vice Chair of their party''s Senate outreach committee',          '2025-01-03', 'congress-legislators'),
  ('B001230', 'Tammy Baldwin',          'senate', 'Senate Democratic Conference Secretary',   'party_caucus',
     'Secretary of their party''s Senate caucus',                       '2025-01-03', 'congress-legislators'),
  ('S001194', 'Brian Schatz',           'senate', 'Senate Democratic Conference Deputy Secretary', 'party_caucus',
     'Deputy Secretary of their party''s Senate caucus',                '2025-01-03', 'congress-legislators'),
  ('M001169', 'Christopher Murphy',     'senate', 'Senate Democratic Conference Deputy Secretary', 'party_caucus',
     'Deputy Secretary of their party''s Senate caucus',                '2025-01-03', 'congress-legislators');

-- Pre-gate: every bioguide id resolves to exactly one politician, with the expected name, holding a current seat in
-- the role's chamber. A wrong or duplicated id stops the file before anything is written.
DO $$
DECLARE
  bad text;
BEGIN
  SELECT string_agg(r.bioguide || ' (' || r.expect_name || '): ' || coalesce(m.n::text, '0') || ' match(es), name '
                    || coalesce(m.full_name, '-') || ', seated ' || coalesce(m.seated::text, 'false'), '; ')
    INTO bad
    FROM ca0444_roles r
    LEFT JOIN LATERAL (
      SELECT count(*) AS n, min(p.full_name) AS full_name,
             bool_and(EXISTS (
               SELECT 1 FROM essentials.office_current_holder och
                 JOIN essentials.offices o ON o.id = och.office_id
                 JOIN essentials.chambers c ON c.id = o.chamber_id
                WHERE och.politician_id = p.id
                  AND c.name = CASE r.chamber WHEN 'house' THEN 'U.S. House of Representatives' ELSE 'U.S. Senate' END
             )) AS seated
        FROM essentials.politicians p
       WHERE p.bioguide_id = r.bioguide
    ) m ON true
   WHERE m.n IS DISTINCT FROM 1 OR m.full_name IS DISTINCT FROM r.expect_name OR m.seated IS NOT TRUE;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CA_0444: bioguide ids do not resolve cleanly: %', bad;
  END IF;
END $$;

INSERT INTO essentials.legislative_leadership_roles
  (politician_id, chamber, title, role_kind, public_title, start_date, end_date, is_current, source)
SELECT p.id, r.chamber, r.title, r.role_kind, r.public_title, r.start_date::timestamp AT TIME ZONE 'UTC', NULL, true,
       r.src || ' | CA_0444'
  FROM ca0444_roles r
  JOIN essentials.politicians p ON p.bioguide_id = r.bioguide
 WHERE NOT EXISTS (
   SELECT 1 FROM essentials.legislative_leadership_roles l
    WHERE l.politician_id = p.id AND l.title = r.title AND l.is_current
 );

-- Post-verify.
DO $$
DECLARE
  n_house int; n_senate int; n_ours int; n_local int; bad text;
BEGIN
  -- 1. Exactly the 25 rows of this file exist, once each.
  SELECT count(*) INTO n_ours FROM essentials.legislative_leadership_roles WHERE source LIKE '%| CA_0444';
  IF n_ours <> 25 THEN
    RAISE EXCEPTION 'CA_0444: expected 25 rows from this file, found %', n_ours;
  END IF;

  -- 2. Per-chamber counts of current federal rows: House 6 chamber + 2 caucus here + Aguilar + Lieu = 10;
  --    Senate 5 chamber + 12 caucus = 17.
  SELECT count(*) FILTER (WHERE chamber = 'house'), count(*) FILTER (WHERE chamber = 'senate')
    INTO n_house, n_senate
    FROM essentials.legislative_leadership_roles WHERE is_current;
  IF n_house <> 10 OR n_senate <> 17 THEN
    RAISE EXCEPTION 'CA_0444: expected 10 current House and 17 current Senate rows, found % and %', n_house, n_senate;
  END IF;

  -- 3. Names: each current federal row is held by the person this file (or CA_0443's audit) says holds it.
  --    Compares the discriminating field, not a count: a swapped holder fails here with every count still right.
  --    It also covers "one holder per chamber office": the roster names one person per office, so a second
  --    holder is an 'unexpected' row here. A separate gate for that could never fire first (measured, see PR).
  WITH expected(chamber, title, full_name) AS (VALUES
    ('house',  'Speaker of the House',                       'Mike Johnson'),
    ('house',  'House Majority Leader',                      'Steve Scalise'),
    ('house',  'House Majority Whip',                        'Tom Emmer'),
    ('house',  'House Minority Leader',                      'Hakeem S. Jeffries'),
    ('house',  'House Minority Whip',                        'Katherine Clark'),
    ('house',  'Assistant House Minority Leader',            'Joe Neguse'),
    ('house',  'House Republican Conference Chair',          'Lisa C. McClain'),
    ('house',  'House Republican Policy Committee Chair',    'Jay Obernolte'),
    ('house',  'House Democratic Caucus Chair',              'Pete Aguilar'),
    ('house',  'House Democratic Caucus Vice Chair',         'Ted W. Lieu'),
    ('senate', 'President Pro Tempore of the Senate',        'Chuck Grassley'),
    ('senate', 'Senate Majority Leader',                     'John Thune'),
    ('senate', 'Senate Majority Whip',                       'John Barrasso'),
    ('senate', 'Senate Minority Leader',                     'Chuck Schumer'),
    ('senate', 'Senate Minority Whip',                       'Richard Durbin'),
    ('senate', 'Senate Republican Conference Chair',         'Tom Cotton'),
    ('senate', 'Senate Republican Conference Vice Chair',    'James Lankford'),
    ('senate', 'Senate Republican Policy Committee Chair',   'Shelley Moore Capito'),
    ('senate', 'Senate Democratic Steering Committee Chair', 'Amy Klobuchar'),
    ('senate', 'Senate Democratic Strategic Communications Committee Chair', 'Cory Booker'),
    ('senate', 'Senate Democratic Conference Vice Chair',    'Elizabeth Warren'),
    ('senate', 'Senate Democratic Conference Vice Chair',    'Mark Warner'),
    ('senate', 'Senate Democratic Outreach Chair',           'Bernie Sanders'),
    ('senate', 'Senate Democratic Outreach Vice Chair',      'Catherine Cortez Masto'),
    ('senate', 'Senate Democratic Conference Secretary',     'Tammy Baldwin'),
    ('senate', 'Senate Democratic Conference Deputy Secretary', 'Brian Schatz'),
    ('senate', 'Senate Democratic Conference Deputy Secretary', 'Christopher Murphy')
  ), actual AS (
    SELECT l.chamber, l.title, p.full_name
      FROM essentials.legislative_leadership_roles l
      JOIN essentials.politicians p ON p.id = l.politician_id
     WHERE l.is_current AND l.chamber IN ('house', 'senate')
  ), diff AS (
    (SELECT 'missing' AS k, * FROM expected EXCEPT ALL SELECT 'missing', * FROM actual)
    UNION ALL
    (SELECT 'unexpected', * FROM actual EXCEPT ALL SELECT 'unexpected', * FROM expected)
  )
  SELECT string_agg(k || ': ' || chamber || ' / ' || title || ' / ' || full_name, '; ') INTO bad FROM diff;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CA_0444: current federal leadership differs from the expected roster: %', bad;
  END IF;

  -- 4. role_kind: chamber offices carry no public_title; every party caucus row shows one that names no party.
  --    (CA_0443's CHECKs enforce the party part on write; this states what this file intended.)
  SELECT string_agg(title, '; ') INTO bad FROM essentials.legislative_leadership_roles
   WHERE source LIKE '%| CA_0444'
     AND ((role_kind = 'chamber_office' AND public_title IS NOT NULL)
       OR (role_kind = 'party_caucus' AND (public_title IS NULL OR public_title !~ '^(Chair|Vice Chair|Secretary|Deputy Secretary) of their (party''s|caucus''s) (House|Senate) ')));
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CA_0444: role_kind / public_title wrong on: %', bad;
  END IF;

  -- 5. Rows this file must not touch are unchanged: CA_0443's two, and CA_0442's five local officers.
  IF (SELECT count(*) FROM essentials.legislative_leadership_roles
       WHERE (id = 'c3cdedd2-bd27-44d1-ae48-1d9442fb59d7' AND public_title = 'Chair of their party''s House caucus')
          OR (id = '4365faa8-8f13-4f6c-8948-046241d9a90f' AND public_title = 'Vice Chair of their party''s House caucus')) <> 2 THEN
    RAISE EXCEPTION 'CA_0444: the Aguilar / Lieu rows changed';
  END IF;
  SELECT count(*) INTO n_local FROM essentials.legislative_leadership_roles WHERE source LIKE '%| CA_0442';
  IF n_local <> 5 THEN
    RAISE EXCEPTION 'CA_0444: expected CA_0442''s 5 local officer rows, found %', n_local;
  END IF;

  RAISE NOTICE 'CA_0444: 25 rows loaded; current federal leadership House %, Senate %; roster and titles verified',
    n_house, n_senate;
END $$;

COMMIT;
