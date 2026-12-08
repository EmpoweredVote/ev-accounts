-- CA_0619 — Manatee County (FL) Board of County Commissioners: District 1's history and its new holder, and District 6's
-- new holder. Carol Ann Felts held District 1 from 2024-11-19 until she died on 2026-02-24; the seat was empty from
-- 2026-02-25; Elizabeth Arnold took it on 2026-11-17. On the same day Tara Poulton took District 6 (At-Large) from Jason
-- Bearden, whose term this file closes at 2026-11-16.
--
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-fl-last).
-- STATUS: APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (scripts/apply-migration-file.mjs, after
--   CI on PR #2004 was green; drift 252 / 17 / 235 -> 251 / 16 / 235). Read back: the board's 7 current holders match the
--   county board page.
-- Task: bill-history task 76 (.planning/todos/2026-12-08-bill-history-76-vacancy-without-departed-term.md), its one seat
-- left undone (the state:fl claim was held when night-76 reached it). Office 3c0680a2-6420-4f63-b92a-79e321de2001 was
-- flagged vacant from 2026-02-24 by CC_0010, with no office_terms row: the FLAGGED bucket of offices_missing_terms.
--
-- WHAT WAS WRONG
--   * District 1 showed voters an empty seat. It has been held since 2026-11-17 (below), so address search was stale.
--   * District 1 had no history: CC_0010 deliberately did not write Felts' term (its header and ROSTERS.md, "What was
--     deliberately NOT written": FL-2 wrote no predecessor terms either). CA_0605 (task 73) and task 76 now write them.
--   * District 6 still showed Jason Bearden. Found while confirming District 1 on the same county pages. Not drift (the
--     seat had a term), but wrong today; same source, same day, so it is fixed here (decision recorded in the task file).
--
-- SOURCES, CURL 2026-12-08 (saved in .planning/research/bill-history/76/fl/web/)
--   * mymanatee.org/government/government-information/board-of-county-commissioners (bocc.html): "District 1 / Elizabeth
--     Arnold", "District 2 / Amanda Ballard", "District 3 / Tal Siddique / BOCC Chairperson", "District 4 / Mike Rahn",
--     "District 5 / Dr. Bob McCann", "At Large District / Tara Poulton", "At Large District / George Kruse".
--   * …/commissioners-detail/elizabeth-arnold: <title> "Elizabeth Arnold", "Commissioner Elizabeth Arnold - District 1",
--     "elected to the Manatee County Board of County Commissioners in November 2026, representing District 1".
--   * …/commissioners-detail/tara-poulton: "Commissioner Tara Poulton - District Six At-Large", "elected … in November
--     2026, representing District 6 (At-Large)".
--   * County news release, published Nov 17, 2026, "Manatee County Welcomes Two New Commissioners, Celebrates Reelection of
--     Two Incumbents" (news-2026-11-17-new-commissioners.html): "MANATEE COUNTY, FL (November 17, 2026) – … during a
--     swearing-in ceremony Tuesday morning … Newly elected Commissioners Elizabeth Arnold (District 1) and Tara Poulton
--     (At-Large, District 6) took their oaths of office alongside returning Commissioners Amanda Ballard (District 2) and
--     Mike Rahn (District 4), who were reelected". (Ballard and Rahn keep their open terms: one continuous term.)
--   * Executive Order 26-76, flgov.com/eog/sites/default/files/executive-orders/2026/EO%2026-76.pdf (EO-26-76.pdf), signed
--     2026-03-24: "Carol Ann Felts, District 1 Commissioner on the Board of County Commissioners, Manatee County, passed
--     away on February 24, 2026"; "a vacancy exists". The Governor did not appoint (CC_0010; the seat went to the 2026
--     ballot as a two-year term).
--   * Your Observer, 2024-11-19, "Newly elected Manatee County commissioners sworn into office" (observer-2024-11-19.html):
--     "Carol Felts is the new District 1 commissioner"; "sworn in as the District 1 commissioner on Nov. 19". Her
--     predecessor, James Satcher, left in April 2024 (not written: no term of his is held and this file does not reach back).
--
-- THE DATES
--   * Felts 2024-11-19 (sworn in; 'day', 'elected') to 2026-02-24 (she died that day and held the seat on it). First
--     empty day 2026-02-25 (vacant_since is departure + 1; CC_0010 stored the death date, one day early).
--   * Arnold 2026-11-17 ('day', 'elected'), the swearing-in. The seat was empty 2026-02-25 .. 2026-11-16 (no row).
--   * Poulton 2026-11-17 ('day', 'elected'). Bearden's term closes at 2026-11-16, 'term_expired' (elected 2022 to a
--     four-year term; Your Observer 2024: "entering the third year of his four-year term").
--
-- HOW IT IS WRITTEN (the helpers):
--   D1: seat_officeholder(Felts, 2024-11-19) — the office holds no term, nothing is closed; vacate_office(2026-02-25,
--       'died') closes it at 2026-02-24; seat_officeholder(Arnold, 2026-11-17) — Felts' term is already closed, so the
--       helper finds no predecessor and only inserts (the vacancy between them is kept); then is_vacant/vacant_since are
--       cleared (seat_officeholder does not clear them).
--   D6: seat_officeholder(Poulton, 2026-11-17) closes Bearden's open term at 2026-11-16 with how_ended 'term_expired'.
--
-- PEOPLE: all three are new (read 2026-12-08): no politician row with surname Felts, Poulton, or an Arnold with first name
--   E/L/B (only Larry Arnold, and two California committee rows "FELTS FOR ELK GROVE…", "JOENS-POULTON FOR…"). Written
--   is_active = true (as every departed member in CA_0605/CA_0616/CA_0617), no party (CC_0010 records none), no
--   external_id. Names as the county prints them: 'Carol Ann Felts', 'Elizabeth Arnold', 'Tara Poulton'.
--
-- WHAT THIS FILE OVERWRITES (old values, read 2026-12-08):
--   * offices 3c0680a2-6420-4f63-b92a-79e321de2001 (District 1): is_vacant = true, vacant_since = 2026-02-24 00:00+00,
--     description NULL  ->  is_vacant = false, vacant_since NULL.
--   * office_terms e9ff8a7a-b603-4684-8b32-d1dcfdccf5e3 (Bearden, District 6 office 1d6edac4-6b3d-4775-bb22-f06640171e34):
--     term_start 2022-11-01 ('month', 'elected'), term_end NULL, how_ended NULL, source 'mymanatee-bearden-bio-2026-08-28'
--     ->  term_end 2026-11-16, how_ended 'term_expired' (start and source unchanged).
--   Added: 3 politicians, 3 office_terms rows.
--
-- DRIFT (offices_missing_terms, total / flagged / unflagged): 252 / 17 / 235 read 2026-12-08. Expected 251 / 16 / 235.
--   V5 compares with the values read inside this transaction before any write.
--
-- OTHER MIGRATIONS NAMING THESE OFFICES: CC_0010 (creates them, flags District 1). grep of migrations/ for 3c0680a2 and
--   1d6edac4: none.
--
-- ROLLBACK (in this order):
--   DELETE FROM essentials.office_terms WHERE politician_id IN ('51357ad8-0a1b-41d5-9e3c-1fae5b9d77b3',
--     'ea646383-bf44-444e-88e4-abe69a0d4582', 'c2bc37d4-e37c-4e51-9869-6aa2020a0bf9');
--   UPDATE essentials.office_terms SET term_end = NULL, how_ended = NULL WHERE id = 'e9ff8a7a-b603-4684-8b32-d1dcfdccf5e3';
--   UPDATE essentials.offices SET is_vacant = true, vacant_since = '2026-02-24'::timestamptz
--    WHERE id = '3c0680a2-6420-4f63-b92a-79e321de2001';
--   DELETE FROM essentials.politicians WHERE id IN ('51357ad8-0a1b-41d5-9e3c-1fae5b9d77b3',
--     'ea646383-bf44-444e-88e4-abe69a0d4582', 'c2bc37d4-e37c-4e51-9869-6aa2020a0bf9');
--
-- CONTROLS: each a rolled-back dry run with one tamper, watched failing on its own gate's message; list in the task file.

