-- CC_0623 — MN-01 (US House): record the certified 2026-11-03 result and seat Jake Johnson from
-- 2027-01-03.
--
-- NOT YET APPLIED. ▶ APPLY BEFORE 2027-01-03 UTC (4pm Pacific on 2027-01-02). It moves nobody
-- today, so it is safe on any earlier day. On or after that date V4 refuses it, correctly: the
-- seat would change hands inside this transaction instead of on the calendar.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- WHY THIS SEAT IS LATE, AND WHY IT CAN BE WRITTEN NOW
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- CC_0593 and CC_0594 (2026-12-04) recorded and seated four late House calls and held this one
-- back for two stated reasons. Both are gone, read 2026-12-28:
--
--   1. "The two sources disagree on the count." They now agree to the vote. Minnesota's file was
--      163,065 to 162,741 (margin 324) before the recount. The recount added 89 to Johnson and 96
--      to Finstad (KTTC, 2026-12-04), which gives exactly the figures both sources publish now:
--
--          Jake Johnson (DFL)     163,154   49.99%
--          Brad Finstad (R) (i)   162,837   49.89%
--          write-in                   391    0.12%
--          total                  326,382            margin 317
--
--   2. "A hand recount is running." It finished. Both campaigns withdrew their ballot challenges,
--      Finstad acknowledged defeat, and the State Canvassing Board certified on 2026-12-08.
--
-- SOURCES
--   · Minnesota Secretary of State, electionresultsfiles.sos.mn.gov/20261103/ushouse.txt,
--     750 of 750 precincts, Last-Modified 2026-12-09 14:17:24 GMT (sha256 22df06a3...).
--   · AP race 20261103MN24007: called 2026-12-04T00:54:52.133Z, tabulationStatus "Vote
--     Certified", isCertified true, resultsType "certified", last updated 2026-12-09T21:09:28Z.
--   · MinneapoliMedia: "the State Canvassing Board certified recount results confirming victories
--     decided by margins of 317 votes and five votes."
--   · FOX 9, 2026-12-08: both campaigns withdrew their challenges; Finstad: "my term ends on
--     January 3".
--   The figures are committed at backend/data/house-2026-late-calls/mn01-certified-2026-12-28.json.
--
-- ⚠ NOT ESTABLISHED: the Secretary of State's own release on the 2026-12-08 meeting could not be
--   opened (its website served a captcha). Certification rests on AP's certified flag, the state
--   file's post-meeting figures and the press. No election contest was found in a search of the
--   news; court records were not checked.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 TWO ACTIVE PEOPLE ARE CALLED "Jake Johnson"
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
--   9e00a45b-30f4-4d84-a1fe-861e81eb30ea   the MN-01 candidate; holds no office     ← this file
--   86a423ca-a4e5-4890-8b9b-a9392ff051a5   North Carolina state representative, HD 113
--
-- So the person is taken from the MN-01 candidate row, pinned by id, and never matched by name.
-- P2 pins the right one; V6 checks that the North Carolina member's terms did not move.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- OLD VALUES THIS FILE OVERWRITES
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- race_candidates 1e1f17e1 (Johnson) and cc79c259 (Finstad): result 'advanced', result_certainty
-- NULL, result_recorded_at 2026-09-24 17:24:03.86894+00, and this result_source, where <name> is
-- each row's own full_name:
--
--   Minnesota Secretary of State 2026-11-03 general candidate file
--   (electionresultsfiles.sos.mn.gov/20261103/cand.txt); primary results 20260811/ushouse.txt
--   (State Canvassing Board certified 2026-08-18). <name>: on the certified November ballot.
--   Recorded by CA_0263 (2026-09-24).
--
-- (also in backend/data/house-2026-late-calls/race-candidates-preimage-2026-12-04.json)
--
-- office_terms 84be6194-4723-4164-8c94-2865718e1fac (Finstad): term_end NULL, how_ended NULL.
--
-- Rollback: delete the office_terms row whose source ends 'CC_0623'; set term_end and how_ended
-- back to NULL on 84be6194; restore the two race_candidates rows from the values above.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- @incumbency-decision: no-effect — the new term begins 2027-01-03 and the predecessor closes at
-- 2027-01-02, both after the 2026-11-03 election day this office carries. No boundary crosses an
-- election day, so no cached race_candidates.is_incumbent answer can move.
-- @profile-decision: follow-up — Jake Johnson has a photo and no contact row; add the House office's
-- phone and page once house.gov publishes them, on or after 2027-01-03
-- ─────────────────────────────────────────────────────────────────────────────────────────────

