-- CC_0624 — LA-05 and LA-06 (US House): record the certified 2026-12-12 runoffs, put three
-- candidates on the district they actually ran in, and seat Gabe Firment (LA-05) and Blake Miguez
-- (LA-06) from 2027-01-03.
--
-- NOT YET APPLIED. ▶ APPLY BEFORE 2027-01-03 UTC (4pm Pacific on 2027-01-02). It moves nobody
-- today, so it is safe on any earlier day. On or after that date V5 refuses it, correctly: the
-- seats would change hands inside this transaction instead of on the calendar.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- WHY THESE SEATS ARE LATE
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- Louisiana's November contest is a nonpartisan primary. Nobody cleared 50% in either district, so
-- CC_0593 and CC_0594 (2026-12-04) held both back. The runoffs were on 2026-12-12:
--
--     LA-05   Gabe Firment   83,500  57.90%     Patricia "Pat" Moore  60,719  42.10%
--     LA-06   Blake Miguez   80,176  56.34%     Chauna Banks          62,126  43.66%
--
-- SOURCES (all read 2026-12-28; figures committed at
-- backend/data/house-2026-late-calls/la05-la06-certified-2026-12-28.json)
--   · Louisiana Secretary of State, voterportal.sos.la.gov, races 71423 and 71424: outcome
--     "Elected" for both winners, every precinct in, and the state flags both election dates
--     ResultsOfficial = 1.
--   · AP races 20261212LA85224 and 20261212LA85225: "Vote Certified", isCertified true.
--   The two agree TO THE VOTE on every candidate, in the November round and in the runoff.
--
-- ⚠ NOT ESTABLISHED: no election contest was found in a news search; court records were not
--   checked. Cleo Fields won a STATE Senate seat on 2026-12-12. The House Clerk's vacancies page
--   listed no Louisiana vacancy on 2026-12-28, so the term is closed here at its normal end. If
--   Fields left the House before 2027-01-03, that end date needs correcting.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 THREE CANDIDATE ROWS ARE ON THE WRONG DISTRICT, AND ONE IS A WINNER
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- Migration 1229 seeded a declared-so-far field in July, before qualifying closed on the redrawn
-- map. Miguez, Garcia and Mebruer were declared for the 5th and then ran in the 6th. The state's
-- November return lists all three under the 6th and none under the 5th. Roll Call (2026-12-12)
-- describes Miguez's move. So their rows move from the LA-05 race to the LA-06 race, exactly as
-- migration 1230 did for Rick Edmonds. external_id is not re-keyed: it is an identifier, and
-- nothing needs it to encode a district.
--
-- WHAT IS LEFT ALONE. A row gets a result only if the state's return names that person. Seven of
-- our rows are not on either ballot, so they stay without a result:
--   LA-05  Sammy Wyatt, Jessee Fleenor, Larry Foy, Tania Nyman
--   LA-06  Cleo Fields, Chris Johnson, Peter Williams
--
-- NOT ADDED. Eight people on those ballots have no row here: Moore, Cathey, Wilson and Dantzler
-- (LA-05); Banks, Wagley, Forbes and Craig (LA-06). Moore and Banks are the runoff opponents.
--
-- ONE RACE PER DISTRICT. The runoff is recorded on the existing 2026-11-03 race, not on a new
-- 2026-12-12 one: Louisiana is modelled as exactly six House races, and office_swearing_in is
-- keyed to 2026-11-03. Each winner's result_source says the seat was decided in the runoff.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- OLD VALUES THIS FILE OVERWRITES
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- race_candidates, all 11 rows below: result, result_certainty, result_source and
-- result_recorded_at were all NULL.
-- race_id was ae1a8dcd-6290-4522-bbd9-84fc2baf7dc8 (LA-05) on the three rows that move:
--   e7e15a68 (Miguez), e023c7c5 (Garcia), 72699723 (Mebruer).
-- office_terms 7b6dc753-f81d-4a2f-8b21-da2e9a5e6966 (Letlow) and
--   5bd89b90-679d-4044-a2c4-3193b6c63bed (Fields): term_end NULL, how_ended NULL.
--
-- Rollback: delete the two office_terms rows whose source ends 'CC_0624'; set term_end and
-- how_ended back to NULL on the two terms above; set the four result columns back to NULL on the
-- 11 rows; set race_id back on the three.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- @incumbency-decision: no-effect — the new terms begin 2027-01-03 and the predecessors close at
-- 2027-01-02, both after the 2026-11-03 election day these offices carry. No boundary crosses an
-- election day, and none of the three moved candidates holds any office, so no cached
-- race_candidates.is_incumbent answer can move.
-- @profile-decision: follow-up — Gabe Firment and Blake Miguez have photos and no contact rows; add
-- each House office's phone and page once house.gov publishes them, on or after 2027-01-03
-- ─────────────────────────────────────────────────────────────────────────────────────────────