BEGIN;

CREATE TEMP TABLE _ca_0619 (
  role text NOT NULL, pid uuid NOT NULL, office_id uuid NOT NULL, full_name text NOT NULL, first_name text NOT NULL,
  last_name text NOT NULL, term_start date NOT NULL, src text NOT NULL
) ON COMMIT DROP;
INSERT INTO _ca_0619 VALUES
  ('felts', '51357ad8-0a1b-41d5-9e3c-1fae5b9d77b3'::uuid, '3c0680a2-6420-4f63-b92a-79e321de2001'::uuid,
   'Carol Ann Felts', 'Carol', 'Felts', DATE '2024-11-19',
   'Your Observer 2024-11-19, yourobserver.com/news/2024/nov/19/manatee-commissioners-sworn-in/ (read 2026-12-08): "Carol Felts is the new District 1 commissioner", sworn in Nov. 19. CA_0619'),
  ('arnold', 'ea646383-bf44-444e-88e4-abe69a0d4582'::uuid, '3c0680a2-6420-4f63-b92a-79e321de2001'::uuid,
   'Elizabeth Arnold', 'Elizabeth', 'Arnold', DATE '2026-11-17',
   'Manatee County news release 2026-11-17 "Manatee County Welcomes Two New Commissioners" (mymanatee.org, read 2026-12-08): Elizabeth Arnold (District 1) took the oath of office Tuesday 2026-11-17; county board page lists her for District 1. CA_0619'),
  ('poulton', 'c2bc37d4-e37c-4e51-9869-6aa2020a0bf9'::uuid, '1d6edac4-6b3d-4775-bb22-f06640171e34'::uuid,
   'Tara Poulton', 'Tara', 'Poulton', DATE '2026-11-17',
   'Manatee County news release 2026-11-17 "Manatee County Welcomes Two New Commissioners" (mymanatee.org, read 2026-12-08): Tara Poulton (At-Large, District 6) took the oath of office Tuesday 2026-11-17; county board page lists her At Large. CA_0619');

