-- CA_0866 — Indiana legislature: record the 2026-11-04 term start for House 45, 62, 63 and Senate 39.
--
-- WHY. CA_0374 seated these four winners from 2026-11-04 but wrote no row in essentials.office_swearing_in, so the
--   transition tracker shows them "In office" with a blank take-office date. CC_0463 recorded the same date for House 46,
--   60 and 61. These four are the only other Indiana legislative seats with a 2026 general-election race in our data
--   (issue #1398).
--
-- SOURCE. Ind. Const. art. 4 § 3: the term runs "from the day next after their general election" = 2026-11-03 + 1.
--   authority and source are copied from CC_0463's own House 46 row, so Indiana keeps one wording for one rule.
--
-- WRITES 4 rows in office_swearing_in. Seats nobody; changes no term. Overwrites nothing: P1 refuses an existing row that
--   carries a different date. Idempotent: a second run inserts nothing.
-- ROLLBACK: delete the office_swearing_in rows whose notes = 'CA_0866'.

BEGIN;

CREATE TEMP TABLE ca0866_plan (office_id uuid PRIMARY KEY, label text, holder text) ON COMMIT DROP;
INSERT INTO ca0866_plan VALUES
  ('30451f34-837d-4474-96b2-b75dfc37f7ad', 'Indiana House of Representatives - District 45', 'Kellie Streeter'),
  ('847135b4-5bd6-46e2-87e4-41bd792097bd', 'Indiana House of Representatives - District 62', 'Amy Oliver'),
  ('705ce366-6fb8-45f1-8424-a37725c1d704', 'Indiana House of Representatives - District 63', 'Amy Kippenbrock'),
  ('0e0178dc-ea70-415a-a739-880c33e8c9db', 'Indiana State Senate - District 39',             'Jeffrey Ellington');

CREATE TEMP TABLE ca0866_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_swearing_in) AS rows_all,
       (SELECT count(*) FROM essentials.office_swearing_in s JOIN ca0866_plan p USING (office_id)
         WHERE s.election_date = DATE '2026-11-03') AS rows_plan;

DO $$
DECLARE n bigint;
BEGIN
  -- P1: no planned seat carries a different date for this election.
  SELECT count(*) INTO n FROM essentials.office_swearing_in s JOIN ca0866_plan p USING (office_id)
   WHERE s.election_date = DATE '2026-11-03' AND s.swearing_in_date <> DATE '2026-11-04';
  IF n <> 0 THEN RAISE EXCEPTION 'P1: % seat(s) already carry a different date', n; END IF;

  -- P2: each office is the named seat, held by the named person on a term that began 2026-11-04.
  SELECT count(*) INTO n
    FROM ca0866_plan p
    JOIN essentials.offices o ON o.id = p.office_id
    JOIN essentials.districts d ON d.id = o.district_id AND d.label = p.label
    JOIN essentials.office_terms t ON t.office_id = o.id AND t.term_start = DATE '2026-11-04' AND t.term_end IS NULL
    JOIN essentials.politicians x ON x.id = t.politician_id AND x.full_name = p.holder;
  IF n <> 4 THEN RAISE EXCEPTION 'P2: % of 4 seats match their name, holder and term start', n; END IF;

  -- P3: the row the wording is copied from exists, once.
  SELECT count(*) INTO n FROM essentials.office_swearing_in
   WHERE office_id = '445584b2-cff8-4040-941f-9c6df1e53037' AND election_date = DATE '2026-11-03'
     AND swearing_in_date = DATE '2026-11-04' AND rule_id = 'in-general-assembly-day-after';
  IF n <> 1 THEN RAISE EXCEPTION 'P3: % House 46 rows to copy the rule from, expected 1', n; END IF;
END $$;

INSERT INTO essentials.office_swearing_in
  (office_id, election_date, swearing_in_date, basis, rule_id, authority, source, notes)
SELECT p.office_id, r.election_date, r.swearing_in_date, r.basis, r.rule_id, r.authority, r.source, 'CA_0866'
  FROM ca0866_plan p
  CROSS JOIN essentials.office_swearing_in r
 WHERE r.office_id = '445584b2-cff8-4040-941f-9c6df1e53037' AND r.election_date = DATE '2026-11-03'
   AND NOT EXISTS (SELECT 1 FROM essentials.office_swearing_in s
                    WHERE s.office_id = p.office_id AND s.election_date = r.election_date);

DO $$
DECLARE n bigint; b record;
BEGIN
  SELECT * INTO b FROM ca0866_before;
  -- 1: all four seats carry the date.
  SELECT count(*) INTO n FROM essentials.office_swearing_in s JOIN ca0866_plan p USING (office_id)
   WHERE s.election_date = DATE '2026-11-03' AND s.swearing_in_date = DATE '2026-11-04' AND s.basis = 'statute';
  IF n <> 4 THEN RAISE EXCEPTION '1: % of 4 seats carry the date', n; END IF;
  -- 2: nothing else was added.
  SELECT count(*) INTO n FROM essentials.office_swearing_in;
  IF n <> b.rows_all + 4 - b.rows_plan THEN RAISE EXCEPTION '2: rows went % -> %', b.rows_all, n; END IF;
  -- 3: no Indiana legislative seat with a 2026 general-election race is left undated.
  SELECT count(*) INTO n
    FROM essentials.races r JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = DATE '2026-11-03'
    JOIN essentials.offices o ON o.id = r.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'in' AND d.district_type IN ('STATE_UPPER', 'STATE_LOWER')
     AND NOT EXISTS (SELECT 1 FROM essentials.office_swearing_in s
                      WHERE s.office_id = o.id AND s.election_date = DATE '2026-11-03');
  IF n <> 0 THEN RAISE EXCEPTION '3: % Indiana legislative race(s) still undated', n; END IF;
  RAISE NOTICE 'CA_0866 OK: four Indiana seats dated 2026-11-04';
END $$;

COMMIT;
