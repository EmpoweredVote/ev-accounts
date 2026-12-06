-- CA_0563 — Virginia: fill House of Delegates District 20 (empty since Michelle Lopes Maldonado's last day, 2026-05-31;
-- Sonia Vásquez Luna won the 2026-11-03 special election; the House dates her membership from 2026-11-05).
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (batch 4) found one Virginia seat we show empty that the House fills: District 20. This
-- file fills it. Nobody of ours sits in the seat, and Maldonado was never seated in our data (319 seeded HD-20 vacant), so
-- no term is closed.
--
-- WHO SITS — SOURCES, READ 2026-12-06
--   The House of Delegates member list (house.vga.virginia.gov/members, "Members of the 2026 Virginia House of Delegates")
--   and the Senate of Virginia directory (apps.senate.virginia.gov/Senator/index.php), parsed with the row patterns of
--   pages_va in backend/scripts/legislative-service-check-years.py. Fresh fetch: 100 House rows and 40 Senate rows, one
--   per seat, no seat listed twice and none missing. Compared with our current holder of all 140 seats (date
--   containment today) on surname AND given name: 139 agree (House 91 "Hayes, C. E. (Cliff), Jr." = our "C. E. Hayes,
--   Jr."; the matcher's initials rule misses the nickname, read by hand), and House 20 is empty on our side and held on
--   theirs: "Vásquez Luna, Sonia" (member code H0408). Her member page (house.vga.virginia.gov/members/H0408): "Sonia
--   Vásquez Luna 20th District D - County of Prince William (part); Cities of Manassas and Manassas Park Member Since:
--   November 5, 2026". The task list's row for Virginia is the same one seat. The Senate (40/40) has no change.
--
-- THE DATES
--   Out (not written; for the record): Maldonado's last day served is 2026-05-31. The House Clerk's history database
--   (history.house.virginia.gov/members/10005; the 2026 session list, session 273) prints her service "2022 - May 31,
--   2026". InsideNoVa / WTOP (2026-05-05, "Virginia Del. Michelle Maldonado to resign May 31"): "stepping down ...
--   effective May 31". Read as her last day served (Chris's ruling, 2026-12-06), the seat was vacant from 2026-06-01.
--   Our vacant_since is 2026-05-31 (1465, which copied the "effective" date): one day early. This file clears it because
--   the seat is held again; it does not rewrite it.
--   In: 2026-11-05, the House's own date ("Member Since: November 5, 2026" on her member page). The special election was
--   2026-11-03 (Ballotpedia, "Virginia state legislative special elections, 2026": called for November 3, 2026, filing
--   deadline August 14; Vásquez Luna 16,365, Nate Fritzen 7,083). Ballotpedia's biography says "She assumed office on
--   November 6, 2026"; the two sources differ by a day, and the House's date is used. The House publishes no oath date
--   and no journal entry (the General Assembly is out of session); the House's "Member Since" for Andrew Rice (House 98,
--   special election 2026-03-17) is the election day itself, so the field is the House's record of the start of
--   membership, not a documented oath. Written at day precision because the House prints a day. how_started 'elected'.
--   Certification: Ballotpedia's table still reads "Vote totals may change until results are certified"; the
--   Department of Elections' certification date was not read (its results site needs a browser). term_end is left NULL,
--   as for every other Virginia legislative term we hold; she serves the rest of Maldonado's term, to January 2028.
--
-- SECOND SOURCE FOR THE CHANGE
--   Ballotpedia (special election result, above; "Sonia Vasquez Luna ... Virginia House of Delegates District 20 ...
--   Predecessor: Michelle Maldonado (D)"); elsalvador.com (2026-11-04: "Sonia Vásquez Luna ganó este martes 3 de noviembre
--   un escaño en la Cámara de Delegados de Virginia ... Distrito 20"). The vacancy itself: the House Clerk's history
--   database and InsideNoVa / WTOP (above).
--
-- PEOPLE
--   1 new politician row, full_name 'Sonia Vásquez Luna' as the House prints it (first 'Sonia', last 'Vásquez Luna').
--   external_id is left NULL, as for the CO fill (CA_0559): the House's member code H0408 is not an external_id scheme of
--   ours, and the -51200NN scheme of 319 is held for House 20 by the inactive placeholder "Vacant" (a8996e30-..., retired
--   by 1465), which this file does not touch. No Open States or LegiScan id is written: CA_0531 (task 35) wrote LegiScan
--   ids for 108 of the 139 SITTING Virginia legislators by seat; House 20 was empty then, so it has no LegiScan id there,
--   and nothing in this file touches legislative_politician_id_map.
--   No row has the name guard's key (lower(first_name), lower(last_name)) ('sonia', 'vásquez luna' / 'vasquez luna' /
--   'vázquez luna' / 'vazquez luna' / 'luna' / 'vasquez' / 'vásquez'), active or not, and the looser match (surname
--   containing vasquez / vazquez / luna with a first name 'so%', or 'sonia ... luna|vasquez' in full_name) returns no one
--   (checked 2026-12-06; the same query, asked for 'mar%' + 'gonzalez', returns four people, Maria Gonzalez CO H32
--   among them, as a control). She is new to the Legislature (no DOME row; a Manassas City Council member until
--   2026-12-31), so there is no chamber-mover to reuse. We hold no Manassas city office (the same read returns 16
--   Alexandria offices when asked, as a control), so she holds no other office in our data.
--   Maldonado: no politician row at all (the same search, 'mich%' + 'maldonado', returns no one). She holds no office here.
--   The incumbency guard's scope is Vásquez Luna alone (1 planned, 0 with a race row). House 20 has no race rows (the same
--   read returns 5 rows for an office with races, as a control).
--   No open PR carries a migration (4 open, checked 2026-12-06), and no migration on master changes a Virginia
--   legislative seat after 1465 (CA_0531 writes only id-map rows). P5 checks that the other 139 Virginia legislative
--   terms are still the undated, open terms read before this runs; V4 checks they are unchanged after.
--
-- WHAT THIS FILE OVERWRITES
--   * offices 43387a09-85fe-45a9-b2d8-84e0c2fa0971 (House of Delegates District 20, 'Delegate'), read 2026-12-06:
--     is_vacant true, vacant_since 2026-05-31 (1465), no office_terms row, in offices_missing_terms (flagged).
--     Becomes is_vacant false, vacant_since NULL.
--   No term is changed.
--
-- DRIFT (offices_missing_terms, total / flagged / unflagged): 265 / 30 / 235 read 2026-12-06. House 20 is in that view
--   (flagged), so this file lowers total and flagged by one and leaves unflagged unchanged: 264 / 29 / 235. V6 compares
--   with the values read inside this transaction before any write, not with these numbers.
--
-- STATUS: APPLIED to production 2026-12-06 (apply-migration-file.mjs, after merging master; the apply read 265 / 30 / 235
--   -> 264 / 29 / 235). Re-read of the Legislature after: 140/140 seats match.
--
-- ROLLBACK: delete the 1 term and the 1 politician whose source ends 'CA_0563'; on office 43387a09-... set
--   is_vacant true, vacant_since 2026-05-31.
--
-- CONTROLS
--   * Seat counts: House 99 held before and 100 after; Senate 40 held before and after; 140 distinct people after.
--   * Seats checked by hand on the Legislature's member pages: House 20 (H0408: "Sonia Vásquez Luna 20th District ...
--     Member Since: November 5, 2026"), House 98 (H0407: "Andrew Rice 98th District"; our holder), Senate 15
--     (memberpage.php?id=S134: "Michael J. Jones Democrat, District 15"; our holder).
--   * 20 controls, each a rolled-back dry run with one tamper, each failing on its own gate's message: P1 (plan emptied;
--     the office title), P2 (a term planted on House 20), P3 (an inactive, accented namesake "Sonia Vázquez Luna"), P4
--     (a House seat emptied; a Senate seat emptied), P5 (a VA term dated before the snapshot; a Senate seat re-seated
--     before the snapshot), the incumbency guard (plan emptied; a race row for Vásquez Luna moved onto House 20 on
--     2026-11-20, which needs the politicians INSERT moved above the guard's snapshot because of the foreign key), V1
--     (her start), V2 (her how_started), V3 (House count; Senate count; one person in two seats), V4 (another VA term's
--     source; the placeholder row reactivated), V5 (drift; House 20's vacancy date left), V6 (the new person's name).
--     Tool: .planning/research/bill-history/2-9/va/controls_va.py.

BEGIN;

CREATE TEMP TABLE _ca_0563_plan (
  office_id uuid PRIMARY KEY, seat text NOT NULL, label text NOT NULL, title text NOT NULL,
  old_vacant_since date NOT NULL,
  new_pid uuid NOT NULL, new_full text NOT NULL, new_first text NOT NULL, new_last text NOT NULL,
  term_start date NOT NULL, src text NOT NULL,
  CHECK (term_start > old_vacant_since)
) ON COMMIT DROP;
INSERT INTO _ca_0563_plan VALUES
  ('43387a09-85fe-45a9-b2d8-84e0c2fa0971'::uuid, 'lower-20', 'State House District 20', 'Delegate', DATE '2026-05-31',
   '004e999f-3a9c-434e-ac40-172879917caf'::uuid, 'Sonia Vásquez Luna', 'Sonia', 'Vásquez Luna', DATE '2026-11-05',
   'Virginia House of Delegates, member page house.vga.virginia.gov/members/H0408, read 2026-12-06: "Sonia Vásquez Luna 20th District ... Member Since: November 5, 2026"; the House member list (house.vga.virginia.gov/members, 2026) names her for District 20. Elected at the 2026-11-03 special election (Ballotpedia, Virginia state legislative special elections, 2026; elsalvador.com 2026-11-04). Ballotpedia says she assumed office 2026-11-06; the House''s date is used. Predecessor Michelle Lopes Maldonado served to 2026-05-31 (House Clerk history database, history.house.virginia.gov/members/10005). Serves the rest of the term, to January 2028. CA_0563');

CREATE TEMP TABLE _ca_0563_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- Every Virginia legislative term as it stands before (the other 139 seats): P5 and V5 compare with these.
CREATE TEMP TABLE _ca_0563_pinned ON COMMIT DROP AS
SELECT ot.id, ot.office_id, ot.politician_id, ot.term_start, ot.term_end, ot.how_ended, md5(coalesce(ot.source, '')) src_md5
  FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id JOIN essentials.districts dd ON dd.id = o.district_id
 WHERE upper(o.representing_state) = 'VA' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ca_0563_plan;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0563 P1: plan has % rows, expected 1', n; END IF;

  -- P1: the pinned office is Virginia House of Delegates District 20, flagged vacant since 2026-05-31.
  SELECT count(*) INTO n
    FROM _ca_0563_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'VA' AND o.title = pl.title
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = 'STATE_LOWER' AND dd.label = pl.label
   WHERE o.is_vacant AND o.vacant_since::date = pl.old_vacant_since;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0563 P1: the plan office is not VA House 20 flagged vacant since 2026-05-31'; END IF;

  -- P2: House 20 has no term at all and is in offices_missing_terms.
  SELECT count(*) INTO n FROM _ca_0563_plan pl
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = pl.office_id)
     AND EXISTS (SELECT 1 FROM essentials.offices_missing_terms m WHERE m.office_id = pl.office_id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0563 P2: House 20 is not the seat the header records (no term row, in offices_missing_terms)'; END IF;

  -- P3: the new person is new: uuid unused, and no row (active or not) on the guard's key, accents folded, nor on the
  -- surname's halves.
  SELECT count(*) INTO n FROM _ca_0563_plan pl
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = pl.new_pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p
                      WHERE translate(lower(btrim(p.first_name)), 'áéíóú', 'aeiou') = 'sonia'
                        AND translate(lower(btrim(p.last_name)), 'áéíóú', 'aeiou') IN ('vasquez luna', 'vazquez luna', 'vasquez', 'vazquez', 'luna'));
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0563 P3: the new person is not an unused uuid with no namesake on the guard key'; END IF;

  -- P4: before, the House holds 99 seats (all but 20) and the Senate all 40.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'VA' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 99 THEN RAISE EXCEPTION 'CA_0563 P4: VA House has % held seats before, expected 99', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'VA' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 40 THEN RAISE EXCEPTION 'CA_0563 P4: VA Senate has % held seats before, expected 40', n; END IF;

  -- P5: nobody has changed a Virginia legislative seat since the header was read: the pinned set is the 139 undated,
  -- open terms, one per seat other than House 20.
  SELECT count(*) INTO n FROM _ca_0563_pinned pn
   WHERE pn.term_start IS NULL AND pn.term_end IS NULL AND pn.politician_id IS NOT NULL
     AND pn.office_id NOT IN (SELECT office_id FROM _ca_0563_plan);
  IF n <> 139 OR (SELECT count(*) FROM _ca_0563_pinned) <> 139 OR (SELECT count(DISTINCT office_id) FROM _ca_0563_pinned) <> 139 THEN
    RAISE EXCEPTION 'CA_0563 P5: % of % VA legislative terms are undated and open on 139 seats; another change seated a seat', n, (SELECT count(*) FROM _ca_0563_pinned);
  END IF;