CREATE TEMP TABLE _ca_0619_k ON COMMIT DROP AS SELECT
  '3c0680a2-6420-4f63-b92a-79e321de2001'::uuid AS d1, '1d6edac4-6b3d-4775-bb22-f06640171e34'::uuid AS d6,
  'e9ff8a7a-b603-4684-8b32-d1dcfdccf5e3'::uuid AS bearden_term, '472543fd-e529-421e-9270-b0316358410a'::uuid AS bearden,
  '80f23717-7b7c-415e-aa26-1a75eff20e9a'::uuid AS board, DATE '2026-02-25' AS felts_first_vacant,
  'Executive Order 26-76 (flgov.com, signed 2026-03-24, read 2026-12-08): "Carol Ann Felts, District 1 Commissioner … passed away on February 24, 2026". Last day 2026-02-24. CA_0619'::text AS vac_src;

CREATE TEMP TABLE _ca_0619_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P6: the world is what the header says, before anything is written.
DO $$
DECLARE n int; k record;
BEGIN
  SELECT * INTO k FROM _ca_0619_k;
  -- P1: the two pinned offices are Manatee BOCC District 1 and District 6 (At-Large).
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE o.chamber_id = k.board AND c.name = 'Board of County Commissioners' AND upper(o.representing_state) = 'FL'
     AND ((o.id = k.d1 AND o.title = 'Commissioner, District 1') OR (o.id = k.d6 AND o.title = 'Commissioner, District 6 (At-Large)'));
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0619 P1: the pinned offices are not Manatee BOCC District 1 and District 6 (At-Large)'; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
   WHERE o.id = k.d1 AND d.label = 'Manatee County Commissioner District 1' AND d.geo_id = 'manatee-fl-commissioner-district-1';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0619 P1: District 1 office is not on the Manatee District 1 district'; END IF;

  -- P2: District 1 holds no term and is flagged vacant from 2026-02-24, no description.
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.id = k.d1 AND o.is_vacant AND o.vacant_since = '2026-02-24'::timestamptz AND o.description IS NULL
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = o.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0619 P2: District 1 is not as the header records (no term; flagged vacant from 2026-02-24)'; END IF;

  -- P3: District 6 holds exactly one term, Bearden's, open, as the header records.
  SELECT count(*) INTO n FROM essentials.office_terms ot
   WHERE ot.office_id = k.d6 AND ot.id = k.bearden_term AND ot.politician_id = k.bearden AND ot.term_start = DATE '2022-11-01'
     AND ot.term_end IS NULL AND ot.how_ended IS NULL AND ot.source = 'mymanatee-bearden-bio-2026-08-28';
  IF n <> 1 OR (SELECT count(*) FROM essentials.office_terms WHERE office_id = k.d6) <> 1 THEN
    RAISE EXCEPTION 'CA_0619 P3: District 6 does not hold exactly Bearden''s open term as the header records';
  END IF;

  -- P4: the three people are new: uuids unused, no row with their names.
  SELECT count(*) INTO n FROM _ca_0619 a WHERE EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = a.pid);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0619 P4: % planned uuid(s) already used', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians p
   WHERE (p.first_name ILIKE 'carol%' AND p.last_name ILIKE '%felts%') OR p.full_name ILIKE '%carol%felts%'
      OR (p.first_name ILIKE 'eliz%' AND p.last_name ILIKE '%arnold%') OR p.full_name ILIKE '%eliz%arnold%'
      OR (p.first_name ILIKE 'tara%' AND p.last_name ILIKE '%poulton%') OR p.full_name ILIKE '%tara%poulton%';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0619 P4: % politician row(s) already carry the name Carol Felts, Elizabeth Arnold or Tara Poulton', n; END IF;

  -- P5: before, the board has 7 seats and 6 held.
  SELECT count(och.politician_id) INTO n FROM essentials.offices o JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE o.chamber_id = k.board;
  IF n <> 6 OR (SELECT count(*) FROM essentials.offices WHERE chamber_id = k.board) <> 7 THEN
    RAISE EXCEPTION 'CA_0619 P5: Manatee BOCC has % held seats before, expected 6 of 7', n;
  END IF;