BEGIN;

CREATE TEMP TABLE cc0624_seat (
  geo_id         text PRIMARY KEY,
  race_id        uuid NOT NULL,
  office_id      uuid NOT NULL,
  winner_id      uuid NOT NULL,
  holder_id      uuid NOT NULL,
  holder_term_id uuid NOT NULL
) ON COMMIT DROP;

INSERT INTO cc0624_seat VALUES
  ('2205', 'ae1a8dcd-6290-4522-bbd9-84fc2baf7dc8', '59d0f61f-5339-45bd-873c-25d8c542020d',
   '7e7a807f-4c4a-40d6-bcdf-90ecf35dc6ff',   -- Gabe Firment
   'b0ef94c3-d047-4af3-907d-3d1da2b09e50', '7b6dc753-f81d-4a2f-8b21-da2e9a5e6966'),  -- Julia Letlow
  ('2206', '394243f9-7e49-418e-aeaf-32a712c05023', 'da3238a6-882d-487c-a436-294fd3f27c78',
   '1c9edb0f-f3b9-480b-b04b-fd20908fcaae',   -- Blake Miguez
   '122f4dcd-efb7-4631-b4ec-a46287ef39d5', '5bd89b90-679d-4044-a2c4-3193b6c63bed');  -- Cleo Fields

-- One row per person of ours whom the state's November return names. nov_votes is that return.
CREATE TEMP TABLE cc0624_in (
  rc_id         uuid PRIMARY KEY,
  politician_id uuid    NOT NULL,
  who           text    NOT NULL,
  geo_from      text    NOT NULL,   -- the race the row is on today
  geo_ran       text    NOT NULL,   -- the district the state lists the person under
  new_result    text    NOT NULL,
  ap_id         text    NOT NULL,
  nov_votes     integer NOT NULL
) ON COMMIT DROP;