BEGIN;

CREATE TEMP TABLE cc0623_pin ON COMMIT DROP AS
SELECT '5b89c8c8-e186-4e1e-a9ff-e0d920e553fa'::uuid AS race_id,
       '2bae3ca4-b89a-45df-a106-c3bec7dcd840'::uuid AS office_id,
       '9e00a45b-30f4-4d84-a1fe-861e81eb30ea'::uuid AS winner_id,
       'dc0a717a-67ef-4ca2-9c43-4896fad03392'::uuid AS holder_id,
       '84be6194-4723-4164-8c94-2865718e1fac'::uuid AS holder_term_id,
       '86a423ca-a4e5-4890-8b9b-a9392ff051a5'::uuid AS namesake_id,
       DATE '2027-01-03'                            AS expect_term_start;

CREATE TEMP TABLE cc0623_in (
  rc_id         uuid PRIMARY KEY,
  politician_id uuid    NOT NULL,
  who           text    NOT NULL,
  new_result    text    NOT NULL,
  votes         integer NOT NULL,
  cite          text    NOT NULL
) ON COMMIT DROP;

INSERT INTO cc0623_in VALUES
  ('1e1f17e1-26d8-4246-b0a3-52ba981f5e06'::uuid, '9e00a45b-30f4-4d84-a1fe-861e81eb30ea'::uuid,
   'Jake Johnson', 'won', 163154,
   'Jake Johnson (AP candidateID 177170), 163,154 votes, 49.99% — WON, defeating incumbent Brad Finstad by 317 votes of 326,382 (0.097%) after a hand recount in all 21 counties. The State Canvassing Board certified the recount on 2026-12-08. AP race 20261103MN24007 called 2026-12-04T00:54:52.133Z, AP isCertified=true; AP feed read 2026-12-28. Cross-checked against the Minnesota Secretary of State return (electionresultsfiles.sos.mn.gov/20261103/ushouse.txt, 750 of 750 precincts, last modified 2026-12-09), which agrees with AP TO THE VOTE on every line. Recorded by CC_0623 (2026-12-28).'),
  ('cc79c259-e989-4d2a-aba0-c4e1ab352aa7'::uuid, 'dc0a717a-67ef-4ca2-9c43-4896fad03392'::uuid,
   'Brad Finstad', 'lost', 162837,
   'Brad Finstad (AP candidateID 55192), 162,837 votes, 49.89% — LOST as the sitting incumbent, by 317 votes of 326,382 (0.097%) after a hand recount in all 21 counties. The State Canvassing Board certified the recount on 2026-12-08. AP race 20261103MN24007 called 2026-12-04T00:54:52.133Z, AP isCertified=true; AP feed read 2026-12-28. Cross-checked against the Minnesota Secretary of State return (electionresultsfiles.sos.mn.gov/20261103/ushouse.txt, 750 of 750 precincts, last modified 2026-12-09), which agrees with AP TO THE VOTE on every line. Recorded by CC_0623 (2026-12-28).');

CREATE TEMP TABLE cc0623_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms)                     AS terms_all,
       (SELECT count(*) FROM essentials.race_candidates)                  AS rc_all,
       (SELECT count(*) FROM essentials.race_candidates WHERE result = 'won')  AS rc_won,
       (SELECT count(*) FROM essentials.race_candidates WHERE result = 'lost') AS rc_lost,
       -- The whole current-holder map, nationwide: this file must move nobody today.
       (SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'),
                              '|' ORDER BY office_id::text))
          FROM essentials.office_current_holder)                          AS holders_md5,
       -- The North Carolina Jake Johnson's terms, which V6 checks did not move.
       (SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':'
                              || COALESCE(t.term_start::text, '-') || ':'
                              || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text))
          FROM essentials.office_terms t, cc0623_pin p
         WHERE t.politician_id = p.namesake_id)                           AS namesake_md5;

