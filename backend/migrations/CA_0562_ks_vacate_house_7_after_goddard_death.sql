-- CA_0562 — Kansas: vacate House District 7, which our seating still shows held by Dan Goddard.
-- He died on 2026-10-29 (his last day); the Legislature's 2025-2026 House list has no member for District 7. No
-- successor sits: no party convention or appointment has been reported, and the 2026-11-03 winner takes office in
-- January 2027 (Kan. Const. art. 2 § 2: "The terms of representatives and senators shall commence on the second Monday
-- of January of the year following election", 2027-01-11; ksrevisor.gov/kanconst/093_002_0002.html) and is not seated here.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0515, backend/data/legislative-service/2026-12-05-KS-check.json) found Goddard
-- OFF-ROSTER: "KS lower 7: the b2025_26 list shows no member (vacant)"; "his page: House 2023–2026; date not
-- published". Slot CA_0562 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews).
-- Pure DML.
--
-- ─── WHO SITS: THE LEGISLATURE'S OWN LISTS, RE-READ 2026-12-06 ───────────────────────────────────────────────────
--   www.kslegislature.gov/b2025_26/house/representatives/ and /senate/senators/ (the reader pages_ks in
--   backend/scripts/legislative-service-check-years.py), captured in a browser 2026-12-06 (the site refuses curl
--   behind a Cloudflare challenge: HTTP 403 "Just a moment..."), each response's URL asserted to be the page asked
--   for. House 124 member cards for 125 districts, none for District 7; Senate 40 cards for 40 districts. Every card's
--   member page (164, all HTTP 200) names the member in its title and gives the same chamber and district in its
--   heading, and the Legislature's own CSV exports (/csv/, 124 and 40 rows; no Enddate or Endnote on any row) give the
--   same 164 people in the same districts, and no row for House 7. Every other seat (164) matches our current holder
--   on surname AND given name. Positive control: swapping House 2 and 3, swapping House 23 and 31 (Susan Ruiz and
--   Louis Ruiz: same surname) and blanking Senate 20 in a copy of the list made the comparison flag all five.
--   No KS legislative office is flagged vacant or in offices_missing_terms before this file. So today's stale list
--   equals the task row seat for seat: House 7 only; no new departure, none already fixed.
--   Noted, not changed: House 69 Clarke Sanders withdrew from the 2026 ballot (Salina Post 2026-09-03) but said he
--   would finish his term, and the Legislature still lists him; Senate 8 Cindy Holscher was elected Governor and
--   leaves the Senate when she takes office in January 2027 (HPPR 2026-11-22); she still sits today.
--
-- ─── THE DATE: WHAT IT IS A DATE OF, AND THE SOURCES ─────────────────────────────────────────────────────────────
--   vacant_since is the first EMPTY day; vacate_office(office, first_empty_day) writes term_end = first_empty_day - 1.
--   The Legislature publishes no date. Its member page www.kslegislature.gov/b2025_26/legislators/rep_goddard_dan_1/
--   (read 2026-12-06) gives "Terms: House 2023–2026" (sitting members read "–Present"), and the House list dropped
--   him. The Legislature is not in session (no journal since the 2026 session), so no journal entry exists yet.
--   The date is the date of his death, from two independent sources that agree to the day:
--     * Sunflower State Journal, Brad Cooper, "Outgoing lawmaker passes away", 2026-10-30 (a Friday):
--       "Republican state Rep. Dan Goddard of Parsons died Thursday night. House Speaker Dan Hawkins notified lawmakers
--       on Friday that he passed away." Thursday = 2026-10-29.
--     * Carson-Wall Funeral Home, official obituary of Col. (Ret.) Daniel W. "Dan" Goddard (wallfuneralservices.com,
--       obId=50049672): "November 3, 1947 - October 29, 2026".
--   (Wikipedia cites both and gives the same day.) A member who dies in office served through the day he died:
--   term_end 2026-10-29 'died', vacant_since 2026-10-30, the same reading as MS House 70 and 77 (CA_0552).
--   No replacement: no party-convention notice or Governor's appointment for House 7 was found, and the Legislature's
--   list (read 2026-12-06) is empty for District 7. He had already decided not to seek re-election (same article).
--
-- ─── CHECKED, NOT CHANGED ───────────────────────────────────────────────────────────────────────────────────────
--   No incoming member, so no namesake search or chamber-mover question arises.
--   Other offices of Goddard in our data: none (positive control: the same query returns Andy Barr's three terms,
--   two current). Race rows: none for him and none for the House 7 office; our data holds no KS state-legislative
--   races at all (positive control: the same query returns a 2026-11-03 candidate). So the 2027 House 7 member is
--   not in our data: a follow-up when the 2027 House is seated.
--   No open PR and no migration on master or any origin branch writes this office, term or person: CC_0157 (the
--   original seed) and CA_0474 (a LegiScan id) only. P1-P3 pin the seat as read.
--   politicians.is_active is left true (as every 2.9 state has done for outgoing members, MS's deaths included).
--
-- ─── WHAT THIS FILE OVERWRITES (prior values, read 2026-12-06) ───────────────────────────────────────────────────
--   office ffa0577a-6bf8-4e44-9536-84daa56902de 'Representative', State House District 7: is_vacant false,
--     vacant_since NULL; not in offices_missing_terms.
--   term c64e104f-a4ca-48fd-bade-113789d86a0b, Dan Goddard (723b9496-b508-4c04-a43a-46be581afe45): term_start
--     2025-01-13, start_precision 'day', how_started 'elected', term_end NULL, how_ended NULL, source beginning
--     'Kansas Legislature. Roster from the Legislature''s own first-party CSV at kslegislature.gov/b2025_26/…' (CC_0157).
--   vacate_office() sets term_end 2026-10-29 and how_ended 'died', appends ' | vacated: <plan source>' (ending
--   'CA_0562'), and sets is_vacant true, vacant_since 2026-10-30.
--
-- ROLLBACK: on term c64e104f-… set term_end NULL, how_ended NULL and strip the ' | vacated: …CA_0562' suffix from
--   source; on office ffa0577a-… set is_vacant false, vacant_since NULL.
-- IDEMPOTENT: vacate_office is a no-op on a re-run; but P2 refuses a re-run (the term is no longer open).
--
-- CONTROLS
--   * Seat counts: House 125 of 125 held before, 124 after; Senate 40 of 40 before and after; distinct people = held
--     seats after (164).
--   * The seat and two neighbours checked by hand on the Legislature's lists.
--   * Drift (offices_missing_terms): read inside this file before any write, and required unchanged in all three parts.
--   * Controls, each a rolled-back dry run with one tamper that fails on its own gate's message: listed in the PR.

BEGIN;

CREATE TEMP TABLE _ca_0562_plan (seat text, office_id uuid, district_type text, label text, title text, old_term_id uuid,
  old_pid uuid, old_name text, old_start date, first_empty date, how_ended text, src text) ON COMMIT DROP;
INSERT INTO _ca_0562_plan VALUES
  ('lower-7', 'ffa0577a-6bf8-4e44-9536-84daa56902de'::uuid, 'STATE_LOWER', 'State House District 7', 'Representative',
   'c64e104f-a4ca-48fd-bade-113789d86a0b'::uuid, '723b9496-b508-4c04-a43a-46be581afe45'::uuid, 'Dan Goddard',
   DATE '2025-01-13', DATE '2026-10-30', 'died',
   'Died 2026-10-29: Sunflower State Journal, "Outgoing lawmaker passes away", 2026-10-30 ("Republican state Rep. Dan Goddard of Parsons died Thursday night. House Speaker Dan Hawkins notified lawmakers on Friday"); Carson-Wall Funeral Home obituary (wallfuneralservices.com, obId=50049672): "November 3, 1947 - October 29, 2026". The Kansas Legislature prints no date: its 2025-2026 House list (read 2026-12-06) has no member for District 7, and his member page (b2025_26/legislators/rep_goddard_dan_1) reads "House 2023–2026". Last day served 2026-10-29; vacant from 2026-10-30. CA_0562');

CREATE TEMP TABLE _ca_0562_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P4: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ca_0562_plan;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0562 P1: plan has % rows, expected 1', n; END IF;

  -- P1: the pinned office is the KS seat the plan names, and it is not flagged vacant.
  SELECT count(*) INTO n
    FROM _ca_0562_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'KS' AND o.title = pl.title
         AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0562 P1: only % of 1 offices are the unflagged KS seat the plan names', n; END IF;

  -- P2: the outgoing term is held by Goddard, from 2025-01-13, open (no end, no how_ended), and it is the only term
  -- on the office (as the header records).
  SELECT count(*) INTO n FROM _ca_0562_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_start = pl.old_start
     AND ot.term_end IS NULL AND ot.how_ended IS NULL
     AND (SELECT count(*) FROM essentials.office_terms x WHERE x.office_id = pl.office_id) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0562 P2: only % of 1 outgoing terms match the header (member, from 2025-01-13, open, the only term on the office)', n; END IF;

  -- P3: the outgoing member holds no other term anywhere (the header's "other offices: none").
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0562_plan pl ON pl.old_pid = ot.politician_id
   WHERE ot.id <> pl.old_term_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0562 P3: the outgoing member holds % other office_terms rows; read them before vacating', n; END IF;

  -- P4: before, Senate 40 of 40 held and House 125 of 125 held, as read 2026-12-06.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'KS' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 40 THEN RAISE EXCEPTION 'CA_0562 P4: KS Senate has % held seats before, expected 40', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'KS' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 125 THEN RAISE EXCEPTION 'CA_0562 P4: KS House has % held seats before, expected 125', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the one outgoing member.
CREATE TEMP TABLE _ca_0562_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0562_plan;

-- @incumbency-decision: gated — closes 1 KS House term (Dan Goddard, died 2026-10-29; was recorded as open) and opens none; the guard checks every race row of his in the last year (none on 2026-12-06)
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0562_people);

-- Close the term on his last day served and flag the seat vacant from the first empty day.
SELECT pl.seat, essentials.vacate_office(pl.office_id, pl.first_empty, pl.src, pl.how_ended)
  FROM _ca_0562_plan pl ORDER BY pl.seat;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0562_people;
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

-- V1-V5: the end state.
DO $$
DECLARE n int; dr record; b record;
BEGIN
  -- V1: the office has no current holder and is flagged vacant from the planned first empty day.
  SELECT count(*) INTO n FROM _ca_0562_plan pl JOIN essentials.offices o ON o.id = pl.office_id
   WHERE o.is_vacant AND o.vacant_since = pl.first_empty
     AND NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id AND och.politician_id IS NOT NULL);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0562 V1: only % of 1 offices are empty and flagged vacant from their planned day', n; END IF;

  -- V2: the outgoing term ends the day before the first empty day, 'died', with the slot in its source; its start
  -- is unchanged (2025-01-13).
  SELECT count(*) INTO n FROM _ca_0562_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.first_empty - 1 AND ot.how_ended = pl.how_ended AND ot.term_start = pl.old_start
     AND ot.politician_id = pl.old_pid AND ot.source LIKE '%| vacated: %CA_0562';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0562 V2: only % of 1 outgoing terms end on their planned day with their planned reason', n; END IF;

  -- V3: the chambers after: Senate 40 and House 124 held, and nobody holds two seats in them.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'KS' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 40 THEN RAISE EXCEPTION 'CA_0562 V3: KS Senate has % held seats after, expected 40', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'KS' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 124 THEN RAISE EXCEPTION 'CA_0562 V3: KS House has % held seats after, expected 124', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'KS' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 164 THEN RAISE EXCEPTION 'CA_0562 V3: % distinct people hold the 164 held KS seats: someone holds two', n; END IF;

  -- V4: the outgoing member holds no current office.
  SELECT count(*) INTO n FROM _ca_0562_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0562 V4: % outgoing members still hold a current office', n; END IF;

  -- V5: drift unchanged in all three parts, against the drift read in this file before the writes.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0562_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged OR dr.total <> b.total THEN
    RAISE EXCEPTION 'CA_0562 V5: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  RAISE NOTICE 'CA_0562: KS House 7 vacated from 2026-10-30; Senate 40/40 + House 124/125 held; drift unchanged at % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
