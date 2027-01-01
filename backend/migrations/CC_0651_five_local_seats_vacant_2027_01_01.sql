-- CC_0651 — Five local seats are empty from 2027-01-01: Saint Paul Ward 2; Somerville Ward 2, Ward 3 and one at-large
--   seat; the mayor of Cedar Hills, Utah. Each term gets its end date and each seat its vacancy flag, together.
--
-- WHY BOTH TOGETHER. A closed term with no is_vacant flag makes a seat DISAPPEAR from address search (measured in
--   CC_0590); a flag set early marks a held seat empty. P1 refuses before 2027-01-01 UTC.
--
-- SOURCES (each opened 2026-12-31 Pacific):
--   Saint Paul Ward 2, Rebecca Noecker — the city: "will continue serving on the Saint Paul City Council through
--     December 31, 2026" (content.govdelivery.com/accounts/STPAUL/bulletins/43240aa). Elected Ramsey County
--     commissioner; that term starts 2027-01-04 and is already on file. The council considers an interim on 2027-01-06.
--   Somerville Ward 2, Jefferson Thomas Scott, and Ward 3, Ben Ewen-Campen — resignations "effective on Dec. 31"
--     (tuftsdaily.com/article/2026/10/ewen-campen-scott-resignations-to-trigger-special-elections-in-somerville).
--     A ward seat is filled by special election (city charter, Acts of 2025 c. 31, § 2-12(b)).
--   Somerville at large, Wilfred N. Mbah — resignation letter, "effective December 31, 2026"
--     (thesomervilletimes.com/archives/150430).
--     Marianne Walles is next in line, but is NOT seated here. Charter § 2-12(a): the clerk gives notice after the
--     vacancy, certification comes not less than 7 days after that, and the oath within 15 days of certification. So
--     the seat is empty now. Seat Walles on the day of the oath.
--   Cedar Hills mayor, Denise Andersen — city press release 2026-12-07, resignation "effective December 31, 2026"
--     (cedarhillsutah.gov/article/3646027). The council fills the vacancy on 2027-01-05. Laura Ellison is mayor pro
--     tempore until then; that is cover for a vacancy, not the office, so nobody is seated.
--   No source gives an hour. A resignation effective December 31 is read as: last day 2026-12-31, first empty day 2027-01-01.
--
-- NOT CHANGED, ON PURPOSE: Edén López, Cornelius, Oregon. López declined another term, but the city charter § 29 says a
--   term "continues until the successor qualifies and assumes the office", and § 31(b) makes a seat vacant on
--   declaration by the council. Read the council meeting of 2027-01-04 first.
--
-- OLD VALUES (read 2027-01-01 03:53 UTC): all five offices is_vacant false, vacant_since NULL; all five terms term_end
--   NULL, how_ended NULL. The ids are in cc0651_seat.
-- ROLLBACK: put those back; vacate_office appended ' | vacated: …CC_0651' to each source.
--
-- @incumbency-decision: no-effect — writes no term_start; the only candidacy row of these five is Ewen-Campen's for the Massachusetts House, is_incumbent false
-- @profile-decision: no-newcomer — seats nobody

BEGIN;

CREATE TEMP TABLE cc0651_seat ON COMMIT DROP AS
SELECT * FROM (VALUES
  ('c5374ce2-b520-4d79-8078-e38756157d3e'::uuid, '61e6bed7-bcbc-4748-a19f-21113dd66610'::uuid, '79bc8a97-cf30-4dcb-88df-474b6cfe4706'::uuid,
   'Rebecca Noecker', 'Councilmember, Ward 2', 'serves through 2026-12-31, content.govdelivery.com/accounts/STPAUL/bulletins/43240aa. CC_0651'),
  ('0e5f6ae2-7cdc-467e-989d-153e46bced7b'::uuid, '79e5ec7d-0350-41f0-aef8-255e8db3b2fc'::uuid, 'a79ac715-57a6-4a18-82a0-0b8a5ed60464'::uuid,
   'Jefferson Thomas Scott', 'City Councilor (Ward 2)', 'resigned effective 2026-12-31, tuftsdaily.com/article/2026/10/ewen-campen-scott-resignations-to-trigger-special-elections-in-somerville. CC_0651'),
  ('237edd30-d3a7-43a0-a8f1-e41c34b3d055'::uuid, '39229604-1d90-4c0e-93e4-945d1c049776'::uuid, '073a3e12-55bb-4c88-9bd9-3333b93f40cd'::uuid,
   'Ben Ewen-Campen', 'City Councilor (Ward 3)', 'resigned effective 2026-12-31, tuftsdaily.com/article/2026/10/ewen-campen-scott-resignations-to-trigger-special-elections-in-somerville. CC_0651'),
  ('4371a055-4730-4f6f-892e-7ff49cece568'::uuid, '462d226e-ad7f-4751-88ef-6ce309af7418'::uuid, '9b11117c-d064-404b-8c89-0042f417c576'::uuid,
   'Wilfred N. Mbah', 'City Councilor', 'resigned effective 2026-12-31, thesomervilletimes.com/archives/150430. CC_0651'),
  ('131e08ce-0a00-4f70-9612-89b052e90fd4'::uuid, '920629af-9eea-4b2e-83e0-48fb71372340'::uuid, 'd1ef59fc-3597-4201-a614-a3d9a1acb312'::uuid,
   'Denise Andersen', 'Mayor', 'resigned effective 2026-12-31, cedarhillsutah.gov/article/3646027. CC_0651')
) AS v(office_id, term_id, holder_id, holder, title, src);

