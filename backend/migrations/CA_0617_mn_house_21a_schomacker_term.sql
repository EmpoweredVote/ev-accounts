-- CA_0617 — Minnesota House District 21A: the term of the member who held it, Joe Schomacker, from 2023-01-02 through
-- his resignation effective 11:59 p.m. 2026-06-21, and his Open States id, paired by seat. The seat stays vacant, as it is
-- today.
--
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-76).
-- STATUS: APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (scripts/apply-migration-file.mjs; drift
--   254 / 19 / 235 -> 253 / 18 / 235). Votes filled by task 87 (2026-12-08), openstates-import.ts --only-people over the
--   14 loaded MN Open States sessions (routes rebuilt, equal to task 78's): 955 votes (2017-2018 485, 2017s1 15, 2019-2020
--   455), 271 cosponsorships, 102 primary sponsors (NULL -> him); equal to his dump rows. 2023-2024 and 2025-2026 are
--   LegiScan's (1986, 2151) and he holds no LegiScan id: not filled.
-- Task: bill-history task 76 (.planning/todos/2026-12-08-bill-history-76-vacancy-without-departed-term.md), a follow-up of
-- task 73 (CA_0605), which listed office 6de50fb2-4a3d-44e0-84c2-fb8acc5f17af among the offices with no office_terms row.
--
-- WHAT WAS WRONG, AND WHAT WAS NOT
--   The seat was NOT hidden from voters: it is flagged vacant from 2026-06-22 (FLAGGED bucket of offices_missing_terms, a
--   declared vacancy, not drift). What was missing is its history: no politician row for Joe Schomacker exists, so
--   office_holders_as_of() answered "nobody" for 2023-2026.
--
-- SOURCES, CURL 2026-12-08 (saved in .planning/research/bill-history/76/web/)
--   * www.house.mn.gov/members/profile/15367: "Rep. Joe Schomacker", "Resigning effective 11:59 p.m. Sunday, June 21st
--     2026", "(R) District: 21A". The House's 2025-2026 member list still prints him under 21A (it has not dropped him);
--     its "Member-Elect" tab lists Krist Wollum (21A, R), elected 2026-11-03, who takes office in January 2027 and is NOT
--     seated here. Nobody else is listed for 21A. So the seat is empty today.
--   * Legislative Reference Library, www.lrl.mn.gov/legdb/fulldetail?id=15367 (the Legislature's own record): "House
--     2011-2012 (District 22A); House 2013-2022 (District 22A); House 2023-2026 (District 21A)"; 93rd session: District
--     21A, "Term of Office: 1/2/2023 to 1/5/2025"; 94th: District 21A, "Term of Office: 1/6/2025 to 6/21/2026"; "He later
--     announced he would retire effective June 21, 2026."
--
-- THE DATES
--   * Start 2023-01-02, the LRL's "Term of Office" start for 21A (District 22A before 2023 is a different district and
--     is not written). One continuous term through the 2024 re-election (no break: 1/5/2025 then 1/6/2025), as CA_0605.
--     'day' precision, how_started 'elected'. ⚠ The other MN House terms in our data carry no start (term_start NULL,
--     'unknown'); this one is dated because the Legislature publishes it.
--   * End 2026-06-21, his last day (11:59 p.m.). The stored vacant_since 2026-06-22 is the first empty day, which agrees.
--
-- HOW IT IS WRITTEN: seat_officeholder(office, Schomacker, 2023-01-02, …) — the office holds no term, so nothing is closed
--   — then vacate_office(office, 2026-06-22, …, 'resigned'), which closes it at 2026-06-21 and keeps the flag and date.
--
-- PEOPLE: he is new. No politician row has the surname Schomacker (or Wollum), read 2026-12-08. Written is_active = true,
--   full_name 'Joe Schomacker', as the House prints him. No party, no external_id.
--
-- THE OPEN STATES ID, PAIRED BY SEAT (ADR 0009): ocd-person/f08531c2-0974-4606-ab08-f5453ff76edd, Open States people
--   @ dc7154ac data/mn/retired/Joe-Schomacker-…yml: role lower, district 21A, 2023-01-03 to 2026-06-21 (and 22A before
--   2023), the same chamber, district and departure as the LRL record. The id is on no politician (read 2026-12-08).
--   No LegiScan id: MN 2023-2024 (1986) and 2025-2026 (2151) are LegiScan-held, but no copy of those datasets is on disk
--   and no LegiScan query is allowed tonight, so his LegiScan person id cannot be read. Left for later.
--
-- WHAT THIS FILE OVERWRITES: nothing. Office 6de50fb2 before (read 2026-12-08): is_vacant = true, vacant_since 2026-06-22
--   00:00+00, description NULL; unchanged after (V4). Added: 1 politician, 1 office_terms row, 1 id-map row.
--
-- DRIFT (offices_missing_terms, total / flagged / unflagged): 254 / 19 / 235 read 2026-12-08 (after CA_0616). Expected
--   253 / 18 / 235. V5 compares with the values read inside this transaction before any write.
--
-- OTHER MIGRATIONS NAMING THIS OFFICE: none (grep of migrations/ for 6de50fb2, 2026-12-08).
--
-- ROLLBACK (in this order):
--   delete any filled votes / sponsor rows by politician_id '7850edc8-1a57-4b64-a3a3-1f064c3efe5f', then
--   DELETE FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0617)';
--   DELETE FROM essentials.office_terms WHERE politician_id = '7850edc8-1a57-4b64-a3a3-1f064c3efe5f';
--   DELETE FROM essentials.politicians WHERE id = '7850edc8-1a57-4b64-a3a3-1f064c3efe5f';
--
-- CONTROLS: each a rolled-back dry run with one tamper, watched failing on its own gate's message; list in the task file.