INSERT INTO cc0624_in VALUES
  ('74b6911f-0188-4de7-8487-a14c3d155098', '7e7a807f-4c4a-40d6-bcdf-90ecf35dc6ff', 'Gabe Firment',     '2205', '2205', 'won',  '72460',  39126),
  ('a8e44167-dedc-424e-bfb1-473c42596ec0', '037022af-ed3f-46b6-b837-dc8075b1a7c7', 'Misti Cordell',    '2205', '2205', 'lost', '172911', 33371),
  ('9056e63e-8f0e-4c26-9ba1-d221be93d5b6', '469c2ab4-2b4d-48dd-9576-7b9359ed3e58', 'Michael Echols',   '2205', '2205', 'lost', '178736', 32905),
  ('57027a0a-a451-4fbf-955d-2f8ac9355f9d', 'acde546d-dca1-4209-8a98-a6900bd58152', 'Dan McKay',        '2205', '2205', 'lost', '172909', 16051),
  ('7c091834-64a9-4555-80e2-36251383fff3', '2213bdc5-d708-4210-8901-d39835c54852', 'Austin Magee',     '2205', '2205', 'lost', '172912',  7910),
  ('e7e15a68-4159-4023-a8c3-68596b865102', '1c9edb0f-f3b9-480b-b04b-fd20908fcaae', 'Blake Miguez',     '2205', '2206', 'won',  '72403',  50376),
  ('385ee2ce-7c57-4597-bad9-0a04dfd2a7ad', '49372033-77a7-4e26-b95b-0f2c22ecdd09', 'Rick Edmonds',     '2206', '2206', 'lost', '72378',  49420),
  ('e023c7c5-a2ed-439e-99b5-522f9b186307', '012669d1-8c9b-4b6d-8e31-115ba1448be1', 'Lindsay Garcia',   '2205', '2206', 'lost', '172908', 33632),
  ('9e5d2923-1ba8-481c-8521-572d579a26b3', '7cf4ed53-3201-48f0-97ab-096e6f579b22', 'Larry Davis',      '2206', '2206', 'lost', '172915', 11388),
  ('bb25b4a6-0294-42d3-a7ab-6bd6f9feb507', 'c13b6ff5-5040-4691-9755-58a0c8981a5a', 'Monique Appeaning','2206', '2206', 'lost', '72537',   8139),
  ('72699723-b5f8-43bb-91c4-6020018595b5', '2d47646e-ba97-4e3e-ae34-8022c1edaabe', 'Michael Mebruer',  '2205', '2206', 'lost', '172913',  3167);

-- The two rounds, from the state's return. cutoff is the second-placed November total: the
-- fewest votes that reached the runoff.
CREATE TEMP TABLE cc0624_round (
  geo_id       text PRIMARY KEY,
  district     text    NOT NULL,
  nov_total    integer NOT NULL,
  cutoff       integer NOT NULL,
  ap_nov       text    NOT NULL,
  ap_dec       text    NOT NULL,
  sos_dec      text    NOT NULL,
  winner_votes integer NOT NULL,
  loser        text    NOT NULL,
  loser_votes  integer NOT NULL
) ON COMMIT DROP;

INSERT INTO cc0624_round VALUES
  ('2205', '5th', 227923, 39126, '20261103LA20560', '20261212LA85224', '71423', 83500, 'Patricia "Pat" Moore', 60719),
  ('2206', '6th', 262712, 50376, '20261103LA20561', '20261212LA85225', '71424', 80176, 'Chauna Banks',         62126);

CREATE TEMP TABLE cc0624_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms)                          AS terms_all,
       (SELECT count(*) FROM essentials.race_candidates)                       AS rc_all,
       (SELECT count(*) FROM essentials.race_candidates WHERE result = 'won')  AS rc_won,
       (SELECT count(*) FROM essentials.race_candidates WHERE result = 'lost') AS rc_lost,
       -- The whole current-holder map, nationwide: this file must move nobody today.
       (SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'),
                              '|' ORDER BY office_id::text))
          FROM essentials.office_current_holder)                               AS holders_md5,
       -- Every other term: only the two pinned ones may change. This covers Letlow's Senate term.
       (SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':'
                              || COALESCE(t.term_start::text, '-') || ':'
                              || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text))
          FROM essentials.office_terms t
         WHERE t.id NOT IN (SELECT holder_term_id FROM cc0624_seat))           AS other_terms_md5;

