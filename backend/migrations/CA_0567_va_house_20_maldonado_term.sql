-- CA_0567 — Virginia, a follow-up from task 2.9 (CA_0563): House of Delegates District 20 gets the term of the member
-- who held it before Sonia Vásquez Luna, Michelle Lopes Maldonado, from 2024-01-10 through her last day, 2026-05-31.
--
-- Task: .planning/todos/2026-12-06-bill-history-2-9-followups.md, item A6 (Virginia half).
--
-- WHY IT WAS NEVER WRITTEN
--   319 (va_delegates, committed 2026-06-09, after she left) seeded the 100 House seats from the sitting members only. Its
--   header: "HD-20: Michelle Maldonado resigned May 31, 2026; no replacement seated; seeded as is_vacant=true,
--   is_active=false". It wrote House 20 with the placeholder politician "Vacant" (a8996e30-a386-45b5-8157-5d39b56a726f,
--   external_id -5120020) and no row for her. The 1459 backfill copied that placeholder into office_terms; 1465 deleted
--   the placeholder term (a placeholder never held the seat) and left the seat termless and flagged. CA_0563 filled the
--   seat with Vásquez Luna from 2026-11-05 and wrote nothing for Maldonado ("Out (not written; for the record)").
--   She has NO politician row (below), so nothing anywhere records her service.
--
-- DECISION — CREATE A ROW FOR HER: an office_terms row needs a politician, and the seat's history (office_holders_as_of)
--   is empty before 2026-11-05 without one. She is a real former member of this seat on the House's own record, not a
--   placeholder. Written is_active = true, as every outgoing member is (Sharon A. Ray in CA_0564, D. J. Swearingen after
--   CA_0556): she has a profile and no current seat. full_name 'Michelle Lopes Maldonado' as the House Clerk prints it;
--   first 'Michelle', last 'Maldonado' (the House files and cites her as "Maldonado": the 2024 minutes' committee lists
--   say "Maldonado", and the history database's session rosters sort her between Lopez and March). No party, external
--   id or other column is written (as for Ray). The placeholder "Vacant" (a8996e30-...) is not touched (P3 and V6 pin it).
--
-- 🔴 ONLY HER HOUSE 20 SERVICE IS WRITTEN — FROM 2024-01-10, NOT 2022.
--   The history database's "2022 – May 31, 2026" covers two districts. Its service table (history.house.virginia.gov/
--   members/10005, read 2026-12-06), "Session / District / District Number":
--     2022  County of Prince William (part); City of Manassas                   50
--     2023  County of Prince William (part); City of Manassas                   50
--     2024  County of Prince William (part); Cities of Manassas and Manassas Park 20
--     2025  (same)                                                               20
--     2026  (same)                                                               20
--   Virginia redrew its House districts for the 2023 election. Our House 20 (geo_id 51020, State House District 20) is the
--   CURRENT district; the old District 50 of 2022-23 is not an office we hold, and our House District 50 (geo_id 51050) is
--   the current, different District 50 (Thomas C. Wright, Jr., read 2026-12-06), so nothing of 2022-23 is written there
--   either. Second source: InsideNoVa / WTOP 2026-05-05: "has represented the 20th House District since 2024. She
--   represented the 50th District from 2022-24."
--
-- SOURCES, READ 2026-12-06
--   * Start, 2024-01-10. Va. Code § 24.2-215 (law.lis.virginia.gov/vacode/title24.2/chapter2/section24.2-215/): "The
--     members of the House of Delegates shall be elected at the general election in November 1995, and every two years
--     thereafter for terms of two years, to begin on the second Wednesday in January succeeding their election." Elected
--     November 2023, so the term begins the second Wednesday of January 2024: 2024-01-10. (Va. Const. art. IV § 3 sets
--     only the election day, not the term start.) The House's own record agrees to the day: the history database's 2024
--     session (history.house.virginia.gov/sessions/271) "Start Date: January 10, 2024", and the House Minutes for
--     Wednesday, January 10, 2024 (house.vga.virginia.gov/proxy/minutes_vga_day?id=1809): "Communication received:
--     Department of Elections (Certifications of Members-elect) ... Members-elect sworn in", with "Maldonado" in that
--     day's committee assignments (Privileges and Elections; Courts of Justice; Labor and Commerce; Communications,
--     Technology and Innovation). Statute day, session opening and oath day are the same day, so no choice is made.
--   * Continuous service. The history database's session rosters for 2024, 2025 and 2026 (sessions 271, 272, 273) list
--     "Michelle Lopes Maldonado County of Prince William (part); Cities of Manassas and Manassas Park". One row covers
--     both House 20 terms (2024-25 and 2026-27), as one person holding one seat without a break (as CA_0564 did for Ray).
--   * End, 2026-05-31. History database: "Sessions Served: 2022 - May 31, 2026". InsideNoVa / WTOP 2026-05-05
--     ("Virginia Del. Michelle Maldonado to resign May 31"): "stepping down from her seat ... effective May 31". Read as her
--     last day served (Chris's ruling, 2026-12-06), as CA_0563 did.
-- So: one term, 2024-01-10 to 2026-05-31, start_precision 'day', how_started 'elected', how_ended 'resigned'.
--
-- FIT: House 20 holds one term today, Vásquez Luna's from 2026-11-05 (open; 43c7cb68-d39b-4586-9113-9d90ea67c354).
--   Maldonado's ends 2026-05-31, so they do not overlap; 2026-06-01 to 2026-11-04 stays an empty span with no row. No
--   earlier holder is recorded on this office (319 seeded it in 2026), so nothing before 2024 is crossed.
--   office_terms_no_overlap would refuse an overlap anyway; P2 checks the seat is as read. House 20 is not in
--   offices_missing_terms (Vásquez Luna's term), so drift does not move.
-- Seated by a plain INSERT, not seat_officeholder: the helper closes the open predecessor at p_term_start - 1, and the
--   open term here (Vásquez Luna's) is the successor, not the predecessor.
--
-- PEOPLE AND OTHER OFFICES
--   No row has the name guard's key (lower(btrim(first_name)), lower(btrim(last_name))) = ('michelle', 'maldonado'),
--   active or not; the looser match (first name 'mich%' with a last name containing maldonado or lopes, or full_name
--   'michelle%maldonado%' or '%lopes maldonado%') returns no one (read 2026-12-06). Control: the same shape asked for
--   'mark%' + maldonado returns 1 (Mark A. Maldonado). The surname-only read returns other people (Mark A., Manuel,
--   Carmen Irene Maldonado González, Joseph Lopes, and campaign-committee rows), none of them her. So she is new, and
--   holds no other office in our data (no politician row means no term anywhere). No race row exists for her (new
--   person), so the incumbency guard's scope is empty (1 planned, 0 with a race row); House 20 has no race rows.
--
-- WHAT THIS FILE OVERWRITES: nothing. House 20's office row (is_vacant false, vacant_since NULL, read 2026-12-06) and
--   Vásquez Luna's term are unchanged. 1 politician row and 1 office_terms row are added.
--
-- OTHER CHANGES: none. Only 1465 and CA_0563 name House 20 among the migrations (grep of migrations/ for 43387a09, both
--   applied); the 4 open PRs (1871, 1731, 1710, 1281, read 2026-12-06) change no migration and none names the office.
--
-- DRIFT (offices_missing_terms, total / flagged / unflagged): 264 / 29 / 235 read 2026-12-06. Unchanged by this file.
--   V5 compares with the values read inside this transaction before any write, not with these numbers.
--
-- STATUS: APPLIED to prod 2026-12-07 00:39Z (scripts/apply-migration-file.mjs, after merging master). Read back the same
--   minute: House 20 holds Maldonado 2024-01-10..2026-05-31 (elected, resigned) and Vásquez Luna from 2026-11-05;
--   office_holders_as_of(2025-06-01) = Maldonado, 2026-08-01 = nobody; drift 264 / 29 / 235.
--
-- ROLLBACK: delete the office_terms row and then the politician row whose source ends 'CA_0567'.
--
-- CONTROLS: each a rolled-back dry run with one tamper, each failing on its own gate's message; list and tool in
--   .planning/research/bill-history/2-9/va/followups/controls_followups.py.

BEGIN;

CREATE TEMP TABLE _ca_0567_maldonado (
  pid uuid NOT NULL, office_id uuid NOT NULL, full_name text NOT NULL, first_name text NOT NULL, last_name text NOT NULL,
  term_start date NOT NULL, term_end date NOT NULL, src text NOT NULL
) ON COMMIT DROP;
INSERT INTO _ca_0567_maldonado VALUES
  ('2d985f2a-5823-443b-a8a9-b3dc3a0cd9fd'::uuid, '43387a09-85fe-45a9-b2d8-84e0c2fa0971'::uuid,
   'Michelle Lopes Maldonado', 'Michelle', 'Maldonado', DATE '2024-01-10', DATE '2026-05-31',
   'Virginia House of Delegates, read 2026-12-06. Start: Va. Code § 24.2-215 (terms "to begin on the second Wednesday in January succeeding their election"; elected November 2023 -> 2024-01-10); House Clerk history database, 2024 session (history.house.virginia.gov/sessions/271): "Start Date: January 10, 2024"; House Minutes, Wednesday, January 10, 2024 (house.vga.virginia.gov/proxy/minutes_vga_day?id=1809): "Members-elect sworn in". District: history database member page (history.house.virginia.gov/members/10005), service by session: District 50 in 2022 and 2023, District 20 in 2024, 2025 and 2026 (only the District 20 service is written here). End: same page, "Sessions Served: 2022 - May 31, 2026"; InsideNoVa / WTOP 2026-05-05: resigning "effective May 31" (last day served). CA_0567');

CREATE TEMP TABLE _ca_0567_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P4: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  -- P1: the pinned office is the Virginia House of Delegates District 20 seat.
  SELECT count(*) INTO n FROM _ca_0567_maldonado m
    JOIN essentials.offices o ON o.id = m.office_id AND upper(o.representing_state) = 'VA' AND o.title = 'Delegate'
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = 'STATE_LOWER'
                                AND dd.label = 'State House District 20' AND dd.geo_id = '51020';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0567 P1: the pinned office is not VA House of Delegates District 20'; END IF;

  -- P2: House 20 is unflagged and holds exactly one term: Vásquez Luna's, open, from 2026-11-05.
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.id = '43387a09-85fe-45a9-b2d8-84e0c2fa0971'::uuid AND NOT o.is_vacant AND o.vacant_since IS NULL
     AND (SELECT count(*) FROM essentials.office_terms ot WHERE ot.office_id = o.id) = 1
     AND EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = o.id AND ot.id = '43c7cb68-d39b-4586-9113-9d90ea67c354'::uuid
                   AND ot.politician_id = '004e999f-3a9c-434e-ac40-172879917caf'::uuid AND ot.term_start = DATE '2026-11-05' AND ot.term_end IS NULL);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0567 P2: House 20 is not as the header records (one term, Vásquez Luna, open, from 2026-11-05)'; END IF;

  -- P3: Maldonado is new: uuid unused, no row on the name guard's key or the looser match, active or not.
  SELECT count(*) INTO n FROM _ca_0567_maldonado m
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = m.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p
                      WHERE (lower(btrim(p.first_name)) LIKE 'mich%'
                             AND (lower(p.last_name) LIKE '%maldonado%' OR lower(p.last_name) LIKE '%lopes%'))
                         OR p.full_name ILIKE 'michelle%maldonado%' OR p.full_name ILIKE '%lopes maldonado%');
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0567 P3: Michelle Lopes Maldonado is not new (her uuid is used, or a row named Michelle Maldonado exists)'; END IF;
  -- P3: the inactive placeholder "Vacant" (319) is as read, and holds no term.
  SELECT count(*) INTO n FROM essentials.politicians p
   WHERE p.id = 'a8996e30-a386-45b5-8157-5d39b56a726f'::uuid AND p.full_name = 'Vacant' AND NOT p.is_active AND p.external_id = -5120020
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.politician_id = p.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0567 P3: the House 20 placeholder "Vacant" (a8996e30) is not as read'; END IF;

  -- P4: before, the VA House holds 100 seats and the Senate 40.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'VA' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 100 THEN RAISE EXCEPTION 'CA_0567 P4: VA House has % held seats before, expected 100', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'VA' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 40 THEN RAISE EXCEPTION 'CA_0567 P4: VA Senate has % held seats before, expected 40', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: Maldonado only.
CREATE TEMP TABLE _ca_0567_people ON COMMIT DROP AS SELECT pid AS politician_id FROM _ca_0567_maldonado;

-- @incumbency-decision: gated — writes one closed House 20 term for Michelle Lopes Maldonado (2024-01-10 to 2026-05-31), a new person with no race row; the guard checks none in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0567_people);

