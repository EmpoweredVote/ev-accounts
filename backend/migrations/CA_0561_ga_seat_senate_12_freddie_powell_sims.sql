-- CA_0561 — Georgia: seat Senate 12 (Freddie Powell Sims). We show the seat vacant since 2026-03-24; it is not. Sims
-- announced on 2026-03-23 that she would RETIRE AT THE END OF HER TERM, not that she would leave the seat, and she still
-- sits. This file seats her and clears the vacancy flag.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The batch-4 Georgia check found one seat we leave empty that the Legislature fills: Senate 12. No member of ours sits
-- in it, so there is nobody to drop: this is a "fill" only.
--
-- WHY OUR SEAT IS EMPTY — TWO EARLIER FILES READ A HEADLINE AS A RESIGNATION
--   * CC_0025 (GA legislature structure, 2026-08-31) flagged the office is_vacant and created no term for it; CC_0026
--     (the incumbents) seated the other 235 members and skipped Senate 12 on purpose. CC_0025's header: "She RESIGNED
--     2026-03-23 (WALB, Albany Herald and Early County News all name the date)", with Open States' 55 senators as the
--     second line, and legis.ga.gov's listing of her called stale.
--   * CC_0298 (2026-10-26) then dated the flag: vacant_since 2026-03-24, from Ballotpedia's vacancy table + 1.
--   * No office_terms row ever existed for this office, and no politician row exists for her (checked below). So there
--     is no wrongly closed term to reopen and no missing term of an existing person: the office was flagged vacant at
--     birth.
--   What the sources actually say. WALB, "State Sen. Freddie Powell Sims announces resignation due to husband's illness",
--   2026-03-23 (walb.com/2026/03/23/state-sen-freddie-powell-sims-announces-resignation-due-husbands-illness/, read
--   2026-12-06): she is quoted "I am withdrawing, resigning from the Senate", and the article says she "would have faced
--   three challengers in the May 19, 2026, primary". The same article prints her written statement in full: "I am
--   announcing my decision to retire from the Georgia State Senate, effective at the conclusion of my current term."
--   She withdrew from the 2026 race; she did not leave the seat. Everything after March agrees that she still sits:
--   * Senate Resolution 1090 (LC 112 4137, 2025-2026 session; legis.ga.gov/api/legislation/document/20252026/248306):
--     "she serves the 12th Senate District" and congratulates her "upon the grand occasion of her retirement".
--   * Georgia Senate Press Office, "Sen. Freddie Powell Sims Releases Statement Against Local Legislation", 2026-06-24
--     (senatepress.net/sen-freddie-powell-sims-releases-statement-against-local-legislation.html): "Sen. Freddie Powell
--     Sims represents the 12th Senate District". That was during the 2026 Special Session (convened 2026-06-17), whose
--     member list also names her for District 12.
--   * The Legislature's 2025-2026 list marks every departure with "(Until MM/DD/YYYY)" (six senators so far, e.g.
--     "Nabilah Parkes (Until 03/13/2026)", District 7, ten days before Sims's announcement) and shows Sims with no mark.
--   Congressman Bishop's release of 2026-03-24 ("resign her seat to care for her husband") and Ballotpedia's vacancy
--   row repeat the headline; neither prints an effective date, and her own statement says when she goes. Open States'
--   missing District 12 is the aggregator lagging, not a second line.
--
-- WHO SITS — SOURCES, READ 2026-12-06
--   The Georgia General Assembly's member lists, browser-captured today into a fresh cache (they are rendered by
--   JavaScript): www.legis.ga.gov/members/senate?session=1033 ("2025-2026 Regular Session (Current)", 61 rows: 56
--   sitting + 5 "(Until ...)") and /members/house?session=1033 (186 rows: 180 sitting + 6 "(Until ...)"), cross-checked
--   with the 2026 Special Session lists (session=1034; Senate 55 rows, House 180). Every one of the 236 seats was compared
--   with our holder on surname AND given name: 235 agree, and Senate 12 is empty on our side and held on theirs
--   (Freddie Powell Sims, member id 209). Today's stale list equals the task row seat for seat; no new departure.
--   Positive control on the comparison: a copy of our snapshot with House 5 renamed and House 6's given name changed
--   reads STALE and SURNAME-ONLY for those two seats.
--   ⚠ House 113: the Legislature lists "Sharon Henderson (Suspended by Executive Order 01/22/2026)". A suspended member
--   still holds the seat and the Legislature names no one else; we show Henderson, and this file leaves House 113 as is
--   and pins it (P5, V7).
--
-- THE DATE
--   No term date is published for her. Her member page (www.legis.ga.gov/members/senate/209) has no "Sworn In" line, and
--   her biography (legis.ga.gov/api/document/docs/default-source/bios/sims-freddie-powell-209.pdf) says she "was elected
--   to the Georgia State Senate in 2008" and served in the House "from 2004 to 2008". The Legislature's own session
--   lists (captured 2026-12-05 for the 2.2 check) put her in Senate 12 in every regular session from 2009-2010 through
--   2025-2026 and Michael Meyer von Bremen in Senate 12 through 2007-2008. So her continuous occupancy of this seat
--   starts with the 2009-2010 General Assembly: term_start 2009-01-01, start_precision 'year', how_started 'elected'
--   (seat_officeholder's own rule for a year-only source). Wikipedia gives January 12, 2009; a third party, not used.
--   ⚠ Every other Georgia legislative term (CC_0026) has term_start NULL / 'unknown' because CC_0026 wrote no date the
--   body did not publish. This one is dated to the year because the Legislature's session lists do publish that year.
--   Her term stays open. She leaves when the 2026 winner takes office in January 2027; that member-elect is not seated
--   here, and no race row for Senate 12 exists in our data.
--
-- PEOPLE
--   1 new politician row: Freddie Powell Sims, first_name 'Freddie', last_name 'Sims' (the Legislature sorts her under S,
--   between Setzler and Still), external_id '-1330212', following CC_0026's Georgia scheme (-13302NN = Senate NN;
--   -1330211 is Sam Watson, -1330213 Carden Summers; -1330212 is unused, asserted in P3).
--   No row has her name on the name guard's key (lower(first_name), lower(last_name)): ('freddie','sims'),
--   ('freddie','powell sims') and ('freddie powell','sims') return none (2026-12-06). The looser match (last name
--   'sims%', or 'sims' or 'freddie' anywhere in full_name) returns other people only: Dione Sims (U.S. House TX-25
--   candidate), Veronica R. Sims (an Ohio representative), Jacob Bouma-Sims, Jim Sims (former Bloomington IN council),
--   Freddie O'Connell (Nashville mayor), and inactive California campaign-committee rows. No chamber-mover: she has
--   held no other office in our data, and her House service (151st, 2005-2008) predates our Georgia seating.
--   No race row names her or this office, so the incumbency guard's scope is empty (1 person planned, 0 with a race row).
--   No open PR (4 open, diffs read 2026-12-06) and no migration on master other than CC_0025 and CC_0298 names this
--   office or her; P2 checks the seat is still termless before this runs.
--
-- WHAT THIS FILE OVERWRITES
--   * offices 9f9cc8c6-cd99-42df-81fc-0e3e0da61595 (GA Senate 12), read 2026-12-06: is_vacant true (set by CC_0025),
--     vacant_since 2026-03-24 (set by CC_0298), no office_terms row (in offices_missing_terms). Becomes is_vacant false,
--     vacant_since NULL.
--
-- DRIFT (offices_missing_terms, total / flagged / unflagged): 266 / 31 / 235 read 2026-12-06. Senate 12 leaves the
--   flagged bucket, so this file moves it to total - 1 / flagged - 1 / unflagged unchanged. V5 compares with the values
--   read inside this transaction before any write, not with these numbers.
--
-- ROLLBACK: delete the 1 term and the 1 politician whose source ends 'CA_0561'; on office 9f9cc8c6-... set is_vacant
--   true, vacant_since 2026-03-24.
--
-- CONTROLS
--   * Seat counts: Senate 55 held before and 56 after; House 180 before and after; 236 distinct people after.
--   * Seats checked by hand on the Legislature's member pages, 2026-12-06: Senate 12 ("Senator Freddie Powell Sims, 12th
--     District, Democrat, Dawson"), Senate 7 ("Senator Adrienne White Carden, 7th District"), House 177 ("Representative
--     Alvin Payton, 177th District"); all three match our holder after this file.
--   * 20 controls, each a rolled-back dry run with one tamper, each failing on its own gate's message: P1 (plan count;
--     the office title), P2 (a term planted on Senate 12), P3 (the planned uuid taken; the external_id taken; an active
--     namesake), P4 (a Senate seat emptied; a House seat emptied), P5 (House 113's term given an end date), the incumbency guard
--     (plan emptied; a race row moved onto Senate 12 for Sims on 2026-11-03), V1 (her start), V2 (the term's precision),
--     V3 (the vacancy date left), V4 (Senate count; House count; one person in two seats), V5 (drift), V6 (her name),
--     V7 (House 113's term given an end date). Tool: .planning/research/bill-history/2-9/ga/controls_ga.py.

BEGIN;

CREATE TEMP TABLE _ca_0561_plan (
  office_id uuid PRIMARY KEY, seat text NOT NULL, label text NOT NULL, title text NOT NULL,
  new_pid uuid NOT NULL, new_full text NOT NULL, new_first text NOT NULL, new_last text NOT NULL, new_ext bigint NOT NULL,
  term_start date NOT NULL, src text NOT NULL
) ON COMMIT DROP;
INSERT INTO _ca_0561_plan VALUES
  ('9f9cc8c6-cd99-42df-81fc-0e3e0da61595'::uuid, 'upper-12', 'State Senate District 12', 'Senator',
   '58abaf9d-0afa-48e1-942d-742ff678e1c3'::uuid, 'Freddie Powell Sims', 'Freddie', 'Sims', -1330212, DATE '2009-01-01',
   'Georgia General Assembly member list, www.legis.ga.gov/members/senate?session=1033 (2025-2026 Regular Session (Current)), read 2026-12-06: "Freddie Powell Sims", District 12, member id 209, no "(Until ...)" mark; also on the 2026 Special Session list (session=1034). Start year: the Legislature''s regular-session lists show her in Senate 12 from 2009-2010 through 2025-2026 (Michael Meyer von Bremen through 2007-2008); biography (default-source/bios/sims-freddie-powell-209.pdf): "elected to the Georgia State Senate in 2008". Still sitting: her statement of 2026-03-23 (WALB) retires her "effective at the conclusion of my current term"; Senate Press Office 2026-06-24: "Sen. Freddie Powell Sims represents the 12th Senate District". CA_0561');

CREATE TEMP TABLE _ca_0561_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ca_0561_plan;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0561 P1: plan has % rows, expected 1', n; END IF;

  -- P1: the pinned office is GA Senate 12, flagged vacant since 2026-03-24 (CC_0025 / CC_0298).
  SELECT count(*) INTO n
    FROM _ca_0561_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'GA' AND o.title = pl.title
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = 'STATE_UPPER' AND dd.label = pl.label
   WHERE o.is_vacant AND o.vacant_since::date = DATE '2026-03-24';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0561 P1: the plan office is not GA Senate 12 flagged vacant since 2026-03-24, as the header records'; END IF;

  -- P2: Senate 12 has no term at all and is in offices_missing_terms.
  SELECT count(*) INTO n FROM _ca_0561_plan pl
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = pl.office_id)
     AND EXISTS (SELECT 1 FROM essentials.offices_missing_terms m WHERE m.office_id = pl.office_id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0561 P2: Senate 12 is not the empty, termless seat the header records'; END IF;

  -- P3: the new person is new: uuid unused, external_id unused, and no row with her name on the guard's key.
  SELECT count(*) INTO n FROM _ca_0561_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0561 P3: the planned politician uuid is already taken'; END IF;
  SELECT count(*) INTO n FROM _ca_0561_plan pl JOIN essentials.politicians p ON p.external_id = pl.new_ext;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0561 P3: external_id -1330212 is already held by % row(s)', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians p
   WHERE (lower(btrim(p.first_name)), lower(btrim(p.last_name))) IN (('freddie', 'sims'), ('freddie', 'powell sims'), ('freddie powell', 'sims'));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0561 P3: % row(s) already carry her name on the name guard''s key; the header says none', n; END IF;

  -- P4: before, the Senate holds 55 seats (all but 12) and the House all 180.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'GA' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 55 THEN RAISE EXCEPTION 'CA_0561 P4: GA Senate has % held seats before, expected 55', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'GA' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 180 THEN RAISE EXCEPTION 'CA_0561 P4: GA House has % held seats before, expected 180', n; END IF;

  -- P5: House 113 (Henderson, suspended by executive order, still listed) is the one open term the header records.
  SELECT count(*) INTO n FROM essentials.office_terms ot
   WHERE ot.office_id = 'b70ebb07-f8ba-4f13-91e9-552b83c9d62e'::uuid
     AND ot.id = '5b59a333-e915-4a2c-b465-44599e7a86f3'::uuid AND ot.politician_id = '024c3d8b-3a60-45d4-9839-45ac581a4386'::uuid
     AND ot.term_end IS NULL AND (SELECT count(*) FROM essentials.office_terms o2 WHERE o2.office_id = ot.office_id) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0561 P5: House 113 is not Sharon Henderson''s one open term, as the header records'; END IF;
END $$;

INSERT INTO essentials.politicians (id, external_id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_ext, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0561_plan;

-- Everyone whose office_terms this file writes: the incoming member. (Read after her row exists, so that a race row
-- naming her could be seen by the guard; no such row exists today.)
CREATE TEMP TABLE _ca_0561_people ON COMMIT DROP AS
SELECT new_pid AS politician_id FROM _ca_0561_plan;

-- @incumbency-decision: gated — opens Senate 12 for Freddie Powell Sims from 2009 (year); no race row exists for this seat or for her today, and the guard checks none in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0561_people);

-- No predecessor term exists, so seat_officeholder only inserts.
SELECT pl.seat, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.term_start, pl.src, 'elected', 'year', NULL)
  FROM _ca_0561_plan pl;

-- seat_officeholder does not clear is_vacant: Senate 12 is held.
UPDATE essentials.offices o SET is_vacant = false, vacant_since = NULL
  FROM _ca_0561_plan pl WHERE o.id = pl.office_id;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0561_people;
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
  -- V1: Senate 12 has exactly one current holder: Sims, from 2009-01-01.
  SELECT count(*) INTO n FROM _ca_0561_plan pl
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = ARRAY[pl.new_pid]
     AND (SELECT och.term_start FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = pl.term_start;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0561 V1: Senate 12 does not name Freddie Powell Sims as its one holder from 2009-01-01'; END IF;

  -- V2: the office's only term is the planned one: plan source, year precision, 'elected', open.
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0561_plan pl ON pl.office_id = ot.office_id
   WHERE ot.source = pl.src AND ot.politician_id = pl.new_pid AND ot.term_start = pl.term_start
     AND ot.how_started = 'elected' AND ot.start_precision = 'year' AND ot.term_end IS NULL AND ot.how_ended IS NULL
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0561 V2: % terms on Senate 12 match the plan (source, 2009 year precision, elected, open, the only term), expected 1', n; END IF;

  -- V3: Senate 12 is no longer flagged vacant.
  SELECT count(*) INTO n FROM essentials.offices WHERE id IN (SELECT office_id FROM _ca_0561_plan) AND (is_vacant OR vacant_since IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0561 V3: Senate 12 is still flagged vacant (is_vacant or vacant_since)'; END IF;

  -- V4: both chambers whole after (Senate 56, House 180), and nobody holds two seats.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'GA' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 56 THEN RAISE EXCEPTION 'CA_0561 V4: GA Senate has % held seats after, expected 56', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'GA' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 180 THEN RAISE EXCEPTION 'CA_0561 V4: GA House has % held seats after, expected 180', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'GA' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 236 THEN RAISE EXCEPTION 'CA_0561 V4: % distinct people hold the 236 GA seats: someone holds two', n; END IF;

  -- V5: drift moves by exactly Senate 12 leaving the flagged bucket, compared with the values read in this transaction
  -- before any write.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0561_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged - 1 OR dr.total <> b.total - 1 THEN
    RAISE EXCEPTION 'CA_0561 V5: drift % / % / % -> % / % / % (expected total and flagged down by 1, unflagged unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  -- V6: the new person exists, active, named and keyed as planned.
  SELECT count(*) INTO n FROM _ca_0561_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE p.is_active AND p.full_name = pl.new_full AND p.first_name = pl.new_first AND p.last_name = pl.new_last AND p.external_id = pl.new_ext;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0561 V6: Freddie Powell Sims does not exist as planned (name, external_id, active)'; END IF;

  -- V7: House 113 untouched: Henderson's one open term.
  SELECT count(*) INTO n FROM essentials.office_terms ot
   WHERE ot.office_id = 'b70ebb07-f8ba-4f13-91e9-552b83c9d62e'::uuid
     AND ot.id = '5b59a333-e915-4a2c-b465-44599e7a86f3'::uuid AND ot.politician_id = '024c3d8b-3a60-45d4-9839-45ac581a4386'::uuid
     AND ot.term_end IS NULL AND (SELECT count(*) FROM essentials.office_terms o2 WHERE o2.office_id = ot.office_id) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0561 V7: House 113 is no longer Sharon Henderson''s one open term'; END IF;

  RAISE NOTICE 'CA_0561: GA Senate 12 seated (Freddie Powell Sims, from 2009, year); Senate 56 + House 180 held; drift % / % / % -> % / % / %', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
