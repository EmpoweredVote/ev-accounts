-- CC_0628 — U.S. House, Colorado 4th District: vacate the seat from 2026-12-21, when Rep. Lauren Boebert resigned.
--
-- NOT YET APPLIED. ▶ Useful only before 2027-01-03 UTC (4pm Pacific on 2027-01-02); P1 refuses it after.
-- 🔴 APPLYING THIS CREATES A DATED ACT: CC_0629 must clear is_vacant on 2027-01-03, BEFORE CC_0455, whose V5 requires zero
--    offices repo-wide to read held-and-vacant. If this file is never applied, CC_0629 is not needed.
--
-- SOURCES, both the House Clerk's own, read 2026-12-28:
--   clerk.house.gov/Members/ViewVacancies: "Colorado – 4th District | Resigned December 21, 2026 | Rep. Lauren Boebert".
--   MemberData.xml (publish-date December 22, 2026), CO04: no member; "Vacancy due to the resignation of Lauren Boebert,
--   December 21, 2026."
-- The Clerk dates the VACANCY, so 2026-12-21 is the first empty day and the term ends 2026-12-20 (as CA_0328 and CA_0608).
-- Eileen Laubacher, who won on 2026-11-03, keeps the term from 2027-01-03 that CC_0453 wrote.
--
-- OLD VALUES (read 2026-12-28): office 98856d15-22d1-4014-a1f5-70dcefbfcdf4 is_vacant false, vacant_since NULL. Term
--   8a038165-b508-4e3c-84bf-283b466eaf3f term_end 2027-01-02, how_ended 'term_expired', source 'unitedstates/congress-legislators,
--   fetched 2026-08-02 — start of current unbroken rep service (bioguide B000825); migration 1536'.
-- ROLLBACK: put those back; vacate_office appended ' | vacated: …CC_0628' to the source.
--
-- @incumbency-decision: no-effect — the term still covers 2026-11-03, the only election day Boebert has a race row for (P3)
-- @profile-decision: no-newcomer — seats nobody

BEGIN;

CREATE TEMP TABLE cc0628_seat ON COMMIT DROP AS
SELECT '98856d15-22d1-4014-a1f5-70dcefbfcdf4'::uuid AS office_id,
       '8a038165-b508-4e3c-84bf-283b466eaf3f'::uuid AS term_id,
       '58c25b43-0ed1-4636-8213-b89a90f7f6a2'::uuid AS holder_id,
       '0da5195a-5289-4d51-96d1-7c47fb5ec3ee'::uuid AS next_term_id,
       DATE '2026-12-21'                            AS first_empty;

CREATE TEMP TABLE cc0628_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS flagged,
       (SELECT count(*) FROM essentials.office_terms)            AS terms;

CREATE TEMP TABLE cc0628_holders ON COMMIT DROP AS
SELECT office_id, politician_id FROM essentials.office_current_holder WHERE politician_id IS NOT NULL;

DO $cc0628p$
DECLARE n bigint;
BEGIN
  -- P1 — after this date the seat is filled, and the flag would mark a held seat vacant.
  IF CURRENT_DATE >= DATE '2027-01-03' THEN
    RAISE EXCEPTION 'CC_0628 P1: today is %. Laubacher holds CO-04 from 2027-01-03; do not flag it now.', CURRENT_DATE;
  END IF;

  -- P2 — CO-04's only office, unflagged, with Boebert's term and Laubacher's as the header records them.
  SELECT count(*) INTO n FROM cc0628_seat s
    JOIN essentials.offices o ON o.id = s.office_id AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts d ON d.id = o.district_id AND d.district_type = 'NATIONAL_LOWER' AND d.geo_id = '0804'
    JOIN essentials.office_terms t ON t.id = s.term_id AND t.office_id = o.id AND t.politician_id = s.holder_id
                                  AND t.term_end = DATE '2027-01-02' AND t.how_ended = 'term_expired'
    JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = 'Lauren Boebert'
    JOIN essentials.office_terms nx ON nx.id = s.next_term_id AND nx.office_id = o.id AND nx.term_start = DATE '2027-01-03' AND nx.term_end IS NULL
   WHERE (SELECT count(*) FROM essentials.office_terms t2 WHERE t2.office_id = o.id) = 2;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0628 P2: CO-04 is not in the state the header records'; END IF;

  -- P3 — the incumbency decision's premise: no race row of Boebert's falls after the new last day.
  SELECT count(*) INTO n FROM cc0628_seat s
    JOIN essentials.race_candidates rc ON rc.politician_id = s.holder_id
    JOIN essentials.races r ON r.id = rc.race_id
    JOIN essentials.elections e ON e.id = r.election_id AND e.election_date >= s.first_empty;
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0628 P3: % race row(s) on or after 2026-12-21; re-read the incumbency decision', n; END IF;
END
$cc0628p$;

SELECT essentials.vacate_office(s.office_id, s.first_empty,
         'House Clerk, Vacancies of the 119th Congress, read 2026-12-28: "Colorado – 4th District | Resigned December 21, 2026 | Rep. Lauren Boebert". CC_0628', 'resigned')
  FROM cc0628_seat s;

DO $cc0628v$
DECLARE n bigint; m text; b record;
BEGIN
  SELECT * INTO b FROM cc0628_before;

  -- V1 — the end state.
  SELECT count(*) INTO n FROM cc0628_seat s
    JOIN essentials.office_terms t ON t.id = s.term_id AND t.term_end = DATE '2026-12-20' AND t.how_ended = 'resigned'
    JOIN essentials.offices o ON o.id = s.office_id AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = s.first_empty
    JOIN essentials.office_terms nx ON nx.id = s.next_term_id AND nx.term_start = DATE '2027-01-03' AND nx.term_end IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0628 V1: the terms or the flag are not what this file writes'; END IF;

  -- V2 — exactly one office lost its holder, and it is CO-04; one flag rose; no term row came or went.
  SELECT string_agg(x.office_id::text, ',') INTO m
    FROM (SELECT office_id, politician_id FROM cc0628_holders
          EXCEPT SELECT office_id, politician_id FROM essentials.office_current_holder) x;
  IF m IS DISTINCT FROM (SELECT office_id::text FROM cc0628_seat) THEN
    RAISE EXCEPTION 'CC_0628 V2: offices that lost their holder: [%], expected CO-04 alone', m;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> b.flagged + 1 THEN RAISE EXCEPTION 'CC_0628 V2: flagged offices went % -> %', b.flagged, n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms THEN RAISE EXCEPTION 'CC_0628 V2: office_terms went % -> %', b.terms, n; END IF;

  RAISE NOTICE 'CC_0628 OK: CO-04 vacant from 2026-12-21. CC_0629 is now due on 2027-01-03, before CC_0455.';
END
$cc0628v$;

COMMIT;