BEGIN;

CREATE TEMP TABLE _ca_0617 (
  pid uuid NOT NULL, office_id uuid NOT NULL, full_name text NOT NULL, first_name text NOT NULL, last_name text NOT NULL,
  term_start date NOT NULL, first_vacant date NOT NULL, openstates_id text NOT NULL, src text NOT NULL, vac_src text NOT NULL
) ON COMMIT DROP;
INSERT INTO _ca_0617 VALUES
  ('7850edc8-1a57-4b64-a3a3-1f064c3efe5f'::uuid, '6de50fb2-4a3d-44e0-84c2-fb8acc5f17af'::uuid,
   'Joe Schomacker', 'Joe', 'Schomacker', DATE '2023-01-02', DATE '2026-06-22', 'ocd-person/f08531c2-0974-4606-ab08-f5453ff76edd',
   'Minnesota Legislative Reference Library, www.lrl.mn.gov/legdb/fulldetail?id=15367 (read 2026-12-08): House 2023-2026 (District 21A); Term of Office 1/2/2023 to 1/5/2025 and 1/6/2025 to 6/21/2026. One continuous term. CA_0617',
   'Minnesota House, www.house.mn.gov/members/profile/15367 (read 2026-12-08): "Resigning effective 11:59 p.m. Sunday, June 21st 2026"; LRL: Term of Office to 6/21/2026. Last day 2026-06-21. CA_0617');

