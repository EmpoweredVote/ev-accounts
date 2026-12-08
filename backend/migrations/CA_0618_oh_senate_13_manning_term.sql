-- CA_0618 — Ohio Senate District 13: the term of the member who held it, Nathan H. Manning, from 2023-01-01 through his
-- resignation effective 11:59 p.m. 2026-08-02, and his Open States and LegiScan ids, paired by seat. The seat stays vacant,
-- as it is today.
--
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-76).
-- STATUS: APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (scripts/apply-migration-file.mjs; drift
--   253 / 18 / 235 -> 252 / 17 / 235). Then LegiScan 2190 (2025-2026) filled from our bucket copy, no LegiScan query:
--   votes 0 -> 289, 5 cosponsor rows offered, 50 primary sponsors filled. Task 87 (2026-12-08): OH 135 (2023-2024, merged,
--   LegiScan 2033) re-run with openstates-merge.ts and the three earlier rollback files: +296 Open States votes, 31 primary
--   sponsors (NULL -> him), 122 cosponsor links, all his and nothing else changed (rollback:
--   .planning/research/bill-history/87/oh/). His LegiScan-only 2033 rows (--add-only 16982) are NOT filled: the 2033
--   dataset is neither on disk nor in the legiscan-datasets bucket.
-- Task: bill-history task 76 (.planning/todos/2026-12-08-bill-history-76-vacancy-without-departed-term.md), a follow-up of
-- task 73 (CA_0605), which listed office d98b176d-3fe5-4535-9003-e20a547b3897 among the offices with no office_terms row.
-- Also: the STATUS line of CA_0616 (MO) is brought up to date in this PR (its 2026 votes were filled after it merged).
--
-- WHAT WAS WRONG, AND WHAT WAS NOT
--   The seat was NOT hidden from voters: it is flagged vacant from 2026-08-03 (CA_0564 dated it from Manning's letter),
--   so it sits in the FLAGGED bucket of offices_missing_terms (a declared vacancy, not drift). What was missing is its
--   history: no politician row for Manning exists (CC_0131 created Senate 13 vacant), so office_holders_as_of() answered
--   "nobody" for 2023-2026 and the LegiScan seat rule refused his votes in the held 2025-2026 session (2190).
--
-- SOURCES (Legislative Information System, search-prod.lis.state.oh.us, curl 2026-12-08; saved in
-- .planning/research/bill-history/76/web/ and web/oh/)
--   * Today: api/v2/general_assembly_136/legislators/?format=json: lpid sen_district_13, lastname "Vacant", district 13,
--     active true; sen_manning_nathan_1 "Nathan H. Manning", district 13, active false. Nobody else holds 13. (Ohio fills a
--     Senate vacancy by election by the Senate members of the party; none has been made.) So the seat is empty today.
--   * Start: Senate Journal, Tuesday, January 3, 2023 (135th GA, first day; .../general_assembly_135/journals/
--     journal_s_20230301/pdf/): the Senators presenting certificates of election include "Thirteenth District –
--     Composed of: Erie (part), Huron (part), Lorain – Nathan H. Manning." That is the 2022-plan district 13 (the
--     office's district). Ohio Const. art. II, sec. 2: a senator's "term of office shall commence on the first day of
--     January next thereafter and continue four years". So 2023-01-01, as CA_0564 dated Sharon Ray's House 66 term.
--     His Senate 13 service from 2019 was in the pre-2022 district and is not written.
--   * End: Senate Journal, Wednesday, August 5, 2026 (136th GA, .../journal_s_20260508/pdf/, pp. 1931-1932), his letter of
--     July 31, 2026: "resignation from the Ohio Senate effective 11:59 P.M. Sunday, August 2nd, 2026" (appointed judge of
--     the Ninth District Court of Appeals); President McColley acknowledges it "effective August 2, 2026". Last day
--     2026-08-02; the stored vacant_since 2026-08-03 (CA_0564) is the first empty day, which agrees.
--   So: one term, 2023-01-01 to 2026-08-02, 'day', 'elected', 'resigned'.
--
-- HOW IT IS WRITTEN: seat_officeholder(office, Manning, 2023-01-01, …) — the office holds no term, so nothing is closed —
--   then vacate_office(office, 2026-08-03, …, 'resigned'), which closes it at 2026-08-02 and keeps the flag and date.
--
-- PEOPLE: he is new. No politician row has first name Nat* and last name Manning, or full name like '%nathan%manning%'
--   (read 2026-12-08; CA_0564 found the same on 2026-12-06). Gayle Manning (OH House 52, LegiScan 12036) is another
--   person. Written is_active = true (as CA_0564 wrote Ray), full_name 'Nathan H. Manning' as the LIS prints him. No
--   party, no external_id. We carry no Ninth District Court of Appeals office, so no other term is written.
--
-- THE IDS, PAIRED BY SEAT (ADR 0009). Neither is on any politician (read 2026-12-08).
--   * Open States ocd-person/d3508136-3927-461f-a2f0-a85665845ab1 (people @ dc7154ac data/oh/retired/Nathan-H-Manning…):
--     upper, district 13, from 2019-01-01 (its end date 2026-08-12 is a scrape date; the Journal's 2026-08-02 is used).
--   * LegiScan 16982 "Nathan Manning", Sen SD-013, in the 2025-2026 dataset (session 2190), read from our own bucket copy
--     legiscan-datasets/OH/2190/7889c285a1f4196a900e078083b227b3.zip (hash = legiscan_dataset_state; no LegiScan query).
--     His 289 votes there run 2025-01-06 to 2026-06-10, inside the term written here (V7).
--
-- WHAT THIS FILE OVERWRITES: nothing. Office d98b176d before (read 2026-12-08): is_vacant = true, vacant_since 2026-08-03
--   00:00+00, description NULL; unchanged after (V4). Added: 1 politician, 1 office_terms row, 2 id-map rows.
--
-- DRIFT (offices_missing_terms, total / flagged / unflagged): expected total and flagged -1, unflagged unchanged (235).
--   V5 compares with the values read inside this transaction before any write.
--
-- OTHER MIGRATIONS NAMING THIS OFFICE: CC_0298, CA_0556, CA_0564 (dates and checks only; grep of migrations/, 2026-12-08).
--
-- ROLLBACK (in this order):
--   delete his filled votes / sponsor rows by politician_id '0dc13245-0035-45dc-b5ec-bcac7f33d5fd' (sessions 2190, 2033), then
--   DELETE FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0618)';
--   DELETE FROM essentials.office_terms WHERE politician_id = '0dc13245-0035-45dc-b5ec-bcac7f33d5fd';
--   DELETE FROM essentials.politicians WHERE id = '0dc13245-0035-45dc-b5ec-bcac7f33d5fd';
--
-- AFTER APPLY: legiscan-member-fill.ts --from-disk (the bucket copy, unzipped) --sessions 2190 --people 16982.
--
-- CONTROLS: each a rolled-back dry run with one tamper, watched failing on its own gate's message; list in the task file.

BEGIN;

CREATE TEMP TABLE _ca_0618 (
  pid uuid NOT NULL, office_id uuid NOT NULL, full_name text NOT NULL, first_name text NOT NULL, last_name text NOT NULL,
  term_start date NOT NULL, first_vacant date NOT NULL, openstates_id text NOT NULL, legiscan_id text NOT NULL,
  first_vote date NOT NULL, last_vote date NOT NULL, src text NOT NULL, vac_src text NOT NULL
) ON COMMIT DROP;
INSERT INTO _ca_0618 VALUES
  ('0dc13245-0035-45dc-b5ec-bcac7f33d5fd'::uuid, 'd98b176d-3fe5-4535-9003-e20a547b3897'::uuid,
   'Nathan H. Manning', 'Nathan', 'Manning', DATE '2023-01-01', DATE '2026-08-03',
   'ocd-person/d3508136-3927-461f-a2f0-a85665845ab1', '16982', DATE '2025-01-06', DATE '2026-06-10',
   'Ohio Senate Journal, Tuesday, January 3, 2023 (135th GA, first day; search-prod.lis.state.oh.us/api/v2/general_assembly_135/journals/journal_s_20230301/pdf/): "Thirteenth District - Composed of: Erie (part), Huron (part), Lorain - Nathan H. Manning" presented a certificate of election. Start: Ohio Const. art. II, sec. 2 (term commences January 1). One term. CA_0618',
   'Ohio Senate Journal, Wednesday, August 5, 2026 (136th GA, journal_s_20260508, pp. 1931-1932): letter "resignation from the Ohio Senate effective 11:59 P.M. Sunday, August 2nd, 2026"; LIS 136th GA legislators: sen_district_13 "Vacant" (read 2026-12-08). Last day 2026-08-02. CA_0618');

CREATE TEMP TABLE _ca_0618_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  -- P1: the pinned office is the OH Senate District 13 seat.
  SELECT count(*) INTO n FROM _ca_0618 a
    JOIN essentials.offices o ON o.id = a.office_id AND upper(o.representing_state) = 'OH' AND o.title = 'Senator'
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = 'STATE_UPPER'
                                AND dd.label = 'State Senate District 13' AND dd.geo_id = '39013';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0618 P1: the pinned office is not OH State Senate District 13'; END IF;

  -- P2: Senate 13 holds no term and is flagged vacant from 2026-08-03.
  SELECT count(*) INTO n FROM _ca_0618 a JOIN essentials.offices o ON o.id = a.office_id
   WHERE o.is_vacant AND o.vacant_since::date = a.first_vacant AND o.description IS NULL
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = o.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0618 P2: Senate 13 is not as the header records (no term; flagged vacant from 2026-08-03)'; END IF;

  -- P3: Manning is new: uuid unused, no Nat* Manning row and no '%nathan%manning%' row, active or not.
  SELECT count(*) INTO n FROM _ca_0618 a
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = a.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p
                      WHERE (lower(btrim(p.first_name)) LIKE 'nat%' AND lower(p.last_name) LIKE '%manning%')
                         OR p.full_name ILIKE '%nathan%manning%' OR p.full_name ILIKE '%nate%manning%');
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0618 P3: Nathan Manning is not new (his uuid is used, or a row named Nathan Manning exists)'; END IF;

  -- P4: neither id is on any politician.
  SELECT count(*) INTO n FROM _ca_0618 a JOIN essentials.legislative_politician_id_map m
      ON (m.id_type = 'openstates' AND m.id_value = a.openstates_id) OR (m.id_type = 'legiscan' AND m.id_value = a.legiscan_id);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0618 P4: % of his ids are already on a politician', n; END IF;

  -- P5: before, the OH Senate has 33 seats and 32 held.
  SELECT count(och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'OH' AND dd.district_type = 'STATE_UPPER';
  IF n <> 32 THEN RAISE EXCEPTION 'CA_0618 P5: OH Senate has % held seats before, expected 32', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: Manning only.
CREATE TEMP TABLE _ca_0618_people ON COMMIT DROP AS SELECT pid AS politician_id FROM _ca_0618;

-- @incumbency-decision: gated — writes one closed OH Senate 13 term for Nathan H. Manning (2023-01-01 to 2026-08-02), a new person with no race row; the guard checks none in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0618_people);

