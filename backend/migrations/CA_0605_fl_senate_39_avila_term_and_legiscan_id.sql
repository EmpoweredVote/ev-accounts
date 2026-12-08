-- CA_0605 — Florida State Senate District 39: the term of the member who held it, Bryan Avila, from 2022-11-09 through
-- his resignation on 2026-08-25, and his LegiScan id (17173), paired by seat. The seat stays vacant, as it is today.
--
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-73).
-- STATUS: APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (scripts/apply-migration-file.mjs,
--   after merging master; drift 264 / 29 / 235 -> 263 / 28 / 235). Then his votes were filled from disk, no LegiScan
--   query: legiscan-member-fill.ts --from-disk for 2135 (0 -> 771 votes; 24 cosponsor rows offered, 7 sponsors filled)
--   and 2220 (0 -> 685; 10 offered, 5 filled); legiscan-disk-import.ts --apply re-run for the specials (no
--   legiscan_dataset_state row, so the fill tool refuses them): 2204 289 -> 291, 2212 570 -> 573, 2259 305 -> 310,
--   2260 4,146 -> 4,172, 2266 927 -> 932 (+2 cosponsor rows). Read back by politician_id: 771 / 2 / 3 / 685 / 5 / 26 / 5
--   = 1,497, equal to his vote-file entries in each session.
-- Task: bill-history task 73 (.planning/todos/2026-12-08-bill-history-73-fl-sd39-no-office-term.md), a follow-up of task
-- 56 (FL special sessions), which found that office 8716c4f7-9da4-44d2-af89-c79bbf1be35a has no office_terms row.
--
-- WHAT WAS WRONG, AND WHAT WAS NOT
--   The seat was NOT hidden from voters. It is flagged vacant and dated (is_vacant = true, vacant_since 2026-08-26), so
--   it sits in the FLAGGED bucket of offices_missing_terms (a declared vacancy, not drift) and address search shows it as
--   vacant, which is true today. CA_0540 (task 2.9) checked it on 2026-12-06 and left it as is.
--   What was missing is its history: no politician row for Bryan Avila exists, so nothing recorded that he held the seat
--   from 2022 to 2026, office_holders_as_of() answered "nobody" for every date, and the LegiScan seat rule refused his
--   votes in the held FL sessions ("nobody we hold sits or sat in upper 39", tasks 55 and 56).
--
-- WHO HOLDS SD-39 TODAY — SOURCES, CURL 2026-12-08 (saved in .planning/research/bill-history/73-fl-sd39/web/)
--   * www.flsenate.gov/Senators/ (2026-2028 list, 40 rows): District 39 "Vacant"; /Senators/2026-2028/S39: "Vacant",
--     District 39. So nobody holds it today. (CA_0540: special election 2027-01-26 primary / 2027-04-06 general.)
--   * /Senators/2024-2026/S39: "Senator Bryan Avila", "Party: Republican", "Resigned 8/25/2026", "District 39 consisted
--     of part of Miami-Dade county"; Florida Senate Service: 2022-2024, 2024-2026; committee assignments end 8/25/2026.
--   * /Senators/2022-2024/S39: "Senator Bryan Avila", "District 39 consisted of part of Miami-Dade county"; earliest
--     committee assignment 11/22/2022.
--   * /Senators/2020-2022/S39 is Ana Maria Rodriguez, "District 39 consisted of Monroe county and part of Miami-Dade
--     county": the district before the 2022 redistricting, a different district. Nothing before 2022 is written here.
--
-- THE DATES
--   * Start 2022-11-09. Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election."
--     The general election was 2022-11-08. The Legislature dates the change from the day after: CA_0540 read the House
--     rosters (2022: 11/09/22; 2024: 11/06/24; 2026: 11/04/26), and Avila's own House page agrees from the other side —
--     flhouse.gov details.aspx?MemberId=4615&LegislativeTermId=89 (curl 2026-12-08): "Bryan Avila", "District: 111 --
--     Republican", roles "12/18/2020 - 11/8/2022". So his House service ended 2022-11-08 and his Senate service began
--     2022-11-09. 'day' precision, as CA_0540 wrote the 2026-11-04 Senate starts on the same convention.
--   * One continuous term through the 2024 re-election (one person, one seat, no break), as CA_0567 and CA_0564 did.
--   * End 2026-08-25, his last day served ("Resigned 8/25/2026", read as CA_0540 read it). The seat's existing
--     vacant_since 2026-08-26 is the first empty day, which agrees.
--
-- HOW IT IS WRITTEN: the helpers, not hand-written term rows.
--   seat_officeholder(office, Avila, 2022-11-09, …) — the office holds no term, so the helper closes nothing and inserts
--   one open term. Then vacate_office(office, 2026-08-26, …, 'resigned') closes it at 2026-08-25 and re-sets the flag
--   it already carries (is_vacant = true; vacant_since = COALESCE(vacant_since, …) keeps 2026-08-26).
--
-- PEOPLE: he is new, and no duplicate is created.
--   No politician row has the name guard's key ('bryan', 'avila'); the looser reads (first name 'bry%' or 'bri%' with a
--   last name containing 'avila'; full_name '%bryan%avila%') return no one (read 2026-12-08). The surname-only read
--   returns other people (Victor, Jesse Jr, Alejandra, Laura Avila; Anamarie Avila Farias; campaign-committee rows),
--   none a Florida legislator. LegiScan id 17173 is on no politician (the id map, read 2026-12-08), and no FL Open
--   States extract exists on disk, so no Open States id is written. Written is_active = true (as every outgoing member
--   is: Maldonado CA_0567, Ray CA_0564); full_name 'Bryan Avila', first 'Bryan', last 'Avila', as the Senate prints
--   him. No party (our FL senators carry none; party lives on races), no external_id.
--
-- THE LEGISCAN ID (17173), PAIRED BY SEAT (ADR 0009: a secondary id, by seat, never by name alone)
--   EVIDENCE (no LegiScan query; people and vote files from the local copies under
--   .planning/research/legiscan-cache/datasets/FL-<session>/):
--     1. LegiScan person 17173, "Bryan Avila", role Sen, district SD-039, party R, in every held FL session file
--        (2135, 2204, 2212, 2220, 2259, 2260, 2266).
--     2. The Senate's own pages above name "Senator Bryan Avila", District 39, for 2022-2024 and 2024-2026.
--     3. His LegiScan votes in the held sessions run 2025-01-28 (2204) to 2026-06-02 (2266), 1,497 member votes, all
--        inside the term written here; LegiScan also shows him as Rep HD-111 in the earlier sessions 1469-1917, which
--        matches his House page.
--   🔴 THE IMPORTER'S OWN SEAT RULE (pairLegiscanPerson) WOULD SAY "no trusted Open States id yet" for him, because it
--   requires one. That condition guards against a stale seat. Here the seat is written in this same file from the
--   Senate's own pages, which name him, so the Senate's roster stands in for the Open States check (decision recorded in
--   the task file for Chris). The map row is 'seat'.
--
-- WHAT THIS FILE OVERWRITES
--   Nothing in substance. Office 8716c4f7 before (read 2026-12-08): is_vacant = true, vacant_since 2026-08-26 00:00+00,
--   description NULL. vacate_office writes is_vacant = true and keeps vacant_since (COALESCE), so the row ends as it
--   started; V4 asserts it. Added: 1 politician row, 1 office_terms row, 1 legislative_politician_id_map row.
--
-- DRIFT (offices_missing_terms, total / flagged / unflagged): 264 / 29 / 235 read 2026-12-08. The office leaves the
--   view because it now holds a (closed) term: expected 263 / 28 / 235. UNFLAGGED does not move. V5 compares with the
--   values read inside this transaction before any write, not with these numbers.
--
-- OTHER CHANGES: no other migration names this office (grep of migrations/ for 8716c4f7, 2026-12-08).
--
-- ROLLBACK (in this order):
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND id_value = '17173' AND source LIKE '%(CA_0605)';
--   then delete his filled rows in the FL sessions (legislative_votes / bill sponsors by politician_id, sessions 2135 2204
--   2212 2220 2259 2260 2266), then
--   DELETE FROM essentials.office_terms WHERE politician_id = '78701f3f-cfac-4508-8db7-53ee8f54b8d7';
--   DELETE FROM essentials.politicians WHERE id = '78701f3f-cfac-4508-8db7-53ee8f54b8d7';
--   (the office's flag needs nothing: it is unchanged).
--
-- AFTER APPLY: legiscan-member-fill.ts --from-disk --people 17173 for sessions 2135,2204,2212,2220,2259,2260,2266.
--
-- CONTROLS: each a rolled-back dry run with one tamper, watched failing on its own gate's message; list in the task file.

BEGIN;

CREATE TEMP TABLE _ca_0605_avila (
  pid uuid NOT NULL, office_id uuid NOT NULL, full_name text NOT NULL, first_name text NOT NULL, last_name text NOT NULL,
  term_start date NOT NULL, first_vacant date NOT NULL, legiscan_id text NOT NULL, first_vote date NOT NULL,
  last_vote date NOT NULL, src text NOT NULL, vac_src text NOT NULL
) ON COMMIT DROP;
INSERT INTO _ca_0605_avila VALUES
  ('78701f3f-cfac-4508-8db7-53ee8f54b8d7'::uuid, '8716c4f7-9da4-44d2-af89-c79bbf1be35a'::uuid,
   'Bryan Avila', 'Bryan', 'Avila', DATE '2022-11-09', DATE '2026-08-26', '17173', DATE '2025-01-28', DATE '2026-06-02',
   'The Florida Senate, read 2026-12-08: www.flsenate.gov/Senators/2022-2024/S39 and /Senators/2024-2026/S39, "Senator Bryan Avila", District 39 (part of Miami-Dade county), Florida Senate Service 2022-2024 and 2024-2026. Start: Fla. Const. art. III, sec. 15(d) ("Members of the legislature shall take office upon election"; general election 2022-11-08) and the Legislature''s own dating from the day after; his House page (flhouse.gov details.aspx?MemberId=4615&LegislativeTermId=89, District 111) ends his House roles 11/8/2022. CA_0605',
   'The Florida Senate, read 2026-12-08: /Senators/2024-2026/S39 "Resigned 8/25/2026" (last day served); /Senators/2026-2028/S39 "Vacant". CA_0605');

CREATE TEMP TABLE _ca_0605_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  -- P1: the pinned office is the Florida State Senate District 39 seat.
  SELECT count(*) INTO n FROM _ca_0605_avila a
    JOIN essentials.offices o ON o.id = a.office_id AND upper(o.representing_state) = 'FL' AND o.title = 'Senator'
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = 'STATE_UPPER'
                                AND dd.label = 'State Senate District 39' AND dd.geo_id = '12039';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0605 P1: the pinned office is not FL State Senate District 39'; END IF;

  -- P2: SD-39 holds no term and is flagged vacant from 2026-08-26.
  SELECT count(*) INTO n FROM _ca_0605_avila a JOIN essentials.offices o ON o.id = a.office_id
   WHERE o.is_vacant AND o.vacant_since::date = a.first_vacant
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = o.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0605 P2: SD-39 is not as the header records (no term; flagged vacant from 2026-08-26)'; END IF;

  -- P3: Avila is new: uuid unused, no row on the name guard's key or the looser match, active or not.
  SELECT count(*) INTO n FROM _ca_0605_avila a
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = a.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p
                      WHERE ((lower(btrim(p.first_name)) LIKE 'bry%' OR lower(btrim(p.first_name)) LIKE 'bri%')
                             AND lower(p.last_name) LIKE '%avila%')
                         OR p.full_name ILIKE '%bryan%avila%');
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0605 P3: Bryan Avila is not new (his uuid is used, or a row named Bryan Avila exists)'; END IF;

  -- P4: LegiScan id 17173 is on no politician.
  SELECT count(*) INTO n FROM _ca_0605_avila a JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = a.legiscan_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0605 P4: LegiScan id % is already on % politician row(s)', (SELECT legiscan_id FROM _ca_0605_avila), n; END IF;

  -- P5: before, the FL Senate has 40 seats and 39 held.
  SELECT count(och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'FL' AND dd.district_type = 'STATE_UPPER';
  IF n <> 39 THEN RAISE EXCEPTION 'CA_0605 P5: FL Senate has % held seats before, expected 39', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: Avila only.
CREATE TEMP TABLE _ca_0605_people ON COMMIT DROP AS SELECT pid AS politician_id FROM _ca_0605_avila;

-- @incumbency-decision: gated — writes one closed SD-39 term for Bryan Avila (2022-11-09 to 2026-08-25), a new person with no race row; the guard checks none in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0605_people);