END $$;

-- Everyone whose office_terms this file writes: the three new people and Bearden.
CREATE TEMP TABLE _ca_0619_people ON COMMIT DROP AS
SELECT pid AS politician_id FROM _ca_0619 UNION SELECT bearden FROM _ca_0619_k;

-- @incumbency-decision: gated — writes Felts' closed District 1 term, seats Arnold (D1) and Poulton (D6) from 2026-11-17, closes Bearden's D6 term at 2026-11-16; Manatee holds no race rows; the guard checks none in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0619_people);

-- The people.
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT pid, full_name, first_name, last_name, true, src, 'manual' FROM _ca_0619
ON CONFLICT (id) DO NOTHING;   -- P4 has already refused a used uuid; V6 checks the rows

-- District 1: Felts from 2024-11-19, vacated on 2026-02-25 (died), then Arnold from 2026-11-17; clear the flag.
SELECT essentials.seat_officeholder(a.office_id, a.pid, a.term_start, a.src, 'elected', 'day') FROM _ca_0619 a WHERE a.role = 'felts';
SELECT essentials.vacate_office(k.d1, k.felts_first_vacant, k.vac_src, 'died') FROM _ca_0619_k k;
SELECT essentials.seat_officeholder(a.office_id, a.pid, a.term_start, a.src, 'elected', 'day') FROM _ca_0619 a WHERE a.role = 'arnold';
UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL WHERE id = (SELECT d1 FROM _ca_0619_k);