DO $cc0623$
DECLARE n bigint; p record;
BEGIN
  SELECT * INTO p FROM cc0623_pin;

  -- P1 — the race is the 2026-11-03 MN-01 US House race and fills the pinned office.
  SELECT count(*) INTO n
    FROM essentials.races r
    JOIN essentials.elections e ON e.id = r.election_id
    JOIN essentials.offices   o ON o.id = r.office_id
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE r.id = p.race_id AND o.id = p.office_id AND e.election_date = DATE '2026-11-03'
     AND d.district_type = 'NATIONAL_LOWER' AND d.geo_id = '2701' AND lower(d.state) = 'mn';
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0623 P1: the pinned race and office are not the 2026-11-03 MN-01 House seat.';
  END IF;

  -- P2 — both candidate rows are in that race and still carry the person and name pinned here.
  -- The politician id is the point: another active "Jake Johnson" exists.
  SELECT count(*) INTO n
    FROM cc0623_in i
    JOIN essentials.race_candidates rc ON rc.id = i.rc_id
   WHERE rc.race_id = p.race_id AND rc.politician_id = i.politician_id AND rc.full_name = i.who;
  IF n <> 2 THEN
    RAISE EXCEPTION 'CC_0623 P2: % of 2 candidate rows match their pinned race, person and name.', n;
  END IF;

  -- P3 — the overwrite guard, and what stops a second run: both rows still hold the old value.
  SELECT count(*) INTO n
    FROM cc0623_in i JOIN essentials.race_candidates rc ON rc.id = i.rc_id
   WHERE rc.result IS DISTINCT FROM 'advanced' OR rc.result_certainty IS NOT NULL
      OR rc.result_source IS DISTINCT FROM
         'Minnesota Secretary of State 2026-11-03 general candidate file '
         || '(electionresultsfiles.sos.mn.gov/20261103/cand.txt); primary results '
         || '20260811/ushouse.txt (State Canvassing Board certified 2026-08-18). ' || i.who
         || ': on the certified November ballot. Recorded by CA_0263 (2026-09-24).';
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0623 P3: % row(s) no longer hold the old values in the header. Read them before overwriting.', n;
  END IF;

  -- P4 — nobody else was on the November ballot: the rest of the field lost the primary.
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
   WHERE rc.race_id = p.race_id AND rc.id NOT IN (SELECT rc_id FROM cc0623_in)
     AND rc.result IS DISTINCT FROM 'not_nominated';
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0623 P4: % other candidate(s) in this race have no final result here.', n;
  END IF;

  -- P5 — the winner is the top vote-getter, by the certified margin.
  SELECT (SELECT votes FROM cc0623_in WHERE new_result = 'won')
       - (SELECT votes FROM cc0623_in WHERE new_result = 'lost') INTO n;
  IF n IS DISTINCT FROM 317 THEN
    RAISE EXCEPTION 'CC_0623 P5: the winner leads by %, expected 317.', n;
  END IF;

  -- P6 — the seat is held today by Finstad, on the one open term this file closes, and is not
  -- flagged vacant, so no dated is_vacant follow-up is needed.
  SELECT count(*) INTO n FROM essentials.office_terms t WHERE t.office_id = p.office_id;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0623 P6: the seat carries % terms, expected 1. Somebody may have seated it already.', n;
  END IF;
  SELECT count(*) INTO n
    FROM essentials.office_terms t
    JOIN essentials.offices o ON o.id = t.office_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE t.id = p.holder_term_id AND t.office_id = p.office_id AND t.politician_id = p.holder_id
     AND t.term_end IS NULL AND och.politician_id = p.holder_id AND o.is_vacant IS NOT TRUE;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0623 P6: Finstad does not hold the seat today on an open term, or it is flagged vacant.';
  END IF;

  -- P7 — the start date comes from office_swearing_in, and rests on statute, not an estimate.
  SELECT count(*) INTO n
    FROM essentials.office_swearing_in si
   WHERE si.office_id = p.office_id AND si.election_date = DATE '2026-11-03'
     AND si.swearing_in_date = p.expect_term_start AND si.basis = 'statute';
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0623 P7: office_swearing_in does not give % on a statutory basis.', p.expect_term_start;
  END IF;

  -- P8 — the winner is an active person who holds no office.
  SELECT count(*) INTO n FROM essentials.politicians po
   WHERE po.id = p.winner_id AND po.is_active
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.politician_id = po.id);
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0623 P8: the winner is missing, inactive, or already carries a term.';
  END IF;
END
$cc0623$;