CREATE TEMP TABLE _ca_0617_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  -- P1: the pinned office is the MN House District 21A seat.
  SELECT count(*) INTO n FROM _ca_0617 a
    JOIN essentials.offices o ON o.id = a.office_id AND upper(o.representing_state) = 'MN' AND o.title = 'Representative'
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = 'STATE_LOWER'
                                AND dd.label = 'State House District 21A' AND dd.geo_id = '2721A';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0617 P1: the pinned office is not MN State House District 21A'; END IF;

  -- P2: 21A holds no term and is flagged vacant from 2026-06-22.
  SELECT count(*) INTO n FROM _ca_0617 a JOIN essentials.offices o ON o.id = a.office_id
   WHERE o.is_vacant AND o.vacant_since::date = a.first_vacant AND o.description IS NULL
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = o.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0617 P2: 21A is not as the header records (no term; flagged vacant from 2026-06-22)'; END IF;

  -- P3: Schomacker is new: uuid unused, no row with his surname, active or not.
  SELECT count(*) INTO n FROM _ca_0617 a
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = a.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE lower(p.last_name) LIKE '%schomacker%' OR p.full_name ILIKE '%schomacker%');
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0617 P3: Joe Schomacker is not new (his uuid is used, or a row named Schomacker exists)'; END IF;

  -- P4: the Open States id is on no politician.
  SELECT count(*) INTO n FROM _ca_0617 a JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'openstates' AND m.id_value = a.openstates_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0617 P4: Open States id % is already on % politician row(s)', (SELECT openstates_id FROM _ca_0617), n; END IF;

  -- P5: before, the MN House has 134 seats and 133 held.
  SELECT count(och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MN' AND dd.district_type = 'STATE_LOWER';
  IF n <> 133 THEN RAISE EXCEPTION 'CA_0617 P5: MN House has % held seats before, expected 133', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: Schomacker only.
CREATE TEMP TABLE _ca_0617_people ON COMMIT DROP AS SELECT pid AS politician_id FROM _ca_0617;

-- @incumbency-decision: gated — writes one closed MN House 21A term for Joe Schomacker (2023-01-02 to 2026-06-21), a new person with no race row; the guard checks none in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0617_people);

-- The person.
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT pid, full_name, first_name, last_name, true, src, 'manual' FROM _ca_0617
ON CONFLICT (id) DO NOTHING;   -- P3 has already refused a used uuid; V6 checks the row

-- The term: seat from 2023-01-02 (no predecessor on this office, so nothing is closed), then vacate on 2026-06-22.
SELECT essentials.seat_officeholder(a.office_id, a.pid, a.term_start, a.src, 'elected', 'day') FROM _ca_0617 a;
SELECT essentials.vacate_office(a.office_id, a.first_vacant, a.vac_src, 'resigned') FROM _ca_0617 a;

-- The Open States id, by seat.
INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), a.pid, 'openstates', a.openstates_id, now(),
       'seat: Open States people @dc7154ac data/mn/retired: Joe Schomacker, lower 21A 2023-01-03..2026-06-21; LRL fulldetail?id=15367 and house.mn.gov/members/profile/15367 (read 2026-12-08): Rep. Joe Schomacker, District 21A, Term of Office 1/2/2023 to 6/21/2026 (CA_0617)',
       'seat'
  FROM _ca_0617 a
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'openstates' AND m.id_value = a.openstates_id);

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0617_people;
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

-- V1-V6: the end state. V1 (history) runs before V2 (shape), so a tamper on the dates reaches the history check first.
DO $$
DECLARE n int; dr record; b record;
  v_pid uuid := (SELECT pid FROM _ca_0617);
  v_off uuid := (SELECT office_id FROM _ca_0617);
