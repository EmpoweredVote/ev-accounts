-- ═══════════════════════════════════════════════════════════════════════════════════════════════
-- CC_0592 — Indiana Supreme Court: 5 retention BALLOT QUESTIONS become one statewide bench
-- ═══════════════════════════════════════════════════════════════════════════════════════════════
--
-- The same defect `CC_0589` fixed for the Marion Superior Court, a fifth the size, found while
-- verifying that one: `SELECT count(*) FROM essentials.districts WHERE label LIKE '%(Retain%'`
-- returned 5 after Marion's 28 were gone, and all five are this court.
--
-- WHAT IS WRONG TODAY. We hold 5 Indiana Supreme Court offices. Each has a chamber of its own and a
-- district of its own, and the district is labelled with a question a voter is asked —
-- `Indiana Supreme Court Justice (Retain Goff?)`. A district is a geography; the question is not.
-- Measured 2026-12-04: the 5 chambers are identical (name `Supreme Court`, name_formal
-- `Indiana Supreme Court`, slug `indiana-supreme-court`, election_frequency 10) and the 5 districts
-- are identical (`JUDICIAL`, geo_id `18`, state `IN`, ocd `…/state:in`, is_judicial, retention).
--
-- WHAT THIS DOES. One chamber, one shared statewide `JUDICIAL` district, five offices — one per
-- seat. The retention flags stay: Indiana's justices really are appointed and really do stand for
-- statewide retention. What changes is that the seat is now the office and the court is now the
-- district.
--
-- ▶ EASIER THAN MARION, AND IN A WAY WORTH SAYING. Nothing about the roster moves. All five seats
--   are filled, every term already carries a real `term_start` at day precision, and no office is
--   created, vacated or re-seated. This file writes NO `essentials.office_terms` row at all. It is
--   purely the structural collapse.
--
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- THE COURT, FROM ITS OWN PAGE (https://www.in.gov/courts/supreme/about/, read 2026-12-04)
-- ───────────────────────────────────────────────────────────────────────────────────────────────
--   "Today, the Court consists of five justices: one chief justice and four associate justices. The
--    current members of the Court are Chief Justice Loretta H. Rush, Justice Mark S. Massa, Justice
--    Geoffrey G. Slaughter, Justice Christopher M. Goff, and Justice Derek R. Molter."
--   "When a vacancy occurs, a 7-member Judicial Nominating Commission … recommends three qualified
--    candidates to the Governor. The Governor then selects one as the new justice. The same
--    Commission also selects one of the five to serve as chief justice for a five-year term."
--   "After serving two years, the new justice is subject to a statewide retention vote. … If the
--    public votes in favor of retention, the justice begins a 10-year term and is subject to a
--    statewide retention vote every ten years. Justices must retire at age 75."
--
-- Those five are exactly the five we hold, and `chambers.election_frequency = 10` already matches
-- the ten-year retention cycle. Our spellings (`Geoffrey Slaughter`, `Christopher M Goff`) are NOT
-- rewritten to the site's: a roster is authoritative for WHO sits, not for how we spell them.
--
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- ⚠ A FINDING THIS FILE DELIBERATELY DOES NOT ACT ON: THE "CHIEF JUSTICE" TITLE
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- Four offices are titled `Indiana Supreme Court Justice`; Loretta H Rush's is titled
-- `Indiana Supreme Court Chief Justice`. That title is TRUE today — she is the Chief Justice — but
-- it describes a ROLE THE COMMISSION ASSIGNS, not a seat: the source above says the Commission
-- "selects one of the five to serve as chief justice for a five-year term". There is no sixth seat
-- and no separate chief justiceship to be appointed to.
--
-- 🔴 This is the Maine rotating-chair trap (`backend/data/seed-me-municipal-2026/ROSTERS.md`): a
-- chair that rotates among the members, modelled as a seat of its own. In Maine the phantom ATE A
-- COUNCIL SEAT. Here it does not — there are five offices for five justices, and the count is
-- right — so the harm is deferred rather than live: when the Commission next picks a different
-- chief, either the title moves between offices (wrong; seats do not move) or it goes stale.
--
-- ▶ The tell that it is a role and not a seat is already in our own data: the term on the office
--   titled "Chief Justice" starts 2012-11-07, when Rush joined the court as an associate justice.
--   She did not become Chief Justice until later. A seat's term cannot start before the seat.
--
-- ▶ WHY IT IS LEFT ALONE HERE. Normalising all five to `Justice` would delete a true and useful
--   fact from what a voter sees, and where to put it instead is a modelling decision that also
--   touches California and the United States — the only other two offices in the database carrying
--   a Chief Justice title, and both of those ARE separate appointments, so they must not move with
--   Indiana. That is a decision for the operator, not a side effect of a district collapse.
--   What this file does do is put the mechanism in the office description, where a reader meets it.
--
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- READ PATH — THE PART THAT COULD HAVE GONE WRONG SILENTLY
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- A statewide court reaches a voter through `buildStatewideQuery`, not through the geofence join,
-- and only if `d.geo_id IS NOT NULL AND NOT EXISTS (geofence rows for that geo_id with
-- mtfcc <> 'G4000')` (`backend/src/lib/districtQueries.ts:395-401`). Measured 2026-12-04:
-- `essentials.geofence_boundaries` holds exactly ONE row for geo_id `18`, and it is `G4000`. So the
-- court is admitted statewide, which is right — Indiana's justices are retained by the whole state.
-- 🔴 The surviving district keeps `geo_id = '18'` unchanged, so this stays true. Had the collapse
-- moved the geo_id, all five justices would have become unreachable from every Indiana address and
-- NOTHING WOULD HAVE ERRORED.
--
-- ⚠ `OFFICE_DEDUP_KEY` is `o.id`, one row per office, so five offices on one district return five
-- rows exactly as five offices on five districts did. The collapse does not change what a voter sees
-- except the district label.
--
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 PRIOR VALUES — this migration OVERWRITES every one of these (measured on prod 2026-12-04)
-- ───────────────────────────────────────────────────────────────────────────────────────────────
--   Christopher M Goff   office bee57641-1be2-4345-a376-68352d278da9  chamber 6bb09b68-1e3d-4539-81b2-7c73a2b0f55f  district c5d21494-c955-49c8-8afb-f7f92edacc7b  "Indiana Supreme Court Justice (Retain Goff?)"
--   Mark S Massa         office 72e2bc46-ae09-49b0-a50e-d66f350f12ba  chamber 383fa056-8d6c-4a6c-be7e-ebb9fa348ca3  district 7d2a0225-78cc-401c-8e85-74562f92e6b8  "Indiana Supreme Court Justice (Retain Massa?)"
--   Derek R Molter       office c9efa278-6c95-498e-87e8-13db2d2f2c19  chamber fb79bae1-7bbf-468e-82ba-c60e0a8f4596  district 2fb01b2b-93aa-4402-bb59-ebfa73a9a3ed  "Indiana Supreme Court Justice (Retain Molter?)"
--   Loretta H Rush       office a359078f-41ce-4399-b161-1b697266c1ff  chamber e2e8d6c9-c818-4b46-bd87-d862bc15dd1e  district 0d41da53-d669-4b0e-a84f-9f493687241b  "Indiana Supreme Court Justice (Retain Rush?)"
--   Geoffrey Slaughter   office ac73bc7e-95bf-4a31-a108-d0e5916c6c01  chamber 7b1e2985-a72e-4711-acdb-cac44465e080  district e25ebcb6-3c8e-48eb-a114-47ba4f4ceb17  "Indiana Supreme Court Justice (Retain Slaughter?)"
--
--   essentials.chambers.official_count   0  on 6bb09b68-… (the survivor)   ->  5
--   essentials.districts.label           as above, on c5d21494-…           ->  'Indiana Supreme Court'
--   essentials.districts.subtype         ''  on c5d21494-…                 ->  'Supreme'
--   essentials.offices.description  (all 5, identical) was:
--     'The State Supreme Court is responsible for final appeals. Judges in this position are
--      seeking to retain their current seat.'
--   The four non-surviving chambers carried external_id 383fa056→398340, e2e8d6c9→398339,
--   7b1e2985→398338, fb79bae1→414257; the survivor carries 391060. All five shared the same name,
--   name_formal, slug, policy_engagement_level and election_frequency, so nothing distinguishing is
--   lost with them.
--
-- 🔴 NOT TOUCHED, ON PURPOSE:
--   • No `essentials.office_terms` row. All five justices keep their existing dated terms.
--   • `essentials.politicians.office_id` — a deprecated snapshot (ADR 0002). All five already point
--     at offices this file keeps, so they stay correct without being written.
--   • `districts.retention = true` — left as it is, exactly as `CC_0589` left Marion's. Nothing in
--     `backend/src` reads the column, and the reading that makes it true ("the seats here face
--     retention") still is. The per-justice QUESTION was never in this flag; it was in the label.
--   • `districts.geo_id`, `mtfcc`, `ocd_id`, `state`, `district_type` — see the read-path note.
--
-- ⚠ ADJACENT DEFECT, NOT FIXED HERE AND NOT CAUSED BY THIS FILE: `Indiana Appeals Court Judge -
--   District 5` exists as THREE district rows (2ceb1c57…, efeb1d03…, e68800ae…), each carrying one
--   office. Districts 4 and 5 are the at-large seats on geo_id `18`. That is a separate body and a
--   separate count question — how many at-large appellate seats there are — so it is recorded here
--   rather than guessed at.
--
-- @incumbency-decision: no-effect — this file writes no essentials.office_terms row. It repoints
-- offices, relabels one district, sets one chamber's official_count, rewrites five descriptions and
-- deletes orphaned rows. `race_candidates.is_incumbent` is a claim about office_terms spans on an
-- election date; no span is created, moved or closed. (These five offices carry no race rows at
-- all — measured 2026-12-04 — but that is not what makes it no-effect; writing no term is.)
--
-- Author: Chris Cantrell (CC_).  Slot CC_0592 reserved via `steward slot CC`.
-- Lease: state:IN, taken 2026-12-04.  Follows CC_0589.
-- Controls: backend/scripts/cc_0592-postverify-controls.mjs — run BEFORE applying.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 0. REFUSE TO RUN AGAINST A SHAPE THIS FILE WAS NOT WRITTEN FOR
-- ───────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_offices   int;
  v_chambers  int;
  v_districts int;
  v_seated    int;
  v_geofence  int;
BEGIN
  SELECT count(DISTINCT o.id), count(DISTINCT o.chamber_id), count(DISTINCT o.district_id),
         count(DISTINCT o.id) FILTER (WHERE t.politician_id IS NOT NULL)
    INTO v_offices, v_chambers, v_districts, v_seated
    FROM essentials.offices o
    JOIN essentials.districts d ON d.id = o.district_id
    LEFT JOIN essentials.office_terms t
           ON t.office_id = o.id
          AND (t.term_start IS NULL OR t.term_start <= CURRENT_DATE)
          AND (t.term_end   IS NULL OR t.term_end   >= CURRENT_DATE)
   WHERE d.label LIKE 'Indiana Supreme Court Justice (Retain%';

  IF v_offices <> 5 OR v_chambers <> 5 OR v_districts <> 5 THEN
    RAISE EXCEPTION 'CC_0592 precondition: expected 5 offices on 5 chambers and 5 districts, found '
                    '% / % / %. The court has been reshaped since 2026-12-04; re-measure first.',
                    v_offices, v_chambers, v_districts;
  END IF;
  IF v_seated <> 5 THEN
    RAISE EXCEPTION 'CC_0592 precondition: expected all 5 seats filled, found % seated. This file '
                    'assumes nothing about the roster moves; a vacancy needs a dated decision.',
                    v_seated;
  END IF;

  -- 🔴 The survivor must be reachable statewide AFTER the collapse, and that depends on a fact
  -- about geofence_boundaries, not about this file. Assert it before writing, not after: if Indiana
  -- has acquired a sub-state layer on geo_id '18', the statewide branch would stop admitting this
  -- court and all five justices would silently vanish from every Indiana address.
  SELECT count(*) INTO v_geofence
    FROM essentials.geofence_boundaries gb
   WHERE gb.geo_id = '18' AND gb.mtfcc <> 'G4000';
  IF v_geofence <> 0 THEN
    RAISE EXCEPTION 'CC_0592 precondition: geo_id ''18'' now has % non-G4000 geofence row(s), so '
                    'buildStatewideQuery would no longer admit this court and the justices would '
                    'become unreachable by address. Resolve that before collapsing the districts.',
                    v_geofence;
  END IF;

  RAISE NOTICE 'CC_0592 precondition OK: 5 offices, 5 chambers, 5 districts, 5 seated, '
               'geo_id 18 carries only its G4000 outline.';
END $$;

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 1. ONE DISTRICT — the court's statewide geography, no longer a ballot question
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- c5d21494-… survives on a stated, reproducible rule: it is the district of the chamber with the
-- lowest external_id (391060). No justice is leaving, so unlike CC_0589 there is no "pick a row
-- that will not be re-pointed later" consideration to make the choice for us; an arbitrary pick
-- stated as a rule beats an arbitrary pick presented as a reason.
UPDATE essentials.districts
   SET label   = 'Indiana Supreme Court',
       subtype = 'Supreme'
 WHERE id = 'c5d21494-c955-49c8-8afb-f7f92edacc7b';

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 2. ONE CHAMBER — and it states its own size
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- `official_count = 0` means "nobody set this", not "this body has no members"
-- (backend/scripts/check-body-completeness.mjs). Five is the court's own published size.
UPDATE essentials.chambers
   SET official_count = 5
 WHERE id = '6bb09b68-1e3d-4539-81b2-7c73a2b0f55f';

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 3. REPOINT ALL FIVE OFFICES, AND SAY WHAT THE SEAT ACTUALLY IS
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 Repoint BEFORE deleting: `districts` and `chambers.government_id` are two of the three places
-- with no inbound foreign key, so nothing would have stopped the delete.
-- The old description described the BALLOT QUESTION ("seeking to retain their current seat"). The
-- new one describes the seat's real powers and how it is filled. The chief justice's description
-- carries the extra sentence, because the role is the thing a reader will have a question about.
--
-- 🔴🔴 KEYED ON THE FIVE OFFICE IDS, AND THAT IS LOAD-BEARING. An earlier draft selected them by
-- joining `districts … WHERE d.label LIKE 'Indiana Supreme Court Justice (Retain%'`. Step 1 has
-- already renamed the SURVIVING district by then, so that office no longer matched its own
-- predicate: the statement wrote 4 rows instead of 5, and Goff's office kept the old ballot-question
-- description. Every structural assertion still passed — his office already sat on the surviving
-- chamber and district, so the 5/1/1 counts were right — and only the dry run's `--verify`
-- read-back showed it. A set selected by a column an earlier statement edits is not a set.
UPDATE essentials.offices o
   SET chamber_id  = '6bb09b68-1e3d-4539-81b2-7c73a2b0f55f',
       district_id = 'c5d21494-c955-49c8-8afb-f7f92edacc7b',
       description = 'A justice of the Indiana Supreme Court hears final appeals for the whole '
                     'state, and the court also supervises the practice of law and the operation '
                     'of every other Indiana court. The court has five justices. A justice is '
                     'appointed by the Governor from three candidates recommended by the Judicial '
                     'Nominating Commission, faces a statewide retention vote after two years, and '
                     'then stands for retention every ten years, where the only question is '
                     'whether the justice stays in office. Justices must retire at 75.'
                     || CASE WHEN o.title ILIKE '%Chief Justice%'
                             THEN ' The Judicial Nominating Commission selects one of the five '
                                  'justices to serve as chief justice for a five-year term. The '
                                  'chief justice holds one of the court''s five seats, not a sixth.'
                             ELSE '' END
 WHERE o.id IN (
   'bee57641-1be2-4345-a376-68352d278da9',   -- Christopher M Goff
   '72e2bc46-ae09-49b0-a50e-d66f350f12ba',   -- Mark S Massa
   'c9efa278-6c95-498e-87e8-13db2d2f2c19',   -- Derek R Molter
   'a359078f-41ce-4399-b161-1b697266c1ff',   -- Loretta H Rush (Chief Justice)
   'ac73bc7e-95bf-4a31-a108-d0e5916c6c01'    -- Geoffrey Slaughter
 );

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 4. DELETE THE FOUR ORPHANED CHAMBERS AND THE FOUR ORPHANED DISTRICTS
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 Only rows nothing points at. The NOT EXISTS is the gate: a district or chamber still carrying
-- an office survives, so a repoint that silently failed in step 3 leaves this a no-op instead of
-- destroying a live row. The survivor is relabelled in step 1, so it cannot match the LIKE either.
--
-- ⚠ Checked 2026-12-04 before writing this: of every table in the database with a `district_id` or
-- `chamber_id` column, only `essentials.district_seat_group` is actually populated (140 rows, 3 of
-- them Indiana) and it holds none of these ten ids. `meetings.meetings.chamber_id`,
-- `essentials.source_outlets.chamber_id`, `essentials.discovered_sources.chamber_id` and
-- `inform.politicians.district_id` are NULL in EVERY row, so a zero from them is a fact about the
-- column and not about these rows — which is why `district_seat_group`, the one with a positive
-- control available, is the one quoted.
DELETE FROM essentials.districts d
 WHERE d.label LIKE 'Indiana Supreme Court Justice (Retain%'
   AND NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.district_id = d.id);

DELETE FROM essentials.chambers c
 USING essentials.governments g
 WHERE g.id = c.government_id
   AND g.name = 'State of Indiana'
   AND c.name = 'Supreme Court'
   AND c.id <> '6bb09b68-1e3d-4539-81b2-7c73a2b0f55f'
   AND NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.chamber_id = c.id);

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 5. POST-VERIFY — gate on the END STATE
-- ───────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_offices   int;
  v_chambers  int;
  v_districts int;
  v_seated    int;
  v_retain    int;
  v_orphan_ch int;
  v_label     text;
  v_geo       text;
  v_count     bigint;
  v_titles    text;
  v_drift     int;
  v_stale     int;
  v_reach     int;