-- ── The result ──────────────────────────────────────────────────────────────────────────────
UPDATE essentials.race_candidates rc
   SET result             = i.new_result,
       result_certainty   = 'certified',
       result_source      = i.cite,
       result_recorded_at = now()
  FROM cc0623_in i
 WHERE rc.id = i.rc_id;

-- ── The seat ────────────────────────────────────────────────────────────────────────────────
-- seat_officeholder closes Finstad's open term at 2027-01-02 and opens Johnson's. Re-election is
-- not allowed here, so the helper's own guard against a wrong winner stays armed.
SELECT essentials.seat_officeholder(
         p_office_id       => p.office_id,
         p_politician_id   => p.winner_id,
         p_term_start      => si.swearing_in_date,
         p_source          => '2026-11-03 general election, certified by the Minnesota State '
                           || 'Canvassing Board 2026-12-08 after a hand recount; term begins '
                           || to_char(si.swearing_in_date, 'YYYY-MM-DD')
                           || ' per essentials.office_swearing_in (20th Amendment §1). CC_0623',
         p_how_started     => 'elected',
         p_start_precision => 'day',
         p_how_ended_prev  => 'term_expired')
  FROM cc0623_pin p
  JOIN essentials.office_swearing_in si
    ON si.office_id = p.office_id AND si.election_date = DATE '2026-11-03';

DO $cc0623v$
DECLARE n bigint; m text; b record; p record;
BEGIN
  SELECT * INTO b FROM cc0623_before;
  SELECT * INTO p FROM cc0623_pin;

  -- V1 — both results landed, each citing its own candidate at the front of the field.
  SELECT count(*) INTO n
    FROM cc0623_in i JOIN essentials.race_candidates rc ON rc.id = i.rc_id
   WHERE rc.result = i.new_result AND rc.result_certainty = 'certified'
     AND rc.result_source LIKE rc.full_name || ' (AP candidateID %';
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0623 V1: % of 2 results landed.', n; END IF;

  -- V2 — read through the view a voter's page uses: Johnson is next, from the pinned date.
  SELECT count(*) INTO n FROM essentials.office_next_term nx
   WHERE nx.office_id = p.office_id AND nx.politician_id = p.winner_id
     AND nx.term_start = p.expect_term_start;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0623 V2: office_next_term does not show the winner.'; END IF;

  -- V3 — Finstad's term ends the day before: no gap and no overlap.
  SELECT count(*) INTO n FROM essentials.office_terms t
   WHERE t.id = p.holder_term_id AND t.term_end = p.expect_term_start - 1
     AND t.how_ended = 'term_expired';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0623 V3: the predecessor is not closed at %.', p.expect_term_start - 1; END IF;

  -- V4 — nobody moved today, nationwide.
  SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'),
                        '|' ORDER BY office_id::text))
    INTO m FROM essentials.office_current_holder;
  IF m IS DISTINCT FROM b.holders_md5 THEN
    RAISE EXCEPTION 'CC_0623 V4: the current-holder map changed. This file schedules a future term and must move nobody today.';
  END IF;

  -- V5 — exactly one term added, one winner and one loser recorded, no row created.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms_all + 1 THEN RAISE EXCEPTION 'CC_0623 V5: office_terms went % -> %.', b.terms_all, n; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates;
  IF n <> b.rc_all THEN RAISE EXCEPTION 'CC_0623 V5: race_candidates went % -> %.', b.rc_all, n; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates WHERE result = 'won';
  IF n <> b.rc_won + 1 THEN RAISE EXCEPTION 'CC_0623 V5: winners went % -> %.', b.rc_won, n; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates WHERE result = 'lost';
  IF n <> b.rc_lost + 1 THEN RAISE EXCEPTION 'CC_0623 V5: losers went % -> %.', b.rc_lost, n; END IF;

  -- V6 — the North Carolina Jake Johnson's terms are exactly as they were.
  SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':'
                        || COALESCE(t.term_start::text, '-') || ':'
                        || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text))
    INTO m FROM essentials.office_terms t WHERE t.politician_id = p.namesake_id;
  IF m IS NULL OR m IS DISTINCT FROM b.namesake_md5 THEN
    RAISE EXCEPTION 'CC_0623 V6: the North Carolina Jake Johnson''s terms changed or are missing.';
  END IF;

  RAISE NOTICE 'CC_0623 OK — MN-01 recorded as certified; Johnson scheduled from 2027-01-03; nobody moved today';
END
$cc0623v$;

COMMIT;
