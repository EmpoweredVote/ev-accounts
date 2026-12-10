-- CA_0564 — Ohio, two follow-ups from task 2.9 (CA_0556): Senate 13's vacancy starts 2026-08-03, not 2026-08-04
-- (Nathan H. Manning's resignation letter in the Senate Journal); and House 66 gets the term of the member who held it
-- before Sean M. Hutson, Sharon A. Ray, from 2023-01-01 through her last day, 2026-09-14.
--
-- Task: .planning/todos/2026-12-06-bill-history-2-9-followups.md, items A5 and A6 (Ohio half).
--
-- ── 1. SENATE 13: THE FIRST EMPTY DAY IS 2026-08-03 ─────────────────────────────────────────────────────────────────
-- SOURCE, READ 2026-12-06: Senate Journal, Wednesday, August 5, 2026 (136th GA, pp. 1931-1932), from the Legislative
--   Information System (search-prod.lis.state.oh.us/api/v2/general_assembly_136/journals/journal_s_20260508/pdf/; the
--   LIS names journals YYYYDDMM, so 20260508 is August 5; the journal index is .../general_assembly_136/journals/
--   ?format=json). Under "MESSAGE FROM THE PRESIDENT", Manning's letter of July 31, 2026:
--     "I write to you today to formally submit my resignation from the Ohio Senate effective 11:59 P.M. Sunday,
--      August 2nd, 2026. As you are aware, I have been appointed to serve as Judge in the Ninth District Court of
--      Appeals by Governor Mike DeWine and have accepted this position." (signed "Nathan H. Manning, State Senator,
--      13th Senate District")
--   and President McColley's reply of the same day: "I hereby acknowledge receipt of your letter of resignation from
--   the Ohio Senate effective August 2, 2026."
-- So Manning's last day served is 2026-08-02 (to 11:59 p.m.) and the seat is empty from 2026-08-03. This is also Chris's
--   standing ruling ("effective <date>" = last day served). CC_0298 wrote 2026-08-04 by adding one day to Ballotpedia's
--   "date of vacancy" (2026-08-03), which was already the first empty day; CC_0131 had recorded that Manning took the
--   bench on 2026-08-03. The journal settles it: 2026-08-03.
-- Manning has NO politician row and NO office_terms row in our data (Senate 13 was created vacant by CC_0131 and has
--   never held a term; no row has first name Nath* and last name Manning, checked 2026-12-06). So there is no term_end
--   to move: only vacant_since changes. We carry no Ninth District Court of Appeals office (no OH office titled or
--   labelled '%appeal%'), so no court term of his is affected or contradicted.
--
-- ── 2. HOUSE 66: SHARON A. RAY'S TERM, 2023-01-01 TO 2026-09-14 ─────────────────────────────────────────────────────
-- WHY IT WAS NEVER WRITTEN: CC_0131 created the 132 Ohio seats after Ray had left. Its header: "HD-66 -- Sharon Ray
--   (R-Wadsworth) resigned effective 2026-09-14 at 11:59 pm to become Medina County Recorder"; it wrote House 66 vacant
--   (vacant_since 2026-09-15) with no office_terms row, and no politician row for her. CC_0132 seated only the sitting
--   members; CA_0483 (service rows) covers sitting members only, so she has none; CA_0556 filled the seat with Hutson from
--   2026-09-30 and wrote nothing for her ("nothing here creates one"). She has no politician row at all: no row has last
--   name Ray and a first name starting S other than Sean Ray, Supryia Ray and Susan Ray (other people), read 2026-12-06.
-- DECISION — CREATE A ROW FOR HER: an office_terms row needs a politician, and the seat's history (who represented
--   House 66 in 2023-2026, office_holders_as_of) is empty without one. She is a real former member of this seat on the
--   Legislature's own record, not a placeholder. She is written is_active = true, as every outgoing member is (D. J.
--   Swearingen after CA_0556, and the ruling that departed people keep their rows): she will have a profile and no
--   current seat. We carry no Medina County Recorder office, so no other term is written.
-- SOURCES, READ 2026-12-06 (all from the Legislative Information System):
--   * Start. Ohio Const. art. II, sec. 2 (codes.ohio.gov/ohio-constitution/section-2.2): Representatives' "term of office
--     shall commence on the first day of January next thereafter and continue two years". House Journal, Tuesday,
--     January 3, 2023 (135th GA, first day; .../general_assembly_135/journals/journal_h_20230301/pdf/): "The following
--     named persons presented certificates of election as members of the One Hundred Thirty-Fifth General Assembly of
--     Ohio, and having been administered the oath of office ... entered upon the discharge of their duties:" ... "66
--     Sharon A. Ray R Medina (part)". House Journal, Monday, January 6, 2025 (136th GA, first day;
--     .../general_assembly_136/journals/journal_h_20250601/pdf/): the same list, "66 Sharon A. Ray R Medina (part)" —
--     so her service in House 66 is continuous from 2023 to her resignation. LIS member lists
--     (.../general_assembly_NNN/legislators/?format=json): rep_ray_sharon_1 (member_id 2952) is district 69 in the
--     134th GA (2021-22) and district 66 in the 135th and 136th; in the 136th her row is active=false and the seat's
--     row is the placeholder rep_district_66. Her House 66 service therefore begins with the 135th GA.
--   * End. H. R. No. 544 (136th GA), As Adopted by the House (.../legislation/hr544/01_AH/pdf/): "Sharon A. Ray of the
--     66th House District, has resigned as a member of the House of Representatives of the 136th General Assembly
--     effective September 14, 2026". Read as her last day served (Chris's ruling; CC_0131's "at 11:59 pm" agrees).
-- So: one term, 2023-01-01 to 2026-09-14, start_precision 'day', how_started 'elected', how_ended 'resigned'.
--   The term starts on the constitutional day (January 1), not the oath day (January 3, 2023): the constitution fixes
--   when the term commences, and the journal is the proof she took the seat for it. One row covers both of her terms
--   (2023-24 and 2025-26), as one person holding one seat without a break.
-- FIT: House 66 holds one term today, Hutson's from 2026-09-30 (open). Ray's ends 2026-09-14, so they do not overlap;
--   2026-09-15 to 2026-09-29 stays an empty span with no row. No earlier holder is recorded on this office (Adam C. Bird,
--   district 66 in the 134th GA, appears only in essentials.legislative_service, which is not occupancy), so nothing
--   before 2023 is crossed. office_terms_no_overlap would refuse an overlap anyway; P2 also checks the seat is as read.
--   House 66 is not in offices_missing_terms (Hutson's term), so drift does not move.
-- Seated by a plain INSERT, not seat_officeholder: the helper closes the open predecessor at p_term_start - 1, and the
--   open term here (Hutson's) is the successor, not the predecessor.
--
-- WHAT THIS FILE OVERWRITES
--   * offices d98b176d-3fe5-4535-9003-e20a547b3897 (Senate 13), read 2026-12-06: is_vacant true, vacant_since 2026-08-04
--     (written by CC_0298, note 'OH Senate 13: Nathan Manning departed 2026-08-03'), no office_terms row (in
--     offices_missing_terms, flagged). Becomes vacant_since 2026-08-03; is_vacant stays true.
--   * Nothing else: House 66's office row (is_vacant false, vacant_since NULL) and Hutson's term
--     cc79be00-ee82-4dca-96fc-df61dc83d9cb (2026-09-30, open, appointed) are unchanged. 1 politician row and 1 office_terms
--     row are added.
--
-- OTHER CHANGES: none. No open PR and no other migration names either office (grep of migrations/ for both office ids:
--   CC_0298 and CA_0556 only, both applied; the 5 open PRs' changed files, 2026-12-06: none touches Ohio).
--   No race row exists for Ray (new person), so the incumbency guard's scope is empty (1 planned, 0 with a race row).
--
-- DRIFT (offices_missing_terms, total / flagged / unflagged): 264 / 29 / 235 read 2026-12-06. Unchanged by this file:
--   Senate 13 stays flagged and termless; House 66 was already off the list. V5 compares with the values read inside
--   this transaction before any write, not with these numbers.
--
-- STATUS: APPLIED to prod 2026-12-06 (scripts/apply-migration-file.mjs). Read back the same day: Senate 13 vacant since
--   2026-08-03, no term; House 66 holds Ray 2023-01-01..2026-09-14 and Hutson from 2026-09-30; drift 264 / 29 / 235.
--
-- ROLLBACK: delete the office_terms row and the politician row whose source ends 'CA_0564' (term first); on office
--   d98b176d-... set vacant_since 2026-08-04.
--
-- CONTROLS: 19, each a rolled-back dry run with one tamper, each failing on its own gate's message: P1 (an office title),
--   P2 (Senate 13's date moved; a 1990 term planted on House 66), P3 (an inactive 'Sharon Ray' row), P4 (a House seat
--   emptied; a Senate seat emptied), the incumbency guard (plan emptied; a race row moved onto House 66 for Ray on
--   2026-05-05, stored not-incumbent), V1 (Senate 13 date put back), V2 (Hutson's term closed; Ray seated elsewhere; Ray's
--   start moved to 2025-07-01; a term planted in the 2026-09-15..29 gap), V3 (Ray's how_ended; Hutson's start), V4 (House
--   count; Senate count), V5 (drift), V6 (Ray's name). Tool: .planning/research/bill-history/2-9/oh/followups/
--   controls_followups.py.

BEGIN;

CREATE TEMP TABLE _ca_0564_plan (
  key text PRIMARY KEY, office_id uuid NOT NULL, label text NOT NULL, district_type text NOT NULL, title text NOT NULL
) ON COMMIT DROP;
INSERT INTO _ca_0564_plan VALUES
  ('senate-13', 'd98b176d-3fe5-4535-9003-e20a547b3897'::uuid, 'State Senate District 13', 'STATE_UPPER', 'Senator'),
  ('house-66',  'f2e79df7-a73d-4990-808f-e96c6c28b04a'::uuid, 'State House District 66',  'STATE_LOWER', 'Representative');

CREATE TEMP TABLE _ca_0564_ray (
  pid uuid NOT NULL, full_name text NOT NULL, first_name text NOT NULL, last_name text NOT NULL,
  term_start date NOT NULL, term_end date NOT NULL, src text NOT NULL
) ON COMMIT DROP;
INSERT INTO _ca_0564_ray VALUES
  ('eeca3c71-82b7-4838-96ea-c0f091723afe'::uuid, 'Sharon A. Ray', 'Sharon', 'Ray', DATE '2023-01-01', DATE '2026-09-14',
   'Ohio General Assembly, read 2026-12-06. Start: Ohio Const. art. II sec. 2 ("term of office shall commence on the first day of January next thereafter"); House Journal, January 3, 2023 (135th GA, first day; search-prod.lis.state.oh.us/api/v2/general_assembly_135/journals/journal_h_20230301/pdf/): members-elect who "presented certificates of election ... entered upon the discharge of their duties": "66 Sharon A. Ray R Medina (part)"; House Journal, January 6, 2025 (136th GA, first day; journal_h_20250601): "66 Sharon A. Ray R Medina (part)". LIS member lists: rep_ray_sharon_1 (member_id 2952), district 69 in the 134th GA, district 66 in the 135th and 136th. End: H. R. No. 544 (136th GA), As Adopted by the House (search-prod.lis.state.oh.us/api/v2/general_assembly_136/legislation/hr544/01_AH/pdf/): Sharon A. Ray "has resigned as a member of the House of Representatives of the 136th General Assembly effective September 14, 2026" (last day served). CA_0564');

CREATE TEMP TABLE _ca_0564_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P4: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  -- P1: both pinned offices are the Ohio seats the plan names.
  SELECT count(*) INTO n FROM _ca_0564_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'OH' AND o.title = pl.title
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0564 P1: only % of 2 offices are the OH seats the plan names', n; END IF;

  -- P2 (Senate 13): flagged vacant since 2026-08-04, no term, in offices_missing_terms.
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.id = 'd98b176d-3fe5-4535-9003-e20a547b3897'::uuid AND o.is_vacant AND o.vacant_since::date = DATE '2026-08-04'
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = o.id)
     AND EXISTS (SELECT 1 FROM essentials.offices_missing_terms m WHERE m.office_id = o.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0564 P2: Senate 13 is not the termless vacancy since 2026-08-04 the header records'; END IF;

  -- P2 (House 66): unflagged, exactly one term: Hutson's, open, from 2026-09-30.
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.id = 'f2e79df7-a73d-4990-808f-e96c6c28b04a'::uuid AND NOT o.is_vacant AND o.vacant_since IS NULL
     AND (SELECT count(*) FROM essentials.office_terms ot WHERE ot.office_id = o.id) = 1
     AND EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = o.id AND ot.id = 'cc79be00-ee82-4dca-96fc-df61dc83d9cb'::uuid
                   AND ot.politician_id = '32ee4a54-84b2-4003-bf4d-b627f32a35e5'::uuid AND ot.term_start = DATE '2026-09-30' AND ot.term_end IS NULL);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0564 P2: House 66 is not as the header records (one term, Hutson, open, from 2026-09-30)'; END IF;

  -- P3: Ray is new: uuid unused, no namesake (any row, active or not, named Sharon Ray).
  SELECT count(*) INTO n FROM _ca_0564_ray r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = r.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p
                      WHERE (lower(btrim(p.first_name)) = lower(r.first_name) AND lower(btrim(p.last_name)) = lower(r.last_name))
                         OR p.full_name ILIKE 'sharon%ray');
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0564 P3: Sharon A. Ray is not new (her uuid is used, or a row named Sharon Ray exists)'; END IF;

  -- P4: before, the OH House holds 99 seats and the Senate 32 (all but 13).
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'OH' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 99 THEN RAISE EXCEPTION 'CA_0564 P4: OH House has % held seats before, expected 99', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'OH' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 32 THEN RAISE EXCEPTION 'CA_0564 P4: OH Senate has % held seats before, expected 32', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: Ray only.
CREATE TEMP TABLE _ca_0564_people ON COMMIT DROP AS SELECT pid AS politician_id FROM _ca_0564_ray;

-- @incumbency-decision: gated — writes one closed House 66 term for Sharon A. Ray (2023-01-01 to 2026-09-14), a new person with no race row; the guard checks none in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0564_people);

-- 1. Senate 13: first empty day 2026-08-03 (Manning resigned effective 11:59 p.m. 2026-08-02).
UPDATE essentials.offices
   SET vacant_since = DATE '2026-08-03'
 WHERE id = 'd98b176d-3fe5-4535-9003-e20a547b3897'::uuid AND is_vacant AND vacant_since::date = DATE '2026-08-04';

-- 2. House 66: Sharon A. Ray, 2023-01-01 to 2026-09-14.
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT pid, full_name, first_name, last_name, true, src, 'manual' FROM _ca_0564_ray
ON CONFLICT (id) DO NOTHING;   -- P3 has already refused a used uuid; V6 checks the row

INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, how_started, how_ended, source)
SELECT 'f2e79df7-a73d-4990-808f-e96c6c28b04a'::uuid, pid, term_start, term_end, 'day', 'elected', 'resigned', src FROM _ca_0564_ray;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0564_people;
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