-- District 6: Poulton from 2026-11-17; the helper closes Bearden's term at 2026-11-16 ('term_expired').
SELECT essentials.seat_officeholder(a.office_id, a.pid, a.term_start, a.src, 'elected', 'day', 'term_expired') FROM _ca_0619 a WHERE a.role = 'poulton';

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0619_people;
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
DECLARE n int; dr record; b record; k record;
  v_felts   uuid := (SELECT pid FROM _ca_0619 WHERE role = 'felts');
  v_arnold  uuid := (SELECT pid FROM _ca_0619 WHERE role = 'arnold');
  v_poulton uuid := (SELECT pid FROM _ca_0619 WHERE role = 'poulton');
BEGIN
  SELECT * INTO k FROM _ca_0619_k;
  -- V1: today D1 is Arnold and D6 is Poulton. History: D1 Felts on 2024-11-19 and 2026-02-24, nobody on 2024-11-18,
  -- 2026-02-25 or 2026-11-16, Arnold on 2026-11-17; D6 Bearden on 2026-11-16, Poulton on 2026-11-17.
  SELECT count(*) INTO n FROM essentials.office_current_holder och
   WHERE (och.office_id = k.d1 AND och.politician_id = v_arnold) OR (och.office_id = k.d6 AND och.politician_id = v_poulton);
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0619 V1: today''s holders are not Arnold (D1) and Poulton (D6)'; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder och WHERE och.politician_id IN (v_felts, k.bearden);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0619 V1: Felts or Bearden still holds % current seat(s)', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2024-11-19') h WHERE h.office_id = k.d1 AND h.politician_id = v_felts;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0619 V1: office_holders_as_of(2024-11-19) does not name Felts for D1 on her first day'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-02-24') h WHERE h.office_id = k.d1 AND h.politician_id = v_felts;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0619 V1: office_holders_as_of(2026-02-24) does not name Felts for D1 on her last day'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2024-11-18') h WHERE h.office_id = k.d1 AND h.politician_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0619 V1: office_holders_as_of(2024-11-18) names % holder(s) for D1; Felts began 2024-11-19', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-02-25') h WHERE h.office_id = k.d1 AND h.politician_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0619 V1: office_holders_as_of(2026-02-25) names % holder(s) for D1; it was empty from that day', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-11-16') h WHERE h.office_id = k.d1 AND h.politician_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0619 V1: office_holders_as_of(2026-11-16) names % holder(s) for D1; it was empty until 2026-11-17', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-11-17') h WHERE h.office_id = k.d1 AND h.politician_id = v_arnold;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0619 V1: office_holders_as_of(2026-11-17) does not name Arnold for D1'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-11-16') h WHERE h.office_id = k.d6 AND h.politician_id = k.bearden;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0619 V1: office_holders_as_of(2026-11-16) does not name Bearden for D6 on his last day'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-11-17') h WHERE h.office_id = k.d6 AND h.politician_id = v_poulton;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0619 V1: office_holders_as_of(2026-11-17) does not name Poulton for D6'; END IF;

  -- V2: the term rows are exactly as planned.
  SELECT count(*) INTO n FROM _ca_0619 a JOIN essentials.office_terms ot ON ot.politician_id = a.pid
   WHERE a.role = 'felts' AND ot.office_id = k.d1 AND ot.term_start = DATE '2024-11-19' AND ot.term_end = DATE '2026-02-24'
     AND ot.start_precision = 'day' AND ot.how_started = 'elected' AND ot.how_ended = 'died'
     AND ot.source = a.src || ' | vacated: ' || k.vac_src;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0619 V2: Felts'' D1 term is not 2024-11-19 to 2026-02-24 (day, elected, died) as planned'; END IF;
  SELECT count(*) INTO n FROM _ca_0619 a JOIN essentials.office_terms ot ON ot.politician_id = a.pid
   WHERE a.role IN ('arnold', 'poulton') AND ot.office_id = a.office_id AND ot.term_start = DATE '2026-11-17' AND ot.term_end IS NULL
     AND ot.start_precision = 'day' AND ot.how_started = 'elected' AND ot.how_ended IS NULL AND ot.source = a.src;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0619 V2: Arnold''s and Poulton''s terms are not open from 2026-11-17 (day, elected) as planned'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot
   WHERE ot.id = k.bearden_term AND ot.politician_id = k.bearden AND ot.term_start = DATE '2022-11-01'
     AND ot.term_end = DATE '2026-11-16' AND ot.how_ended = 'term_expired' AND ot.source = 'mymanatee-bearden-bio-2026-08-28';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0619 V2: Bearden''s D6 term is not closed at 2026-11-16 (term_expired) with start and source unchanged'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot WHERE ot.office_id = k.d1;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0619 V2: D1 holds % term rows, expected 2', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot WHERE ot.office_id = k.d6;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0619 V2: D6 holds % term rows, expected 2', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot WHERE ot.politician_id IN (v_felts, v_arnold, v_poulton);
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0619 V2: the three new people have % term rows, expected 3', n; END IF;

  -- V3: the board now has all 7 seats held, the other five holders unchanged.
  SELECT count(och.politician_id) INTO n FROM essentials.offices o JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE o.chamber_id = k.board;
  IF n <> 7 THEN RAISE EXCEPTION 'CA_0619 V3: Manatee BOCC has % held seats after, expected 7', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE o.chamber_id = k.board AND o.id NOT IN (k.d1, k.d6)
     AND och.politician_id IN ('9a5ba4af-b368-45a3-aaa2-ccdc66197034', '232cf97b-09a9-4cf6-8913-e767b9d09a11',
                               'ce28e398-7169-4a53-ad01-dd2afd00fce7', '8f1b66d0-68ef-4e21-9f66-45fced3d0b90',
                               'e831875e-c406-4b9e-9180-f420446622bf');
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0619 V3: the other five seats are not held by Ballard, Siddique, Rahn, McCann, Kruse (% found)', n; END IF;

  -- V4: D1's flag is cleared; D6 was never flagged.
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.id IN (k.d1, k.d6) AND NOT o.is_vacant AND o.vacant_since IS NULL AND o.description IS NULL;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0619 V4: D1 or D6 is still flagged vacant (or carries a description)'; END IF;

  -- V5: drift — D1 leaves the flagged bucket; UNFLAGGED unchanged (values read in this transaction first).
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0619_drift;
  IF dr.total <> b.total - 1 OR dr.flagged <> b.flagged - 1 OR dr.unflagged <> b.unflagged THEN
    RAISE EXCEPTION 'CA_0619 V5: drift % / % / % -> % / % / % (expected total and flagged -1, unflagged unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  -- V6: the three people exist as planned.
  SELECT count(*) INTO n FROM _ca_0619 a JOIN essentials.politicians p ON p.id = a.pid
   WHERE p.is_active AND p.full_name = a.full_name AND p.first_name = a.first_name AND p.last_name = a.last_name
     AND p.data_source = 'manual' AND p.external_id IS NULL;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0619 V6: % of 3 new people exist as planned', n; END IF;

  RAISE NOTICE 'CA_0619: Manatee D1 Felts 2024-11-19..2026-02-24, vacant to 2026-11-16, Arnold from 2026-11-17; D6 Bearden to 2026-11-16, Poulton from 2026-11-17; board 7/7 held; drift % / % / % -> % / % / %', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
