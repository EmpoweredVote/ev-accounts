-- CA_0565 — Nevada Attorney General: write Nicole J. Cannizzaro's term from 2027-01-04 (she won the 2026-11-03 race)
-- and end Aaron Ford's on 2027-01-03, the day before. Ford stays the current holder until then; Cannizzaro shows only
-- from her first day. Nobody else is touched.
--
-- Task 2.9 follow-ups, item 4 (.planning/todos/2026-12-06-bill-history-2-9-followups.md). Items 8 (Senate 6 appointee)
-- and 9 (Assembly 3, Natalia Jordan) are NOT here: the Legislature does not list either change yet (see below).
-- Slot CA_0565 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews). Pure DML.
-- Pattern: CC_0485 (Massachusetts AG, Treasurer, Auditor from 2027-01-20) and CC_0483 (MA's Lorena Betts from
-- 2027-01-06): seat_officeholder with the future start, which closes the predecessor at start - 1 'term_expired'.
--
-- ─── THE DATE: 2027-01-04, FROM THE CONSTITUTION AND THE STATUTE, READ 2026-12-06 ─────────────────────────────
--   Nev. Const. art. 5 § 19(1) (www.leg.state.nv.us/Const/NvConst.html): "A Secretary of State, a Treasurer, a
--     Controller, and an Attorney General, shall be elected at the same time and places, and in the same manner as
--     the Governor. The term of office of each shall be the same as is prescribed for the Governor."
--   Nev. Const. art. 5 § 2: the Governor "shall hold his office for Four Years from the time of his installation, and
--     until his successor shall be qualified." The Constitution itself names no installation day.
--   NRS 223.030 (www.leg.state.nv.us/NRS/NRS-223.html): "The Governor shall take and subscribe to the official oath
--     before the Chief Justice or one of the associate justices of the Supreme Court on the 1st Monday of January next
--     succeeding his or her election." NRS 228.020(2) (NRS-228.html) repeats the AG's term: "for the term of 4 years
--     from the time of his or her installment and until his or her successor shall be qualified."
--   So the AG's term begins on the first Monday of January after the election: 2027-01-01 is a Friday, so 2027-01-04.
--   ⚠ The installation day comes from the statute, through art. 5 § 19's "same as is prescribed for the Governor";
--   no clause names the AG's own day. (Art. 17 § 8, the 1864 Schedule, ended the FIRST state officers' terms on "the
--   Tuesday after the first Monday of January" 1867; it is spent and does not set today's day.)
--   🟢 Control on the rule, from a row this file does not write: Joe Lombardo's Governor term is recorded from
--   2023-01-02 (migration 1459 backfill), and the first Monday of January 2023 is 2023-01-02. P4 computes both.
--
-- ─── THE WINNER ──────────────────────────────────────────────────────────────────────────────────────────────────
--   Nevada Secretary of State results, silverstateelection.nv.gov, read 2026-12-06 in a browser (the page is built by
--   script): "Attorney General · Statewide · Counts from 17 of 17 counties ... Cannizzaro, Nicole Jeanette DEM 56.49%
--   613,597 / Guzmán Fralick, Adriana REP 41.28% 448,319". The page still says "Unofficial results, last updated Nov 13".
--   Second source: Ballotpedia News 2026-11-08 ("Nicole Cannizzaro (D) defeated Adriana Guzman Fralick (R) in the
--   general election for Attorney General of Nevada"). Our race b5cfa5be-… holds her as 'won' (certainty 'called').
--   Same person: her politicians row 94b171c0-… is the Senate 6 member CA_0560 vacated (the Legislature's list: she
--   "resigned from the Senate on November 20th, 2026" to become AG); one row on (lower(first_name), lower(last_name))
--   and on 'cannizz%'. Her only other term is Senate 6, ended 2026-11-20 'resigned' (CA_0560); no overlap.
--
-- ─── AARON FORD: THE OUTGOING TERM, AND WHAT ELSE HE HOLDS ─────────────────────────────────────────────────────
--   Ford's AG term 1493c1f0-… has no start (backfill from offices.politician_id, migration 1459). This file writes an
--   END onto it and leaves the start NULL, as CC_0485 did for MA's three undated executives: a tenure start is a
--   different fact and is not sourced here. how_ended 'term_expired' (Ford was term-limited; the term runs out at
--   his successor's installation).
--   ⚠ Ford WON the 2026-11-03 Governor race (race 7744880b-…, rc ddb26217-…, is_incumbent false). His Governor term
--   (also from 2027-01-04) and the end of Lombardo's are NOT written here: not this item, and all six NV executive
--   offices still sit in office_pending_winner (Governor, Lt. Governor, SoS, Treasurer, Controller, AG). His AG term
--   ending 2027-01-03 leaves room for that term; it is on another office in any case. V6 pins the Governor office.
--   Ford holds no other office_terms row (P3).
--
-- ─── ITEMS 8 AND 9: NOT LISTED, SO NOT WRITTEN (checked 2026-12-06 21:29Z) ─────────────────────────────────────
--   www.leg.state.nv.us/App/Legislator/A/Senate/Current: District 6 "Vacant" (remark "Senator Nicole Cannizzaro
--   resigned from the Senate on November 20th, 2026."); Senate/Current/6: "This seat is vacant".
--   Assembly/Current: District 3 "Vacant"; Assembly/Current/3: "This seat is vacant"; District 37 "Backus, Shea M.",
--   and Assembly/Current/37: "Assemblymember Shea M. Backus ... District 37". The 84th (2027) lists equal the Current
--   lists name for name. So no Senate 6 appointee and no Natalia Jordan yet; their offices are not touched.
--
-- ─── WHAT THIS FILE OVERWRITES (prior values, read 2026-12-06) ───────────────────────────────────────────────────
--   office aa567011-134a-4c60-b075-e66de9b9934f (STATE_EXEC "Nevada Attorney General", title "Attorney General"):
--     is_vacant false, vacant_since NULL; not in offices_missing_terms; no office_swearing_in row. Not changed.
--   term 1493c1f0-4a87-4bb2-b877-6857f3dcf483, Aaron Ford (b71cb940-9a37-4935-8340-bf878c0ad288): term_start NULL,
--     start_precision 'unknown', how_started NULL, term_end NULL, how_ended NULL, source 'backfill from
--     essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)'. seat_officeholder sets term_end 2027-01-03
--     and how_ended 'term_expired'; it does not touch the source.
--   New term: Cannizzaro (94b171c0-e3b1-4c15-bc6c-27035a0dc831) from 2027-01-04, 'day', 'elected', open.
--
-- ROLLBACK: DELETE the office's term for Cannizzaro with term_start 2027-01-04 (source ends 'CA_0565'); on term
--   1493c1f0-… set term_end NULL, how_ended NULL.
-- IDEMPOTENT: seat_officeholder returns the existing row on a re-run; but P2 refuses a re-run (Ford's term is no
--   longer open), by design.
-- Not written: an office_swearing_in row for this office (the CC_ seating waves read one). If a later NV executive
--   wave adds it, it should carry 2027-01-04, and the wave will find this office no longer pending.
--
-- CONTROLS: each a rolled-back dry run with one tamper that fails on its own gate's message: listed in the PR.

BEGIN;

CREATE TEMP TABLE _ca_0565_plan (office_id uuid, label text, title text, old_term_id uuid, old_pid uuid, new_pid uuid,
  race_id uuid, term_start date, src text) ON COMMIT DROP;
INSERT INTO _ca_0565_plan VALUES
  ('aa567011-134a-4c60-b075-e66de9b9934f'::uuid, 'Nevada Attorney General', 'Attorney General',
   '1493c1f0-4a87-4bb2-b877-6857f3dcf483'::uuid, 'b71cb940-9a37-4935-8340-bf878c0ad288'::uuid,
   '94b171c0-e3b1-4c15-bc6c-27035a0dc831'::uuid, 'b5cfa5be-0eda-452b-b9e4-99b75f090ee1'::uuid, DATE '2027-01-04',
   '2026-11-03 general election: Nicole Jeanette Cannizzaro 613,597 (56.49%), Adriana Guzmán Fralick 448,319, 17 of 17 counties (Nevada Secretary of State results, silverstateelection.nv.gov, read 2026-12-06, marked unofficial; Ballotpedia News 2026-11-08 agrees). Term begins 2027-01-04, the first Monday of January: Nev. Const. art. 5 § 19(1) ("The term of office of each shall be the same as is prescribed for the Governor"), art. 5 § 2 ("Four Years from the time of his installation"), NRS 223.030 (the Governor takes the oath "on the 1st Monday of January next succeeding his or her election"). Succeeds Aaron Ford (term-limited), whose term ends 2027-01-03. CA_0565');

CREATE TEMP TABLE _ca_0565_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- The Governor office's terms, pinned before the write (V6 compares them after).
CREATE TEMP TABLE _ca_0565_gov ON COMMIT DROP AS
SELECT t.id, t.politician_id, t.term_start, t.term_end, t.how_ended
  FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
  JOIN essentials.districts dd ON dd.id = o.district_id
 WHERE upper(o.representing_state) = 'NV' AND dd.district_type = 'STATE_EXEC' AND o.title = 'Governor';

-- P0-P6: the world is what the header says, before anything is written.
DO $$
DECLARE n int; v_rule date; v_2023 date;
BEGIN
  SELECT count(*) INTO n FROM _ca_0565_plan;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0565 P0: plan has % rows, expected 1', n; END IF;

  -- P1: the office is the NV Attorney General seat, not flagged vacant, not in offices_missing_terms.
  SELECT count(*) INTO n
    FROM _ca_0565_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'NV' AND o.title = pl.title
         AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = 'STATE_EXEC' AND dd.label = pl.label
   WHERE NOT EXISTS (SELECT 1 FROM essentials.offices_missing_terms m WHERE m.office_id = pl.office_id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0565 P1: the office is not the unflagged NV Attorney General seat the plan names'; END IF;

  -- P2: Ford's term is as the header records it (open, undated, no how_started) and is the office's only term.
  SELECT count(*) INTO n FROM _ca_0565_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_start IS NULL
     AND ot.start_precision = 'unknown' AND ot.how_started IS NULL AND ot.term_end IS NULL AND ot.how_ended IS NULL
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CA_0565 P2: Ford''s term does not match the header (open, undated, the office''s only term)';
  END IF;

  -- P3: Ford holds no other term; Cannizzaro's only term is Senate 6, ended 2026-11-20 'resigned' (CA_0560).
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0565_plan pl ON pl.old_pid = ot.politician_id
   WHERE ot.id <> pl.old_term_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0565 P3: Ford holds % other office_terms rows; read them first', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0565_plan pl ON pl.new_pid = ot.politician_id
   WHERE NOT (ot.id = '06e57190-5479-432e-823f-3404cab54b5e'::uuid AND ot.term_end = DATE '2026-11-20' AND ot.how_ended = 'resigned');
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0565 P3: Cannizzaro holds % term(s) other than Senate 6 ended 2026-11-20', n; END IF;

  -- P4: the start is the first Monday of January 2027, and the same rule gives Lombardo's recorded 2023 start.
  SELECT d INTO v_rule FROM generate_series(DATE '2027-01-01', DATE '2027-01-07', '1 day') g(d)
   WHERE extract(isodow FROM d) = 1;
  SELECT d INTO v_2023 FROM generate_series(DATE '2023-01-01', DATE '2023-01-07', '1 day') g(d)
   WHERE extract(isodow FROM d) = 1;
  SELECT count(*) INTO n FROM _ca_0565_plan pl WHERE pl.term_start = v_rule;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0565 P4: the planned start is not the first Monday of January 2027 (%)', v_rule; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
    JOIN essentials.districts dd ON dd.id = o.district_id JOIN essentials.politicians p ON p.id = t.politician_id
   WHERE upper(o.representing_state) = 'NV' AND dd.district_type = 'STATE_EXEC' AND o.title = 'Governor'
     AND p.last_name = 'Lombardo' AND t.term_start = v_2023;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0565 P4: the rule does not reproduce Lombardo''s recorded Governor start (%)', v_2023; END IF;

  -- P5: the office's latest race is the 2026-11-03 one and Cannizzaro is its one winner (office_pending_winner).
  SELECT count(*) INTO n FROM _ca_0565_plan pl JOIN essentials.office_pending_winner w ON w.office_id = pl.office_id
   WHERE w.race_id = pl.race_id AND w.election_date = DATE '2026-11-03' AND w.winner_count = 1
     AND (w.winners -> 0 ->> 'id')::uuid = pl.new_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0565 P5: the office''s pending winner is not Cannizzaro in race b5cfa5be (2026-11-03)'; END IF;

  -- P6: today the current holder is Ford.
  SELECT count(*) INTO n FROM _ca_0565_plan pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id
   WHERE och.politician_id = pl.old_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0565 P6: Ford is not the current holder before the write'; END IF;
END $$;

-- Everyone whose office_terms this file writes: Ford (closed) and Cannizzaro (opened).
CREATE TEMP TABLE _ca_0565_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0565_plan UNION SELECT new_pid FROM _ca_0565_plan;

-- @incumbency-decision: gated — opens Cannizzaro's AG term from 2027-01-04, after her 2026-11-03 AG race (is_incumbent false stays right), and closes Ford's AG term 2027-01-03, after his 2026-11-03 Governor race on another office; the guard checks both
CREATE TEMP TABLE incumbency_before ON COMMIT DROP AS
SELECT rc.id              AS race_candidate_id,
       rc.politician_id,
       rc.is_incumbent    AS stored,
       EXISTS (SELECT 1 FROM essentials.office_terms t
                 JOIN essentials.offices o2 ON o2.id = t.office_id
                WHERE t.politician_id = rc.politician_id
                  AND (t.office_id = r.office_id
                       OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                  AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                  AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
              )            AS expected
  FROM essentials.race_candidates rc
  JOIN essentials.races     r  ON r.id  = rc.race_id
  JOIN essentials.offices   ro ON ro.id = r.office_id
  JOIN essentials.elections e  ON e.id  = r.election_id
 WHERE e.election_date >= CURRENT_DATE - INTERVAL '1 year'
   AND rc.politician_id IS NOT NULL
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0565_people);

-- The write: open Cannizzaro's term from 2027-01-04; seat_officeholder closes Ford's at 2027-01-03 'term_expired'.
SELECT essentials.seat_officeholder(
         p_office_id       => pl.office_id,
         p_politician_id   => pl.new_pid,
         p_term_start      => pl.term_start,
         p_source          => pl.src,
         p_how_started     => 'elected',
         p_start_precision => 'day',
         p_how_ended_prev  => 'term_expired')
  FROM _ca_0565_plan pl;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0565_people;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

  -- 🔴 AN EMPTY SCOPE PASSES EVERYTHING BELOW VACUOUSLY, AND IT HAS TWO OPPOSITE CAUSES. Either
  -- nobody you touched has run recently — the common, correct case — or your plan table is not the
  -- one the scope subquery reads, in which case this gate is switched off and looks identical.
  -- Counting the PLAN separately is what tells them apart: "4 planned, 0 with a race" is the first,
  -- "0 planned" is the second. Reading `incumbency_before` alone cannot distinguish them, which is
  -- how an earlier draft of this template reported a deliberately mis-pointed plan as fine.
  IF v_planned = 0 THEN
    RAISE EXCEPTION 'incumbency guard: the plan table is EMPTY, so this gate asserted nothing. '
      'Point it at the politicians whose office_terms rows this migration writes.';
  END IF;
  RAISE NOTICE 'incumbency guard: % person/people planned, % with a race row in the last year (% row(s))',
    v_planned, v_people, v_scoped;

  WITH after_state AS (
    SELECT rc.id              AS race_candidate_id,
           rc.is_incumbent    AS stored,
           EXISTS (SELECT 1 FROM essentials.office_terms t
                     JOIN essentials.offices o2 ON o2.id = t.office_id
                    WHERE t.politician_id = rc.politician_id
                      AND (t.office_id = r.office_id
                           OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                      AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                      AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
                  )            AS expected
      FROM essentials.race_candidates rc
      JOIN essentials.races     r  ON r.id  = rc.race_id
      JOIN essentials.offices   ro ON ro.id = r.office_id
      JOIN essentials.elections e  ON e.id  = r.election_id
     WHERE rc.id IN (SELECT race_candidate_id FROM incumbency_before)
  ),
  cmp AS (
    SELECT b.race_candidate_id,
           b.politician_id,
           a.stored,
           a.expected,
           (b.stored IS DISTINCT FROM b.expected) AS drifted_before,
           (a.stored IS DISTINCT FROM a.expected) AS drifted_after
      FROM incumbency_before b
      JOIN after_state a USING (race_candidate_id)
  )
  SELECT count(*) FILTER (WHERE NOT c.drifted_before AND c.drifted_after),
         count(*) FILTER (WHERE c.drifted_before AND NOT c.drifted_after),
         string_agg(
           format('    %s — race_candidate %s says is_incumbent=%s, office_terms now say %s',
                  coalesce(p.full_name, '(unnamed)'), c.race_candidate_id, c.stored, c.expected),
           E'\n' ORDER BY coalesce(p.full_name, ''))
           FILTER (WHERE NOT c.drifted_before AND c.drifted_after)
    INTO v_created, v_repaired, v_detail
    FROM cmp c
    LEFT JOIN essentials.politicians p ON p.id = c.politician_id;

  IF v_repaired > 0 THEN
    RAISE NOTICE 'incumbency guard: % race row(s) that drifted BEFORE this migration now agree with office_terms', v_repaired;
  END IF;

  IF v_created > 0 THEN
    RAISE EXCEPTION E'incumbency guard: % race row(s) agreed with essentials.office_terms before this migration and contradict it now.\n%\n\nThis is what `check:incumbency` will say on the NEXT push to master, under somebody else''s name. Settle it here.\n  • Newcomer — the date is right and the race row is wrong. Set race_candidates.is_incumbent = false IN THIS MIGRATION.\n  • Re-elected — the race row is right and the DATE is wrong: you have written their latest term''s start as the start of their whole tenure. Leave term_start NULL, or write the real first term.\nThe two look identical from the predicate. Read the person. See CC_0396''s header for the worked split of seven such rows.',
      v_created, coalesce(v_detail, '    (no detail)');
  END IF;
END $$;

-- V1-V7: the end state.
DO $$
DECLARE n int; dr record; b record;
BEGIN
  -- V1: Ford's term ends 2027-01-03 'term_expired'; its start, precision and source are untouched.
  SELECT count(*) INTO n FROM _ca_0565_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.politician_id = pl.old_pid AND ot.term_end = pl.term_start - 1 AND ot.term_end = DATE '2027-01-03'
     AND ot.how_ended = 'term_expired' AND ot.term_start IS NULL AND ot.start_precision = 'unknown'
     AND ot.source = 'backfill from essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0565 V1: Ford''s term does not end 2027-01-03 term_expired with its start untouched'; END IF;

  -- V2: Cannizzaro's term opens 2027-01-04, day precision, elected, open, sourced to this file; the office has two terms.
  SELECT count(*) INTO n FROM _ca_0565_plan pl JOIN essentials.office_terms ot ON ot.office_id = pl.office_id
   WHERE ot.politician_id = pl.new_pid AND ot.term_start = DATE '2027-01-04' AND ot.start_precision = 'day'
     AND ot.how_started = 'elected' AND ot.term_end IS NULL AND ot.how_ended IS NULL AND ot.source LIKE '%CA_0565'
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 2;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0565 V2: Cannizzaro''s term is not the one planned (from 2027-01-04, open), or the office does not hold exactly 2 terms'; END IF;

  -- V3: who holds the seat on each side of the change: Ford on 2027-01-03 (and today), Cannizzaro on 2027-01-04.
  SELECT count(*) INTO n FROM _ca_0565_plan pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id
   WHERE och.politician_id = pl.old_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0565 V3: Ford is not the current holder after the write'; END IF;
  SELECT count(*) INTO n FROM _ca_0565_plan pl JOIN essentials.office_holders_as_of(DATE '2027-01-03') h ON h.office_id = pl.office_id
   WHERE h.politician_id = pl.old_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0565 V3: Ford does not hold the office on 2027-01-03'; END IF;
  SELECT count(*) INTO n FROM _ca_0565_plan pl JOIN essentials.office_holders_as_of(DATE '2027-01-04') h ON h.office_id = pl.office_id
   WHERE h.politician_id = pl.new_pid
     AND NOT EXISTS (SELECT 1 FROM essentials.office_holders_as_of(DATE '2027-01-04') h2 WHERE h2.office_id = pl.office_id AND h2.politician_id IS DISTINCT FROM pl.new_pid);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0565 V3: Cannizzaro is not the only holder on 2027-01-04'; END IF;

  -- V4: Cannizzaro holds no current office today (she shows only from 2027-01-04).
  SELECT count(*) INTO n FROM _ca_0565_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.new_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0565 V4: Cannizzaro holds % current office(s) today', n; END IF;

  -- V5: the office is still unflagged, and is no longer awaiting its 2026 winner.
  SELECT count(*) INTO n FROM _ca_0565_plan pl JOIN essentials.offices o ON o.id = pl.office_id
   WHERE NOT o.is_vacant AND o.vacant_since IS NULL
     AND NOT EXISTS (SELECT 1 FROM essentials.office_pending_winner w WHERE w.office_id = pl.office_id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0565 V5: the office is flagged vacant or still awaits its 2026 winner'; END IF;

  -- V6: the Governor office's terms are exactly as before (Ford's Governor term is not this file's).
  SELECT count(*) INTO n FROM (
    (SELECT t.id, t.politician_id, t.term_start, t.term_end, t.how_ended
       FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
       JOIN essentials.districts dd ON dd.id = o.district_id
      WHERE upper(o.representing_state) = 'NV' AND dd.district_type = 'STATE_EXEC' AND o.title = 'Governor'
     EXCEPT SELECT * FROM _ca_0565_gov)
    UNION ALL
    (SELECT * FROM _ca_0565_gov
     EXCEPT SELECT t.id, t.politician_id, t.term_start, t.term_end, t.how_ended
       FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
       JOIN essentials.districts dd ON dd.id = o.district_id
      WHERE upper(o.representing_state) = 'NV' AND dd.district_type = 'STATE_EXEC' AND o.title = 'Governor')) x;
  IF n <> 0 OR (SELECT count(*) FROM _ca_0565_gov) = 0 THEN
    RAISE EXCEPTION 'CA_0565 V6: the Governor office''s terms changed (% row(s) differ) or were never read', n;
  END IF;

  -- V7: drift unchanged in all three parts against the reading taken in this file before the write.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0565_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged OR dr.total <> b.total THEN
    RAISE EXCEPTION 'CA_0565 V7: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  RAISE NOTICE 'CA_0565: NV Attorney General Ford to 2027-01-03, Cannizzaro from 2027-01-04; drift unchanged at % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