DO $cc0624$
DECLARE n bigint;
BEGIN
  -- P1 — each race is the 2026-11-03 House race for its district and fills the pinned office.
  SELECT count(*) INTO n
    FROM cc0624_seat s
    JOIN essentials.races r     ON r.id = s.race_id AND r.office_id = s.office_id
    JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = DATE '2026-11-03'
    JOIN essentials.offices o   ON o.id = s.office_id
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE d.district_type = 'NATIONAL_LOWER' AND d.geo_id = s.geo_id AND lower(d.state) = 'la';
  IF n <> 2 THEN
    RAISE EXCEPTION 'CC_0624 P1: % of 2 pinned races and offices are the 2026-11-03 LA-05 and LA-06 House seats.', n;
  END IF;

  -- P2 — every candidate row is on the race this file expects, with the pinned person and name.
  SELECT count(*) INTO n
    FROM cc0624_in i
    JOIN cc0624_seat s ON s.geo_id = i.geo_from
    JOIN essentials.race_candidates rc ON rc.id = i.rc_id AND rc.race_id = s.race_id
   WHERE rc.politician_id = i.politician_id AND rc.full_name = i.who;
  IF n <> 11 THEN
    RAISE EXCEPTION 'CC_0624 P2: % of 11 candidate rows match their pinned race, person and name.', n;
  END IF;

  -- P3 — the overwrite guard, and what stops a second run: no row in either race has a result.
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
   WHERE rc.race_id IN (SELECT race_id FROM cc0624_seat)
     AND (rc.result IS NOT NULL OR rc.result_certainty IS NOT NULL OR rc.result_source IS NOT NULL);
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0624 P3: % row(s) in these races already carry a result. Read them before overwriting.', n;
  END IF;

  -- P4 — one winner per district, who is the person being seated and led the runoff; every
  -- winner reached the November cutoff and every loser fell short of it.
  SELECT count(*) INTO n
    FROM cc0624_in i
    JOIN cc0624_seat s  ON s.geo_id = i.geo_ran AND s.winner_id = i.politician_id
    JOIN cc0624_round r ON r.geo_id = i.geo_ran
   WHERE i.new_result = 'won' AND i.nov_votes >= r.cutoff AND r.winner_votes > r.loser_votes;
  IF n <> 2 OR (SELECT count(*) FROM cc0624_in WHERE new_result = 'won') <> 2 THEN
    RAISE EXCEPTION 'CC_0624 P4: the winners listed are not the two people being seated.';
  END IF;
  SELECT count(*) INTO n
    FROM cc0624_in i JOIN cc0624_round r ON r.geo_id = i.geo_ran
   WHERE i.new_result = 'lost' AND i.nov_votes >= r.cutoff;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0624 P4: % listed loser(s) polled enough to reach the runoff.', n;
  END IF;

  -- P5 — each seat has one term, open, held today by the pinned person, and is not flagged vacant.
  SELECT count(*) INTO n
    FROM essentials.office_terms t WHERE t.office_id IN (SELECT office_id FROM cc0624_seat);
  IF n <> 2 THEN
    RAISE EXCEPTION 'CC_0624 P5: the two seats carry % terms, expected 2. Somebody may have seated one already.', n;
  END IF;
  SELECT count(*) INTO n
    FROM cc0624_seat s
    JOIN essentials.office_terms t ON t.id = s.holder_term_id AND t.office_id = s.office_id
                                  AND t.politician_id = s.holder_id AND t.term_end IS NULL
    JOIN essentials.offices o ON o.id = s.office_id AND o.is_vacant IS NOT TRUE
    JOIN essentials.office_current_holder och ON och.office_id = s.office_id
                                             AND och.politician_id = s.holder_id;
  IF n <> 2 THEN
    RAISE EXCEPTION 'CC_0624 P5: % of 2 seats are held today by the pinned person on an open term.', n;
  END IF;

  -- P6 — the start date comes from office_swearing_in, and rests on statute, not an estimate.
  SELECT count(*) INTO n
    FROM cc0624_seat s
    JOIN essentials.office_swearing_in si ON si.office_id = s.office_id
   WHERE si.election_date = DATE '2026-11-03' AND si.swearing_in_date = DATE '2027-01-03'
     AND si.basis = 'statute';
  IF n <> 2 THEN
    RAISE EXCEPTION 'CC_0624 P6: office_swearing_in gives 2027-01-03 on a statutory basis for % of 2 seats.', n;
  END IF;

  -- P7 — both winners are active people who hold no office.
  SELECT count(*) INTO n
    FROM cc0624_seat s JOIN essentials.politicians po ON po.id = s.winner_id
   WHERE po.is_active
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.politician_id = po.id);
  IF n <> 2 THEN
    RAISE EXCEPTION 'CC_0624 P7: % of 2 winners are active and hold no office.', n;
  END IF;