-- House 20: Michelle Lopes Maldonado, 2024-01-10 to 2026-05-31.
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT pid, full_name, first_name, last_name, true, src, 'manual' FROM _ca_0567_maldonado
ON CONFLICT (id) DO NOTHING;   -- P3 has already refused a used uuid; V6 checks the row

INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, how_started, how_ended, source)
SELECT office_id, pid, term_start, term_end, 'day', 'elected', 'resigned', src FROM _ca_0567_maldonado;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0567_people;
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

-- V2-V6: the end state (numbered as CA_0564; there is no V1, nothing is vacated). V2 (who holds the seat, today and in history) runs before V3 (the term's exact shape), so a
-- tamper on the dates reaches the history check instead of being caught by the shape check first.
DO $$
DECLARE n int; dr record; b record; v_pid uuid := (SELECT pid FROM _ca_0567_maldonado);
BEGIN
  -- V2: today House 20 is Vásquez Luna's and Maldonado holds no current seat; history answers Maldonado on 2025-06-01
  -- and on 2024-01-10 (first day), nobody on 2024-01-09 or 2026-08-01.
  SELECT count(*) INTO n FROM essentials.office_current_holder och
   WHERE och.office_id = '43387a09-85fe-45a9-b2d8-84e0c2fa0971'::uuid AND och.politician_id = '004e999f-3a9c-434e-ac40-172879917caf'::uuid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0567 V2: House 20''s current holder is no longer Vásquez Luna'; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder och WHERE och.politician_id = v_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0567 V2: Maldonado holds % current seat(s)', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2025-06-01') h
   WHERE h.office_id = '43387a09-85fe-45a9-b2d8-84e0c2fa0971'::uuid AND h.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0567 V2: office_holders_as_of(2025-06-01) does not name Maldonado for House 20'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2024-01-10') h
   WHERE h.office_id = '43387a09-85fe-45a9-b2d8-84e0c2fa0971'::uuid AND h.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0567 V2: office_holders_as_of(2024-01-10) does not name Maldonado for House 20 on her first day'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2024-01-09') h
   WHERE h.office_id = '43387a09-85fe-45a9-b2d8-84e0c2fa0971'::uuid AND h.politician_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0567 V2: office_holders_as_of(2024-01-09) names % holder(s) for House 20; her District 50 service is not this office', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-08-01') h
   WHERE h.office_id = '43387a09-85fe-45a9-b2d8-84e0c2fa0971'::uuid AND h.politician_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0567 V2: office_holders_as_of(2026-08-01) names % holder(s) for House 20; it sat empty', n; END IF;

  -- V3: House 20 holds exactly two terms: Maldonado's as planned, and Vásquez Luna's unchanged; she has no other term.
  SELECT count(*) INTO n FROM _ca_0567_maldonado m JOIN essentials.office_terms ot ON ot.politician_id = m.pid
   WHERE ot.office_id = m.office_id AND ot.term_start = m.term_start AND ot.term_end = m.term_end
     AND ot.start_precision = 'day' AND ot.how_started = 'elected' AND ot.how_ended = 'resigned' AND ot.source = m.src;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0567 V3: Maldonado''s House 20 term is not 2024-01-10 to 2026-05-31 (day, elected, resigned) as planned'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot
   WHERE ot.office_id = '43387a09-85fe-45a9-b2d8-84e0c2fa0971'::uuid
     AND (ot.politician_id = v_pid
          OR (ot.id = '43c7cb68-d39b-4586-9113-9d90ea67c354'::uuid AND ot.politician_id = '004e999f-3a9c-434e-ac40-172879917caf'::uuid
              AND ot.term_start = DATE '2026-11-05' AND ot.term_end IS NULL))
     AND (SELECT count(*) FROM essentials.office_terms o2 WHERE o2.office_id = ot.office_id) = 2;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0567 V3: House 20 does not hold exactly Maldonado''s term and Vásquez Luna''s unchanged term'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot WHERE ot.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0567 V3: Maldonado has % term rows, expected 1', n; END IF;

  -- V4: the VA House still holds 100 seats and the Senate 40.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'VA' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 100 THEN RAISE EXCEPTION 'CA_0567 V4: VA House has % held seats after, expected 100', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'VA' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 40 THEN RAISE EXCEPTION 'CA_0567 V4: VA Senate has % held seats after, expected 40', n; END IF;

  -- V5: drift unchanged (compared with the values read in this transaction before any write).
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0567_drift;
  IF dr.total <> b.total OR dr.flagged <> b.flagged OR dr.unflagged <> b.unflagged THEN
    RAISE EXCEPTION 'CA_0567 V5: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  -- V6: Maldonado exists, active, named as planned; the placeholder "Vacant" is untouched and still termless.
  SELECT count(*) INTO n FROM _ca_0567_maldonado m JOIN essentials.politicians p ON p.id = m.pid
   WHERE p.is_active AND p.full_name = m.full_name AND p.first_name = m.first_name AND p.last_name = m.last_name;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0567 V6: Michelle Lopes Maldonado does not exist as planned'; END IF;
  SELECT count(*) INTO n FROM essentials.politicians p
   WHERE p.id = 'a8996e30-a386-45b5-8157-5d39b56a726f'::uuid AND p.full_name = 'Vacant' AND NOT p.is_active AND p.external_id = -5120020
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.politician_id = p.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0567 V6: the House 20 placeholder "Vacant" (a8996e30) changed'; END IF;

  RAISE NOTICE 'CA_0567: VA House 20 Maldonado 2024-01-10..2026-05-31 written; House 100 + Senate 40 held; drift % / % / % -> % / % / %', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
