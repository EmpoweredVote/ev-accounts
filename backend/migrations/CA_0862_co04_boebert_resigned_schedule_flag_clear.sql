-- CA_0862 — U.S. House, Colorado 4th District: vacate the seat from 2026-12-21, when Rep. Lauren Boebert resigned, and schedule
-- the clearing of its vacancy flag for 2027-01-03, when Eileen Laubacher takes the seat (issue 2986).
--
-- APPLIED to production 2026-12-30.
--
-- FROM CC_0628 AND CC_0629 (pull request 2886, closed unapplied on 2026-12-29), gates unchanged. It was closed because the flag had to be
-- cleared by hand on 3 January, before CC_0455. Here pg_cron does it, as CC_0630 does for CA-34: job dated-act-co04-clear, 00:08 UTC,
-- after dated-act-cc-0621 (00:05, whose V2 counts flags) and before dated-act-cc-0455 (00:15). A refusal writes nothing, keeps the job,
-- and tries again daily to 9 January; until it succeeds CC_0455 refuses too, and job health reports both.
-- ▶ CHECK ON 3 JANUARY: SELECT jobname FROM cron.job WHERE jobname LIKE 'dated-act-%'; and that the Clerk lists Laubacher for CO04.
--
-- SOURCE: clerk.house.gov/Members/ViewVacancies, read 2026-12-30: "Colorado – 4th District | Resigned December 21, 2026 | Rep. Lauren
--   Boebert". No special election is listed. The Clerk dates the VACANCY (as CA_0328 and CA_0608): the term ends 2026-12-20.
--
-- OLD VALUES: office 98856d15-22d1-4014-a1f5-70dcefbfcdf4 is_vacant false, vacant_since NULL. Term 8a038165-b508-4e3c-84bf-283b466eaf3f
--   term_end 2027-01-02, how_ended 'term_expired'; vacate_office appends ' | vacated: …CA_0862' to its source.
-- ROLLBACK: put those back, and SELECT cron.unschedule('dated-act-co04-clear').
--
-- @incumbency-decision: no-effect — the term still covers 2026-11-03, the only election day Boebert has a race row for (P3)
-- @profile-decision: no-newcomer — seats nobody; CC_0453 seated Laubacher

BEGIN;

CREATE TEMP TABLE pb_seat ON COMMIT DROP AS
SELECT '98856d15-22d1-4014-a1f5-70dcefbfcdf4'::uuid AS office_id,
       '8a038165-b508-4e3c-84bf-283b466eaf3f'::uuid AS term_id,
       '58c25b43-0ed1-4636-8213-b89a90f7f6a2'::uuid AS holder_id,
       '0da5195a-5289-4d51-96d1-7c47fb5ec3ee'::uuid AS next_term_id,
       DATE '2026-12-21'                            AS first_empty;

CREATE TEMP TABLE pb_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS flagged,
       (SELECT count(*) FROM essentials.office_terms)            AS terms;

CREATE TEMP TABLE pb_holders ON COMMIT DROP AS
SELECT office_id, politician_id FROM essentials.office_current_holder WHERE politician_id IS NOT NULL;

DO $pbp$
DECLARE n bigint;
BEGIN
  -- P1 — after this date the seat is filled, and the flag would mark a held seat vacant.
  IF CURRENT_DATE >= DATE '2027-01-03' THEN
    RAISE EXCEPTION 'CA_0862 P1: today is %. Laubacher holds CO-04 from 2027-01-03; do not flag it now.', CURRENT_DATE;
  END IF;

  -- P2 — CO-04's only office, unflagged, with Boebert's term and Laubacher's as the header records them.
  SELECT count(*) INTO n FROM pb_seat s
    JOIN essentials.offices o ON o.id = s.office_id AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts d ON d.id = o.district_id AND d.district_type = 'NATIONAL_LOWER' AND d.geo_id = '0804'
    JOIN essentials.office_terms t ON t.id = s.term_id AND t.office_id = o.id AND t.politician_id = s.holder_id
                                  AND t.term_end = DATE '2027-01-02' AND t.how_ended = 'term_expired'
    JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = 'Lauren Boebert'
    JOIN essentials.office_terms nx ON nx.id = s.next_term_id AND nx.office_id = o.id AND nx.term_start = DATE '2027-01-03' AND nx.term_end IS NULL
   WHERE (SELECT count(*) FROM essentials.office_terms t2 WHERE t2.office_id = o.id) = 2;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0862 P2: CO-04 is not in the state the header records'; END IF;

  -- P3 — the incumbency decision's premise: no race row of Boebert's falls after the new last day.
  SELECT count(*) INTO n FROM pb_seat s
    JOIN essentials.race_candidates rc ON rc.politician_id = s.holder_id
    JOIN essentials.races r ON r.id = rc.race_id
    JOIN essentials.elections e ON e.id = r.election_id AND e.election_date >= s.first_empty;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0862 P3: % race row(s) on or after 2026-12-21; re-read the incumbency decision', n; END IF;
END
$pbp$;

SELECT essentials.vacate_office(s.office_id, s.first_empty,
         'House Clerk, Vacancies of the 119th Congress, read 2026-12-30: "Colorado – 4th District | Resigned December 21, 2026 | Rep. Lauren Boebert". CA_0862', 'resigned')
  FROM pb_seat s;