-- The person.
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT pid, full_name, first_name, last_name, true, src, 'manual' FROM _ca_0618
ON CONFLICT (id) DO NOTHING;   -- P3 has already refused a used uuid; V6 checks the row

-- The term: seat from 2023-01-01 (no predecessor on this office, so nothing is closed), then vacate on 2026-08-03.
SELECT essentials.seat_officeholder(a.office_id, a.pid, a.term_start, a.src, 'elected', 'day') FROM _ca_0618 a;
SELECT essentials.vacate_office(a.office_id, a.first_vacant, a.vac_src, 'resigned') FROM _ca_0618 a;

-- The ids, by seat.
INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), a.pid, 'openstates', a.openstates_id, now(),
       'seat: Open States people @dc7154ac data/oh/retired: Nathan Manning, upper 13 from 2019-01-01; Ohio Senate Journals 2023-01-03 and 2026-08-05 (read 2026-12-08): Nathan H. Manning, Thirteenth District, 2023-01-01..2026-08-02 (CA_0618)',
       'seat'
  FROM _ca_0618 a
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'openstates' AND m.id_value = a.openstates_id);
INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), a.pid, 'legiscan', a.legiscan_id, now(),
       'seat: LegiScan OH people file 2190 (bucket copy 7889c285): Nathan Manning, Sen SD-013; his 2190 votes 2025-01-06..2026-06-10 inside his SD-13 term 2023-01-01..2026-08-02 (CA_0618)',
       'seat'
  FROM _ca_0618 a
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'legiscan' AND m.id_value = a.legiscan_id);

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0618_people;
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