CREATE TEMP TABLE cc0651_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS flagged,
       (SELECT count(*) FROM essentials.office_terms)            AS terms;

CREATE TEMP TABLE cc0651_holders ON COMMIT DROP AS
SELECT office_id, politician_id FROM essentials.office_current_holder WHERE politician_id IS NOT NULL;

DO $cc0651p$
DECLARE n bigint;
BEGIN
  -- P1 — the date.
  IF CURRENT_DATE < DATE '2027-01-01' THEN
    RAISE EXCEPTION 'CC_0651 P1: today is %. These five serve through 2026-12-31.', CURRENT_DATE;
  END IF;

  -- P2 — each seat is unflagged and its pinned term is open and held by the named person. A second run stops here.
  SELECT count(*) INTO n FROM cc0651_seat s
    JOIN essentials.offices o ON o.id = s.office_id AND o.title = s.title AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.office_terms t ON t.id = s.term_id AND t.office_id = o.id AND t.politician_id = s.holder_id
                                  AND t.term_end IS NULL AND t.how_ended IS NULL
    JOIN essentials.politicians p ON p.id = s.holder_id AND p.full_name = s.holder;
  IF n <> 5 THEN RAISE EXCEPTION 'CC_0651 P2: % of 5 seats are as read on 2027-01-01. Re-measure.', n; END IF;

  -- P3 — nobody is already on file to take one of these seats; if somebody is, seat that person instead.
  SELECT count(*) INTO n FROM cc0651_seat s
    JOIN essentials.office_terms t ON t.office_id = s.office_id AND t.id <> s.term_id
   WHERE t.term_end IS NULL OR t.term_end >= DATE '2027-01-01';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0651 P3: % other current or future term(s) on these seats', n; END IF;
END
$cc0651p$;

SELECT s.holder, essentials.vacate_office(s.office_id, DATE '2027-01-01', s.src, 'resigned') AS closed
  FROM cc0651_seat s;

DO $cc0651v$
DECLARE n bigint; b record;
BEGIN
  SELECT * INTO b FROM cc0651_before;

  -- V1 — each term ends 2026-12-31, and each seat is flagged from 2027-01-01.
  SELECT count(*) INTO n FROM cc0651_seat s
    JOIN essentials.office_terms t ON t.id = s.term_id AND t.term_end = DATE '2026-12-31' AND t.how_ended = 'resigned'
                                  AND t.source LIKE '%CC_0651'
    JOIN essentials.offices o ON o.id = s.office_id AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = DATE '2027-01-01';
  IF n <> 5 THEN RAISE EXCEPTION 'CC_0651 V1: % of 5 terms and flags are what this file writes', n; END IF;

  -- V2 — exactly these five seats lost their holder; five flags rose; no term row came or went.
  SELECT count(*) INTO n FROM (
    (SELECT office_id, politician_id FROM cc0651_holders
      EXCEPT SELECT office_id, politician_id FROM essentials.office_current_holder)
    EXCEPT SELECT office_id, holder_id FROM cc0651_seat) x;
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0651 V2: % other seat(s) lost their holder', n; END IF;
  SELECT count(*) INTO n FROM cc0651_seat s
    JOIN essentials.office_current_holder h ON h.office_id = s.office_id AND h.politician_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0651 V2: % of the five seats still show a holder', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> b.flagged + 5 THEN RAISE EXCEPTION 'CC_0651 V2: flagged offices went % -> %', b.flagged, n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms THEN RAISE EXCEPTION 'CC_0651 V2: office_terms went % -> %', b.terms, n; END IF;

  -- V3 — the next offices of Noecker and Ewen-Campen are untouched.
  SELECT count(*) INTO n FROM essentials.office_terms
   WHERE (politician_id, term_start) IN (('79bc8a97-cf30-4dcb-88df-474b6cfe4706'::uuid, DATE '2027-01-04'),
                                         ('073a3e12-55bb-4c88-9bd9-3333b93f40cd'::uuid, DATE '2027-01-06'))
     AND term_end IS NULL;
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0651 V3: % of 2 January terms found', n; END IF;

  RAISE NOTICE 'CC_0651 OK: five local seats vacant from 2027-01-01';
END
$cc0651v$;

COMMIT;