BEGIN
  -- V1: today 21A has no holder and Schomacker holds no seat; history names him on 2023-01-02 (first day), 2025-03-04 and
  -- 2026-06-21 (last day); nobody on 2023-01-01 or 2026-06-22.
  SELECT count(och.politician_id) INTO n FROM essentials.office_current_holder och WHERE och.office_id = v_off;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0617 V1: 21A has % current holder(s); it is vacant', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder och WHERE och.politician_id = v_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0617 V1: Schomacker holds % current seat(s)', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2023-01-02') h WHERE h.office_id = v_off AND h.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0617 V1: office_holders_as_of(2023-01-02) does not name Schomacker for 21A on his first day'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2025-03-04') h WHERE h.office_id = v_off AND h.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0617 V1: office_holders_as_of(2025-03-04) does not name Schomacker for 21A'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-06-21') h WHERE h.office_id = v_off AND h.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0617 V1: office_holders_as_of(2026-06-21) does not name Schomacker for 21A on his last day'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2023-01-01') h WHERE h.office_id = v_off AND h.politician_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0617 V1: office_holders_as_of(2023-01-01) names % holder(s) for 21A; the 2022-plan seat begins 2023-01-02', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-06-22') h WHERE h.office_id = v_off AND h.politician_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0617 V1: office_holders_as_of(2026-06-22) names % holder(s) for 21A; it is empty from that day', n; END IF;

  -- V2: 21A holds exactly one term, his, 2023-01-02 to 2026-06-21 (day, elected, resigned); he has no other term.
  SELECT count(*) INTO n FROM _ca_0617 a JOIN essentials.office_terms ot ON ot.politician_id = a.pid
   WHERE ot.office_id = a.office_id AND ot.term_start = a.term_start AND ot.term_end = a.first_vacant - 1
     AND ot.start_precision = 'day' AND ot.how_started = 'elected' AND ot.how_ended = 'resigned'
     AND ot.source = a.src || ' | vacated: ' || a.vac_src;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0617 V2: Schomacker''s 21A term is not 2023-01-02 to 2026-06-21 (day, elected, resigned) as planned'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot WHERE ot.office_id = v_off;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0617 V2: 21A holds % term rows, expected 1', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot WHERE ot.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0617 V2: Schomacker has % term rows, expected 1', n; END IF;

  -- V3: the MN House still has 133 held seats.
  SELECT count(och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MN' AND dd.district_type = 'STATE_LOWER';
  IF n <> 133 THEN RAISE EXCEPTION 'CA_0617 V3: MN House has % held seats after, expected 133', n; END IF;

  -- V4: the office's flag is unchanged: vacant from 2026-06-22, no description.
  SELECT count(*) INTO n FROM _ca_0617 a JOIN essentials.offices o ON o.id = a.office_id
   WHERE o.is_vacant AND o.vacant_since::date = a.first_vacant AND o.description IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0617 V4: 21A is no longer flagged vacant from 2026-06-22'; END IF;

  -- V5: drift — the office leaves the flagged bucket; UNFLAGGED unchanged (values read in this transaction first).
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0617_drift;
  IF dr.total <> b.total - 1 OR dr.flagged <> b.flagged - 1 OR dr.unflagged <> b.unflagged THEN
    RAISE EXCEPTION 'CA_0617 V5: drift % / % / % -> % / % / % (expected total and flagged -1, unflagged unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  -- V6: Schomacker exists as planned; exactly one id row touches him or his id: the seat Open States row.
  SELECT count(*) INTO n FROM _ca_0617 a JOIN essentials.politicians p ON p.id = a.pid
   WHERE p.is_active AND p.full_name = a.full_name AND p.first_name = a.first_name AND p.last_name = a.last_name;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0617 V6: Joe Schomacker does not exist as planned'; END IF;
  SELECT count(*) INTO n FROM _ca_0617 a JOIN essentials.legislative_politician_id_map m
      ON m.politician_id = a.pid OR (m.id_type = 'openstates' AND m.id_value = a.openstates_id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0617 V6: % id rows touch Schomacker or his Open States id, expected exactly 1', n; END IF;
  SELECT count(*) INTO n FROM _ca_0617 a JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'openstates' AND m.id_value = a.openstates_id AND m.politician_id = a.pid
     AND m.match_method = 'seat' AND m.source LIKE '%(CA_0617)';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0617 V6: the Open States id is not one seat row on Schomacker'; END IF;

  RAISE NOTICE 'CA_0617: MN 21A Schomacker 2023-01-02..2026-06-21 + Open States id (seat); seat vacant; MN House 133 held; drift % / % / % -> % / % / %', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