-- The person.
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT pid, full_name, first_name, last_name, true, src, 'manual' FROM _ca_0605_avila
ON CONFLICT (id) DO NOTHING;   -- P3 has already refused a used uuid; V6 checks the row

-- The term: seat from 2022-11-09 (no predecessor on this office, so nothing is closed), then vacate on 2026-08-26.
SELECT essentials.seat_officeholder(a.office_id, a.pid, a.term_start, a.src, 'elected', 'day') FROM _ca_0605_avila a;
SELECT essentials.vacate_office(a.office_id, a.first_vacant, a.vac_src, 'resigned') FROM _ca_0605_avila a;

-- The LegiScan id, by seat.
INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), a.pid, 'legiscan', a.legiscan_id, now(),
       'seat: LegiScan FL people files 2135 2204 2212 2220 2259 2260 2266: Bryan Avila, Sen SD-039; flsenate.gov/Senators/2022-2024/S39 and 2024-2026/S39 (read 2026-12-08): Senator Bryan Avila, District 39; votes 2025-01-28..2026-06-02 inside his SD-39 term (CA_0605)',
       'seat'
  FROM _ca_0605_avila a
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = a.legiscan_id);

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0605_people;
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

-- V1-V6: the end state. V1 (who holds the seat, today and in history) runs before V2 (the term's exact shape), so a
-- tamper on the dates reaches the history check instead of being caught by the shape check first.
DO $$
DECLARE n int; dr record; b record;
  v_pid uuid := (SELECT pid FROM _ca_0605_avila);
  v_off uuid := (SELECT office_id FROM _ca_0605_avila);
BEGIN
  -- V1: today SD-39 has no holder and Avila holds no current seat; history answers Avila on 2022-11-09 (first day),
  -- 2025-03-04 and 2026-08-25 (last day), nobody on 2022-11-08 or 2026-08-26.
  SELECT count(och.politician_id) INTO n FROM essentials.office_current_holder och WHERE och.office_id = v_off;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0605 V1: SD-39 has % current holder(s); it is vacant', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder och WHERE och.politician_id = v_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0605 V1: Avila holds % current seat(s)', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2022-11-09') h WHERE h.office_id = v_off AND h.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0605 V1: office_holders_as_of(2022-11-09) does not name Avila for SD-39 on his first day'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2025-03-04') h WHERE h.office_id = v_off AND h.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0605 V1: office_holders_as_of(2025-03-04) does not name Avila for SD-39'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-08-25') h WHERE h.office_id = v_off AND h.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0605 V1: office_holders_as_of(2026-08-25) does not name Avila for SD-39 on his last day'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2022-11-08') h WHERE h.office_id = v_off AND h.politician_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0605 V1: office_holders_as_of(2022-11-08) names % holder(s) for SD-39; the old District 39 is not this office', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-08-26') h WHERE h.office_id = v_off AND h.politician_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0605 V1: office_holders_as_of(2026-08-26) names % holder(s) for SD-39; it is empty from that day', n; END IF;

  -- V2: SD-39 holds exactly one term, Avila's, 2022-11-09 to 2026-08-25 (day, elected, resigned); he has no other term.
  SELECT count(*) INTO n FROM _ca_0605_avila a JOIN essentials.office_terms ot ON ot.politician_id = a.pid
   WHERE ot.office_id = a.office_id AND ot.term_start = a.term_start AND ot.term_end = a.first_vacant - 1
     AND ot.start_precision = 'day' AND ot.how_started = 'elected' AND ot.how_ended = 'resigned'
     AND ot.source = a.src || ' | vacated: ' || a.vac_src;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0605 V2: Avila''s SD-39 term is not 2022-11-09 to 2026-08-25 (day, elected, resigned) as planned'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot WHERE ot.office_id = v_off;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0605 V2: SD-39 holds % term rows, expected 1', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot WHERE ot.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0605 V2: Avila has % term rows, expected 1', n; END IF;

  -- V3: the FL Senate still has 39 held seats.
  SELECT count(och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'FL' AND dd.district_type = 'STATE_UPPER';
  IF n <> 39 THEN RAISE EXCEPTION 'CA_0605 V3: FL Senate has % held seats after, expected 39', n; END IF;

  -- V4: the office's flag is unchanged: vacant from 2026-08-26.
  SELECT count(*) INTO n FROM _ca_0605_avila a JOIN essentials.offices o ON o.id = a.office_id
   WHERE o.is_vacant AND o.vacant_since::date = a.first_vacant;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0605 V4: SD-39 is no longer flagged vacant from 2026-08-26'; END IF;

  -- V5: drift — the office leaves the flagged bucket; UNFLAGGED unchanged (values read in this transaction before any write).
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0605_drift;
  IF dr.total <> b.total - 1 OR dr.flagged <> b.flagged - 1 OR dr.unflagged <> b.unflagged THEN
    RAISE EXCEPTION 'CA_0605 V5: drift % / % / % -> % / % / % (expected total and flagged -1, unflagged unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  -- V6: Avila exists, active, named as planned; exactly one 'seat' LegiScan row for 17173, on him, and he holds no other.
  SELECT count(*) INTO n FROM _ca_0605_avila a JOIN essentials.politicians p ON p.id = a.pid
   WHERE p.is_active AND p.full_name = a.full_name AND p.first_name = a.first_name AND p.last_name = a.last_name;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0605 V6: Bryan Avila does not exist as planned'; END IF;
  SELECT count(*) INTO n FROM _ca_0605_avila a JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND (m.id_value = a.legiscan_id OR m.politician_id = a.pid);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0605 V6: % LegiScan rows touch id 17173 or Avila, expected exactly 1', n; END IF;
  SELECT count(*) INTO n FROM _ca_0605_avila a JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = a.legiscan_id AND m.politician_id = a.pid
     AND m.match_method = 'seat' AND m.source LIKE '%(CA_0605)';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0605 V6: LegiScan 17173 is not one seat row on Avila'; END IF;

  -- V7: the seat rule's dates: he held SD-39 on the first and the last date LegiScan records a vote by him.
  SELECT count(*) INTO n FROM _ca_0605_avila a JOIN essentials.office_terms ot ON ot.politician_id = a.pid AND ot.office_id = a.office_id
   WHERE ot.term_start <= a.first_vote AND ot.term_end >= a.last_vote;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0605 V7: Avila''s SD-39 term does not cover his LegiScan votes (2025-01-28 .. 2026-06-02)'; END IF;

  RAISE NOTICE 'CA_0605: FL SD-39 Avila 2022-11-09..2026-08-25 + LegiScan 17173 (seat); seat vacant; FL Senate 39 held; drift % / % / % -> % / % / %', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