-- V1-V6: the end state. V2 (who holds the seat, today and in history) runs before V3 (the term's exact shape), so a
-- tamper on Ray's dates reaches the history check instead of being caught by the shape check first.
DO $$
DECLARE n int; dr record; b record;
BEGIN
  -- V1: Senate 13 is still flagged and termless, now vacant since 2026-08-03.
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.id = 'd98b176d-3fe5-4535-9003-e20a547b3897'::uuid AND o.is_vacant AND o.vacant_since::date = DATE '2026-08-03'
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = o.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0564 V1: Senate 13 is not the termless vacancy since 2026-08-03'; END IF;

  -- V2: today House 66 is Hutson's and Ray holds no current seat; history answers Ray in 2025, nobody on 2026-09-20.
  SELECT count(*) INTO n FROM essentials.office_current_holder och
   WHERE och.office_id = 'f2e79df7-a73d-4990-808f-e96c6c28b04a'::uuid AND och.politician_id = '32ee4a54-84b2-4003-bf4d-b627f32a35e5'::uuid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0564 V2: House 66''s current holder is no longer Hutson'; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder och WHERE och.politician_id = (SELECT pid FROM _ca_0564_ray);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0564 V2: Ray holds % current seat(s)', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2025-06-01') h
   WHERE h.office_id = 'f2e79df7-a73d-4990-808f-e96c6c28b04a'::uuid AND h.politician_id = (SELECT pid FROM _ca_0564_ray);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0564 V2: office_holders_as_of(2025-06-01) does not name Ray for House 66'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-09-20') h
   WHERE h.office_id = 'f2e79df7-a73d-4990-808f-e96c6c28b04a'::uuid AND h.politician_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0564 V2: office_holders_as_of(2026-09-20) names % holder(s) for House 66; it sat empty', n; END IF;

  -- V3: House 66 holds exactly two terms: Ray's as planned, and Hutson's unchanged.
  SELECT count(*) INTO n FROM _ca_0564_ray r JOIN essentials.office_terms ot ON ot.politician_id = r.pid
   WHERE ot.office_id = 'f2e79df7-a73d-4990-808f-e96c6c28b04a'::uuid AND ot.term_start = r.term_start AND ot.term_end = r.term_end
     AND ot.start_precision = 'day' AND ot.how_started = 'elected' AND ot.how_ended = 'resigned' AND ot.source = r.src;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0564 V3: Ray''s House 66 term is not 2023-01-01 to 2026-09-14 (day, elected, resigned) as planned'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot
   WHERE ot.office_id = 'f2e79df7-a73d-4990-808f-e96c6c28b04a'::uuid
     AND (ot.politician_id = (SELECT pid FROM _ca_0564_ray)
          OR (ot.id = 'cc79be00-ee82-4dca-96fc-df61dc83d9cb'::uuid AND ot.politician_id = '32ee4a54-84b2-4003-bf4d-b627f32a35e5'::uuid
              AND ot.term_start = DATE '2026-09-30' AND ot.term_end IS NULL))
     AND (SELECT count(*) FROM essentials.office_terms o2 WHERE o2.office_id = ot.office_id) = 2;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0564 V3: House 66 does not hold exactly Ray''s term and Hutson''s unchanged term'; END IF;

  -- V4: the OH House still holds 99 seats and the Senate 32.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'OH' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 99 THEN RAISE EXCEPTION 'CA_0564 V4: OH House has % held seats after, expected 99', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'OH' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 32 THEN RAISE EXCEPTION 'CA_0564 V4: OH Senate has % held seats after, expected 32', n; END IF;

  -- V5: drift unchanged (compared with the values read in this transaction before any write).
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0564_drift;
  IF dr.total <> b.total OR dr.flagged <> b.flagged OR dr.unflagged <> b.unflagged THEN
    RAISE EXCEPTION 'CA_0564 V5: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  -- V6: Ray exists, active, named as planned.
  SELECT count(*) INTO n FROM _ca_0564_ray r JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.is_active AND p.full_name = r.full_name AND p.first_name = r.first_name AND p.last_name = r.last_name;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0564 V6: Sharon A. Ray does not exist as planned'; END IF;

  RAISE NOTICE 'CA_0564: OH Senate 13 vacant since 2026-08-03; House 66 Ray 2023-01-01..2026-09-14 written; House 99 + Senate 32 held; drift % / % / % -> % / % / %', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