-- V1-V7: the end state. V1 (history) runs before V2 (shape), so a tamper on the dates reaches the history check first.
DO $$
DECLARE n int; dr record; b record;
  v_pid uuid := (SELECT pid FROM _ca_0618);
  v_off uuid := (SELECT office_id FROM _ca_0618);
BEGIN
  -- V1: today Senate 13 has no holder and Manning holds no seat; history names him on 2023-01-01, 2025-03-04 and
  -- 2026-08-02; nobody on 2022-12-31 or 2026-08-03.
  SELECT count(och.politician_id) INTO n FROM essentials.office_current_holder och WHERE och.office_id = v_off;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0618 V1: Senate 13 has % current holder(s); it is vacant', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder och WHERE och.politician_id = v_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0618 V1: Manning holds % current seat(s)', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2023-01-01') h WHERE h.office_id = v_off AND h.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0618 V1: office_holders_as_of(2023-01-01) does not name Manning for Senate 13 on his first day'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2025-03-04') h WHERE h.office_id = v_off AND h.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0618 V1: office_holders_as_of(2025-03-04) does not name Manning for Senate 13'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-08-02') h WHERE h.office_id = v_off AND h.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0618 V1: office_holders_as_of(2026-08-02) does not name Manning for Senate 13 on his last day'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2022-12-31') h WHERE h.office_id = v_off AND h.politician_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0618 V1: office_holders_as_of(2022-12-31) names % holder(s) for Senate 13; the 2022-plan seat begins 2023-01-01', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-08-03') h WHERE h.office_id = v_off AND h.politician_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0618 V1: office_holders_as_of(2026-08-03) names % holder(s) for Senate 13; it is empty from that day', n; END IF;

  -- V2: Senate 13 holds exactly one term, his, 2023-01-01 to 2026-08-02 (day, elected, resigned); he has no other term.
  SELECT count(*) INTO n FROM _ca_0618 a JOIN essentials.office_terms ot ON ot.politician_id = a.pid
   WHERE ot.office_id = a.office_id AND ot.term_start = a.term_start AND ot.term_end = a.first_vacant - 1
     AND ot.start_precision = 'day' AND ot.how_started = 'elected' AND ot.how_ended = 'resigned'
     AND ot.source = a.src || ' | vacated: ' || a.vac_src;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0618 V2: Manning''s Senate 13 term is not 2023-01-01 to 2026-08-02 (day, elected, resigned) as planned'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot WHERE ot.office_id = v_off;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0618 V2: Senate 13 holds % term rows, expected 1', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot WHERE ot.politician_id = v_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0618 V2: Manning has % term rows, expected 1', n; END IF;

  -- V3: the OH Senate still has 32 held seats.
  SELECT count(och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'OH' AND dd.district_type = 'STATE_UPPER';
  IF n <> 32 THEN RAISE EXCEPTION 'CA_0618 V3: OH Senate has % held seats after, expected 32', n; END IF;

  -- V4: the office's flag is unchanged: vacant from 2026-08-03, no description.
  SELECT count(*) INTO n FROM _ca_0618 a JOIN essentials.offices o ON o.id = a.office_id
   WHERE o.is_vacant AND o.vacant_since::date = a.first_vacant AND o.description IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0618 V4: Senate 13 is no longer flagged vacant from 2026-08-03'; END IF;

  -- V5: drift — the office leaves the flagged bucket; UNFLAGGED unchanged (values read in this transaction first).
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0618_drift;
  IF dr.total <> b.total - 1 OR dr.flagged <> b.flagged - 1 OR dr.unflagged <> b.unflagged THEN
    RAISE EXCEPTION 'CA_0618 V5: drift % / % / % -> % / % / % (expected total and flagged -1, unflagged unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  -- V6: Manning exists as planned; exactly two id rows touch him or his ids: one seat row for each id, on him.
  SELECT count(*) INTO n FROM _ca_0618 a JOIN essentials.politicians p ON p.id = a.pid
   WHERE p.is_active AND p.full_name = a.full_name AND p.first_name = a.first_name AND p.last_name = a.last_name;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0618 V6: Nathan H. Manning does not exist as planned'; END IF;
  SELECT count(*) INTO n FROM _ca_0618 a JOIN essentials.legislative_politician_id_map m
      ON m.politician_id = a.pid OR (m.id_type = 'openstates' AND m.id_value = a.openstates_id) OR (m.id_type = 'legiscan' AND m.id_value = a.legiscan_id);
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0618 V6: % id rows touch Manning or his ids, expected exactly 2', n; END IF;
  SELECT count(*) INTO n FROM _ca_0618 a JOIN essentials.legislative_politician_id_map m
      ON m.politician_id = a.pid AND m.match_method = 'seat' AND m.source LIKE '%(CA_0618)'
     AND ((m.id_type = 'openstates' AND m.id_value = a.openstates_id) OR (m.id_type = 'legiscan' AND m.id_value = a.legiscan_id));
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0618 V6: Manning does not carry his two ids as seat rows'; END IF;

  -- V7: the seat rule's dates: his term covers the first and last votes LegiScan records for him in 2190.
  SELECT count(*) INTO n FROM _ca_0618 a JOIN essentials.office_terms ot ON ot.politician_id = a.pid AND ot.office_id = a.office_id
   WHERE ot.term_start <= a.first_vote AND ot.term_end >= a.last_vote;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0618 V7: Manning''s Senate 13 term does not cover his LegiScan votes (2025-01-06 .. 2026-06-10)'; END IF;

  RAISE NOTICE 'CA_0618: OH Senate 13 Manning 2023-01-01..2026-08-02 + Open States/LegiScan ids (seat); seat vacant; OH Senate 32 held; drift % / % / % -> % / % / %', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