END $$;

-- Everyone whose office_terms this file writes: the incoming member only (no outgoing term is written).
CREATE TEMP TABLE _ca_0563_people ON COMMIT DROP AS
SELECT new_pid AS politician_id FROM _ca_0563_plan;

-- @incumbency-decision: gated — opens House 20 for Sonia Vásquez Luna from 2026-11-05 (new person, no race row); no outgoing term is written, and the guard checks none in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0563_people);

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0563_plan ORDER BY seat;

-- House 20 has no term, so seat_officeholder finds no predecessor and only inserts.
SELECT pl.seat, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.term_start, pl.src, 'elected', 'day', 'resigned')
  FROM _ca_0563_plan pl ORDER BY pl.seat;

-- seat_officeholder does not clear is_vacant: House 20 is held again.
UPDATE essentials.offices o SET is_vacant = false, vacant_since = NULL
  FROM _ca_0563_plan pl WHERE o.id = pl.office_id;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0563_people;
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

-- V1-V6: the end state.
DO $$
DECLARE n int; dr record; b record;
BEGIN
  -- V1: House 20 has exactly one current holder: Vásquez Luna, from 2026-11-05.
  SELECT count(*) INTO n FROM _ca_0563_plan pl
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = ARRAY[pl.new_pid]
     AND (SELECT och.term_start FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = pl.term_start;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0563 V1: House 20 does not name Sonia Vásquez Luna as its one current holder from 2026-11-05'; END IF;

  -- V2: exactly 1 term carries the plan source: Vásquez Luna, planned start, day precision, 'elected', open; it is
  -- House 20's only term.
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0563_plan pl ON pl.office_id = ot.office_id
   WHERE ot.source = pl.src AND ot.politician_id = pl.new_pid AND ot.term_start = pl.term_start
     AND ot.how_started = 'elected' AND ot.term_end IS NULL AND ot.start_precision = 'day'
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0563 V2: % new terms match the plan, expected 1', n; END IF;

  -- V3: the House is whole after (100), the Senate unchanged (40), and nobody holds two seats.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'VA' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 100 THEN RAISE EXCEPTION 'CA_0563 V3: VA House has % held seats after, expected 100', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'VA' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 40 THEN RAISE EXCEPTION 'CA_0563 V3: VA Senate has % held seats after, expected 40', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'VA' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 140 THEN RAISE EXCEPTION 'CA_0563 V3: % distinct people hold the 140 VA seats: someone holds two', n; END IF;

  -- V4: the other 139 Virginia legislative terms are untouched, and the retired placeholder "Vacant" row is still
  -- inactive with no term.
  SELECT count(*) INTO n FROM _ca_0563_pinned pn JOIN essentials.office_terms ot ON ot.id = pn.id
   WHERE ot.office_id = pn.office_id AND ot.politician_id = pn.politician_id
     AND ot.term_start IS NOT DISTINCT FROM pn.term_start AND ot.term_end IS NOT DISTINCT FROM pn.term_end
     AND ot.how_ended IS NOT DISTINCT FROM pn.how_ended AND md5(coalesce(ot.source, '')) = pn.src_md5;
  IF n <> 139 THEN RAISE EXCEPTION 'CA_0563 V4: only % of the 139 other VA legislative terms are unchanged', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians p
   WHERE p.id = 'a8996e30-a386-45b5-8157-5d39b56a726f'::uuid AND NOT p.is_active
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.politician_id = p.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0563 V4: the retired House 20 placeholder row changed'; END IF;

  -- V5: drift falls by one in total and flagged (House 20 leaves offices_missing_terms), unflagged unchanged; compared
  -- with the values read in this transaction before any write. House 20 is no longer flagged.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0563_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged - 1 OR dr.total <> b.total - 1 THEN
    RAISE EXCEPTION 'CA_0563 V5: drift % / % / % -> % / % / % (expected total and flagged down 1, unflagged unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE id IN (SELECT office_id FROM _ca_0563_plan) AND (is_vacant OR vacant_since IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0563 V5: House 20 is still flagged vacant'; END IF;

  -- V6: the new person exists, active, named as planned.
  SELECT count(*) INTO n FROM _ca_0563_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE p.is_active AND p.full_name = pl.new_full AND p.first_name = pl.new_first AND p.last_name = pl.new_last;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0563 V6: Sonia Vásquez Luna does not exist as planned'; END IF;

  RAISE NOTICE 'CA_0563: VA House 20 filled (Sonia Vásquez Luna from 2026-11-05); House 100 + Senate 40 held; drift % / % / % -> % / % / %', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