DO $pbv$
DECLARE n bigint; m text; b record;
BEGIN
  SELECT * INTO b FROM pb_before;

  -- V1 — the end state.
  SELECT count(*) INTO n FROM pb_seat s
    JOIN essentials.office_terms t ON t.id = s.term_id AND t.term_end = DATE '2026-12-20' AND t.how_ended = 'resigned'
    JOIN essentials.offices o ON o.id = s.office_id AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = s.first_empty
    JOIN essentials.office_terms nx ON nx.id = s.next_term_id AND nx.term_start = DATE '2027-01-03' AND nx.term_end IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0862 V1: the terms or the flag are not what this file writes'; END IF;

  -- V2 — exactly one office lost its holder, and it is CO-04; one flag rose; no term row came or went.
  SELECT string_agg(x.office_id::text, ',') INTO m
    FROM (SELECT office_id, politician_id FROM pb_holders
          EXCEPT SELECT office_id, politician_id FROM essentials.office_current_holder) x;
  IF m IS DISTINCT FROM (SELECT office_id::text FROM pb_seat) THEN
    RAISE EXCEPTION 'CA_0862 V2: offices that lost their holder: [%], expected CO-04 alone', m;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> b.flagged + 1 THEN RAISE EXCEPTION 'CA_0862 V2: flagged offices went % -> %', b.flagged, n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms THEN RAISE EXCEPTION 'CA_0862 V2: office_terms went % -> %', b.terms, n; END IF;

  RAISE NOTICE 'CA_0862: CO-04 vacant from 2026-12-21.';
END
$pbv$;

SELECT cron.schedule('dated-act-co04-clear', '8 0 3-9 1 *', $job$
DO $window$ BEGIN
  IF CURRENT_DATE < DATE '2027-01-03' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION 'dated-act-co04-clear: today is %, outside its window from 2027-01-03 to 2027-01-31', CURRENT_DATE;
  END IF;
END $window$;
CREATE TEMP TABLE pbc_seat ON COMMIT DROP AS
SELECT '98856d15-22d1-4014-a1f5-70dcefbfcdf4'::uuid AS office_id,
       '0da5195a-5289-4d51-96d1-7c47fb5ec3ee'::uuid AS term_id,
       '09a94867-ea68-4a53-89cb-c89485119a9c'::uuid AS politician_id;

CREATE TEMP TABLE pbc_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS flagged;

DO $pbcp$
DECLARE n bigint;
BEGIN
  -- P1 — the date.
  IF CURRENT_DATE < DATE '2027-01-03' THEN
    RAISE EXCEPTION 'CA_0862 clear P1: today is %. CO-04 is empty until 2027-01-03; clearing the flag now makes its district DEAD_GEOGRAPHY.', CURRENT_DATE;
  END IF;

  -- P2 — the flag is the one CA_0862 set. Refuses if CA_0862 never ran, and refuses a second run.
  SELECT count(*) INTO n FROM pbc_seat s
    JOIN essentials.offices o ON o.id = s.office_id AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = DATE '2026-12-21'
    JOIN essentials.districts d ON d.id = o.district_id AND d.district_type = 'NATIONAL_LOWER' AND d.geo_id = '0804';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0862 clear P2: CO-04 is not flagged vacant since 2026-12-21. CA_0862 not applied, or this file already ran.'; END IF;

  -- P3 — 🔴 the safety property: Laubacher holds the seat today under the pinned term.
  SELECT count(*) INTO n FROM pbc_seat s
    JOIN essentials.office_terms t ON t.id = s.term_id AND t.office_id = s.office_id AND t.politician_id = s.politician_id
    JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = 'Eileen Laubacher' AND p.is_active
    JOIN essentials.office_current_holder h ON h.office_id = s.office_id AND h.politician_id = s.politician_id;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0862 clear P3: Eileen Laubacher does not hold CO-04 today. Do NOT clear the flag on an empty seat.'; END IF;
END
$pbcp$;

UPDATE essentials.offices o SET is_vacant = false, vacant_since = NULL FROM pbc_seat s WHERE o.id = s.office_id;

DO $pbcv$
DECLARE n bigint; b record;
BEGIN
  SELECT * INTO b FROM pbc_before;

  -- V1 — held and unflagged, and exactly one flag fell repo-wide.
  SELECT count(*) INTO n FROM pbc_seat s
    JOIN essentials.offices o ON o.id = s.office_id AND NOT o.is_vacant AND o.vacant_since IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0862 clear V1: the office is still flagged, or still carries vacant_since'; END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> b.flagged - 1 THEN RAISE EXCEPTION 'CA_0862 clear V1: flagged offices went % -> %, expected a fall of 1', b.flagged, n; END IF;

  RAISE NOTICE 'CA_0862 clear OK: CO-04 unflagged, held by Eileen Laubacher';
END
$pbcv$;
SELECT cron.unschedule('dated-act-co04-clear');
$job$);

DO $j$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cron.job WHERE active AND username = 'postgres' AND database = current_database()
     AND jobname = 'dated-act-co04-clear' AND schedule = '8 0 3-9 1 *' AND position('SET is_vacant = false' IN command) > 0;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0862 J1: the clearing job is not scheduled as written'; END IF;
  SELECT count(*) INTO n FROM cron.job WHERE active AND (jobname, schedule) IN (('dated-act-cc-0621', '5 0 3-9 1 *'), ('dated-act-cc-0455', '15 0 3-9 1 *'));
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0862 J2: the neighbouring jobs moved; re-check the order'; END IF;
  RAISE NOTICE 'CA_0862 OK: CO-04 vacant from 2026-12-21; flag clears 2027-01-03 00:08 UTC.';
END $j$;

COMMIT;