BEGIN
  -- 🔴 count(DISTINCT o.id), not count(*): this LEFT JOIN can emit more than one row per office,
  -- and under count(*) a fan-out reports a court larger than it is. (CC_0589's gate had exactly
  -- that defect, and a control found it.)
  SELECT count(DISTINCT o.id), count(DISTINCT o.chamber_id), count(DISTINCT o.district_id),
         count(DISTINCT o.id) FILTER (WHERE t.politician_id IS NOT NULL)
    INTO v_offices, v_chambers, v_districts, v_seated
    FROM essentials.offices o
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
    LEFT JOIN essentials.office_terms t
           ON t.office_id = o.id
          AND (t.term_start IS NULL OR t.term_start <= CURRENT_DATE)
          AND (t.term_end   IS NULL OR t.term_end   >= CURRENT_DATE)
   WHERE g.name = 'State of Indiana' AND c.name = 'Supreme Court';

  IF v_offices <> 5 THEN
    RAISE EXCEPTION 'post-verify: expected 5 Indiana Supreme Court offices, found %.', v_offices;
  END IF;
  IF v_chambers <> 1 OR v_districts <> 1 THEN
    RAISE EXCEPTION 'post-verify: expected 1 chamber and 1 district, found % and %.', v_chambers, v_districts;
  END IF;
  -- 🔴 Count the office that HAS a holder: a vacancy is a row with a NULL politician_id, so a
  -- count of rows passes vacuously on an entirely empty court.
  IF v_seated <> 5 THEN
    RAISE EXCEPTION 'post-verify: expected all 5 justices seated, found %.', v_seated;
  END IF;

  -- No office may still be reachable through a retention-question district, and none may survive.
  SELECT count(*) INTO v_retain
    FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
   WHERE d.label LIKE '%(Retain%';
  IF v_retain <> 0 THEN
    RAISE EXCEPTION 'post-verify: % office(s) still point at a "(Retain …?)" district.', v_retain;
  END IF;

  SELECT count(*) INTO v_retain FROM essentials.districts d WHERE d.label LIKE '%(Retain%';
  IF v_retain <> 0 THEN
    RAISE EXCEPTION 'post-verify: % retention-question district(s) survive anywhere in the '
                    'database. CC_0589 cleared Marion''s 28; these 5 were the remainder.', v_retain;
  END IF;

  SELECT count(*) INTO v_orphan_ch
    FROM essentials.chambers c JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.name = 'State of Indiana' AND c.name = 'Supreme Court';
  IF v_orphan_ch <> 1 THEN
    RAISE EXCEPTION 'post-verify: expected 1 Supreme Court chamber to survive, found %.', v_orphan_ch;
  END IF;

  SELECT d.label, d.geo_id INTO v_label, v_geo
    FROM essentials.districts d WHERE d.id = 'c5d21494-c955-49c8-8afb-f7f92edacc7b';
  IF v_label IS DISTINCT FROM 'Indiana Supreme Court' THEN
    RAISE EXCEPTION 'post-verify: the surviving district is labelled %, not "Indiana Supreme Court".', v_label;
  END IF;
  -- 🔴 The one column whose loss would be silent and total.
  IF v_geo IS DISTINCT FROM '18' THEN
    RAISE EXCEPTION 'post-verify: the surviving district carries geo_id %, not ''18''. Every '
                    'justice would be unreachable from every Indiana address.', coalesce(v_geo, 'NULL');
  END IF;

  SELECT c.official_count INTO v_count
    FROM essentials.chambers c WHERE c.id = '6bb09b68-1e3d-4539-81b2-7c73a2b0f55f';
  IF v_count IS DISTINCT FROM 5 THEN
    RAISE EXCEPTION 'post-verify: chambers.official_count is %, not 5.', v_count;
  END IF;

  -- 🔴 The collapse must not have flattened the two distinct titles into one. Assert the SET, not a
  -- count: "5 offices" is satisfied just as well by five identical ones.
  SELECT string_agg(DISTINCT o.title, ' | ' ORDER BY o.title) INTO v_titles
    FROM essentials.offices o
    JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE c.id = '6bb09b68-1e3d-4539-81b2-7c73a2b0f55f';
  IF v_titles IS DISTINCT FROM 'Indiana Supreme Court Chief Justice | Indiana Supreme Court Justice' THEN
    RAISE EXCEPTION 'post-verify: the office titles are [%]. Expected one Chief Justice and four '
                    'Justices.', coalesce(v_titles, 'none');
  END IF;

  -- 🔴 EVERY ONE of the five must have been rewritten. This gate exists because the first draft
  -- wrote only four and every other assertion here passed: the office it missed was already on the
  -- surviving chamber and district, so the counts were right and the data was not. Assert on the
  -- OLD text, which is the thing that must be gone, rather than on the new — a row that was never
  -- written is invisible to a check for the new wording only if you also count the rows.
  SELECT count(*) INTO v_stale
    FROM essentials.offices o
    JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE c.id = '6bb09b68-1e3d-4539-81b2-7c73a2b0f55f'
     AND (o.description IS NULL OR o.description LIKE '%seeking to retain their current seat%');
  IF v_stale <> 0 THEN
    RAISE EXCEPTION 'post-verify: % office(s) still carry the old ballot-question description.', v_stale;
  END IF;

  -- And the chief justice's description must carry the sentence that explains the role, since that
  -- is the only place this file records what it chose not to restructure.
  IF NOT EXISTS (SELECT 1 FROM essentials.offices o
                  WHERE o.id = 'a359078f-41ce-4399-b161-1b697266c1ff'
                    AND o.description LIKE '%not a sixth.') THEN
    RAISE EXCEPTION 'post-verify: the chief justice office does not explain that the role is one of '
                    'the five seats.';
  END IF;

  -- No office may have lost its term row.
  SELECT count(*) INTO v_drift
    FROM essentials.offices_missing_terms m
    JOIN essentials.chambers c    ON c.id = m.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.name = 'State of Indiana' AND c.name = 'Supreme Court';
  IF v_drift <> 0 THEN
    RAISE EXCEPTION 'post-verify: % Supreme Court office(s) carry no office_terms row at all.', v_drift;
  END IF;

  -- 🔴 Reasoning about a read path is not measuring it. Ask the statewide predicate itself.
  SELECT count(*) INTO v_reach
    FROM essentials.districts d
    JOIN essentials.offices o ON o.district_id = d.id
    LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
    LEFT JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE d.id = 'c5d21494-c955-49c8-8afb-f7f92edacc7b'
     AND d.district_type IN ('NATIONAL_UPPER','NATIONAL_EXEC','STATE_EXEC','NATIONAL_JUDICIAL','JUDICIAL')
     AND (d.state = 'IN' OR d.district_type IN ('NATIONAL_EXEC','NATIONAL_JUDICIAL'))
     AND (p.is_active = true OR o.is_vacant = true)
     AND (d.district_type <> 'JUDICIAL'
          OR (d.geo_id IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM essentials.geofence_boundaries gsw
                               WHERE gsw.geo_id = d.geo_id AND gsw.mtfcc <> 'G4000')));
  IF v_reach <> 5 THEN
    RAISE EXCEPTION 'post-verify: the statewide read path returns % of 5 justices for Indiana.', v_reach;
  END IF;

  RAISE NOTICE 'CC_0592 OK — 5 offices on 1 chamber and 1 statewide district; 5 seated; 0 '
               'retention-question districts left anywhere; the statewide read path returns all 5.';
END $$;

COMMIT;