END
$cc0624$;

-- ── The district each person ran in, and the result ─────────────────────────────────────────
UPDATE essentials.race_candidates rc
   SET race_id            = s.race_id,
       result             = i.new_result,
       result_certainty   = 'certified',
       result_source      = i.who || ' (AP candidateID ' || i.ap_id || ') — '
         || CASE i.new_result
              WHEN 'won' THEN
                'WON the 2026-12-12 runoff for Louisiana''s ' || r.district || ' Congressional District, '
                || to_char(r.winner_votes, 'FM999,999') || ' votes ('
                || round(100.0 * r.winner_votes / (r.winner_votes + r.loser_votes), 2) || '%) to '
                || r.loser || '''s ' || to_char(r.loser_votes, 'FM999,999')
                || '. Nobody won a majority on 2026-11-03, when this candidate polled '
                || to_char(i.nov_votes, 'FM999,999') || ' ('
                || round(100.0 * i.nov_votes / r.nov_total, 2) || '%). Louisiana Secretary of State '
                || 'official results, voterportal.sos.la.gov, race ' || r.sos_dec
                || ', outcome "Elected"; AP race ' || r.ap_dec || ', isCertified=true'
              ELSE
                'LOST in the 2026-11-03 nonpartisan primary for Louisiana''s ' || r.district
                || ' Congressional District, ' || to_char(i.nov_votes, 'FM999,999') || ' votes ('
                || round(100.0 * i.nov_votes / r.nov_total, 2) || '%), and did not reach the 2026-12-12 '
                || 'runoff. Louisiana Secretary of State official results, voterportal.sos.la.gov, '
                || 'outcome "Defeated"; AP race ' || r.ap_nov || ', isCertified=true'
            END
         || '. The two sources agree to the vote. Read 2026-12-28. Recorded by CC_0624.',
       result_recorded_at = now(),
       updated_at         = now()
  FROM cc0624_in i
  JOIN cc0624_seat s  ON s.geo_id = i.geo_ran
  JOIN cc0624_round r ON r.geo_id = i.geo_ran
 WHERE rc.id = i.rc_id;

-- ── The seats ───────────────────────────────────────────────────────────────────────────────
-- seat_officeholder closes the open term at 2027-01-02 and opens the winner's. Re-election is not
-- allowed here, so the helper's own guard against a wrong winner stays armed.
SELECT essentials.seat_officeholder(
         p_office_id       => s.office_id,
         p_politician_id   => s.winner_id,
         p_term_start      => si.swearing_in_date,
         p_source          => '2026-12-12 runoff of the 2026-11-03 election, Louisiana Secretary of '
                           || 'State official results (race ' || r.sos_dec || '); term begins '
                           || to_char(si.swearing_in_date, 'YYYY-MM-DD')
                           || ' per essentials.office_swearing_in (20th Amendment §1). CC_0624',
         p_how_started     => 'elected',
         p_start_precision => 'day',
         p_how_ended_prev  => 'term_expired')
  FROM cc0624_seat s
  JOIN cc0624_round r ON r.geo_id = s.geo_id
  JOIN essentials.office_swearing_in si
    ON si.office_id = s.office_id AND si.election_date = DATE '2026-11-03';

DO $cc0624v$
DECLARE n bigint; m text; b record;
BEGIN
  SELECT * INTO b FROM cc0624_before;

  -- V1 — all 11 results landed, on the district each person ran in, each citing its own candidate
  -- at the front of the field.
  SELECT count(*) INTO n
    FROM cc0624_in i
    JOIN cc0624_seat s ON s.geo_id = i.geo_ran
    JOIN essentials.race_candidates rc ON rc.id = i.rc_id AND rc.race_id = s.race_id
   WHERE rc.result = i.new_result AND rc.result_certainty = 'certified'
     AND rc.result_source LIKE rc.full_name || ' (AP candidateID ' || i.ap_id || ') — ' || upper(i.new_result) || ' %';
  IF n <> 11 THEN RAISE EXCEPTION 'CC_0624 V1: % of 11 results landed on the right district.', n; END IF;

  -- V2 — the seven people on neither ballot still have no result: 4 in LA-05, 3 in LA-06.
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc JOIN cc0624_seat s ON s.race_id = rc.race_id
   WHERE rc.result IS NULL AND rc.id NOT IN (SELECT rc_id FROM cc0624_in)
     AND (s.geo_id, rc.full_name) IN (('2205','Sammy Wyatt'), ('2205','Jessee Fleenor'),
          ('2205','Larry Foy'), ('2205','Tania Nyman'), ('2206','Cleo Fields'),
          ('2206','Chris Johnson'), ('2206','Peter Williams'));
  IF n <> 7 THEN RAISE EXCEPTION 'CC_0624 V2: % of 7 people on neither ballot are still without a result.', n; END IF;

  -- V3 — read through the view a voter's page uses: each winner is next, from 2027-01-03.
  SELECT count(*) INTO n
    FROM cc0624_seat s
    JOIN essentials.office_next_term nx ON nx.office_id = s.office_id
                                       AND nx.politician_id = s.winner_id
                                       AND nx.term_start = DATE '2027-01-03';
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0624 V3: office_next_term shows % of 2 winners.', n; END IF;

  -- V4 — both predecessors end the day before, and no other existing term changed.
  SELECT count(*) INTO n
    FROM cc0624_seat s JOIN essentials.office_terms t ON t.id = s.holder_term_id
   WHERE t.term_end = DATE '2027-01-02' AND t.how_ended = 'term_expired';
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0624 V4: % of 2 predecessors close at 2027-01-02.', n; END IF;
  SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':'
                        || COALESCE(t.term_start::text, '-') || ':'
                        || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text))
    INTO m FROM essentials.office_terms t
   WHERE t.id NOT IN (SELECT holder_term_id FROM cc0624_seat)
     AND NOT EXISTS (SELECT 1 FROM cc0624_seat s
                      WHERE s.office_id = t.office_id AND s.winner_id = t.politician_id);
  IF m IS DISTINCT FROM b.other_terms_md5 THEN
    RAISE EXCEPTION 'CC_0624 V4: a term outside these two seats changed.';
  END IF;

  -- V5 — nobody moved today, nationwide.
  SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'),
                        '|' ORDER BY office_id::text))
    INTO m FROM essentials.office_current_holder;
  IF m IS DISTINCT FROM b.holders_md5 THEN
    RAISE EXCEPTION 'CC_0624 V5: the current-holder map changed. This file schedules future terms and must move nobody today.';
  END IF;

  -- V6 — two terms added, two winners and nine losers recorded, no candidate row created.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms_all + 2 THEN RAISE EXCEPTION 'CC_0624 V6: office_terms went % -> %.', b.terms_all, n; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates;
  IF n <> b.rc_all THEN RAISE EXCEPTION 'CC_0624 V6: race_candidates went % -> %.', b.rc_all, n; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates WHERE result = 'won';
  IF n <> b.rc_won + 2 THEN RAISE EXCEPTION 'CC_0624 V6: winners went % -> %.', b.rc_won, n; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates WHERE result = 'lost';
  IF n <> b.rc_lost + 9 THEN RAISE EXCEPTION 'CC_0624 V6: losers went % -> %.', b.rc_lost, n; END IF;

  RAISE NOTICE 'CC_0624 OK — LA-05 and LA-06 recorded as certified; Firment and Miguez scheduled from 2027-01-03; nobody moved today';
END
$cc0624v$;

COMMIT;
