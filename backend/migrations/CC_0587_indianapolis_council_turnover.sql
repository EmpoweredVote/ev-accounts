-- CC_0587_indianapolis_council_turnover.sql
--
-- Corrects three City-County Council seats on the Consolidated City of Indianapolis and
-- Marion County (governments.geo_id '18097', chamber 0b130f4d-59f5-42ca-9b0a-0a279f653e1c).
-- Found on 2026-12-03 by cross-checking our roster against indy.gov's own CMS while sourcing
-- headshots for CC_0586: 23 of 25 councillors matched by name, and both mismatches were real
-- turnover we had missed.
--
-- ─── WHAT WAS WRONG ──────────────────────────────────────────────────────────────────────
--   District 10  held Ali Brown          -> she resigned 2026-09-10; Shaila Mulholland is in post
--   District 11  held Crista Lee Wells   -> she resigned eff. 2026-10-31; Jaclyn Fries is in post
--   District 21  held Josh Masquelier    -> correct person, but the term was UNDATED
--
-- ─── PRIOR VALUES (recorded because this migration overwrites them) ───────────────────────
-- All three office_terms rows were written by CC_0185 ("indy.gov + Hygraph CMS, retrieved
-- 2026-09-29") and ALL THREE carried term_start = NULL, term_end = NULL,
-- start_precision = 'unknown', how_started = 'unknown'. All three offices carried
-- is_vacant = false, vacant_since = NULL.
--   D10 term 241a7963-88cc-4e3c-b775-0be9881caa43  Ali Brown          (NULL, NULL)
--   D11 term f7f45282-e2b9-4911-b88d-66b83d632ba9  Crista Lee Wells   (NULL, NULL)
--   D21 term 9c325508-6046-4f92-bbdd-04d7c4e16aaa  Josh Masquelier    (NULL, NULL)
-- Nothing with a real date is being replaced; every date below is new information.
--
-- ─── SOURCES, AND WHAT EACH DATE IS A DATE *OF* ──────────────────────────────────────────
-- Read directly from the publishers' own page text on 2026-12-03, not from a search summary.
--
-- D10 OUT. WFYI, "Indy City-County Councilor Ali Brown resigns for nonprofit role",
--   published 2026-09-12: "Democratic Indianapolis City-County Councilor Ali Brown resigned
--   from representing District 10 on Sept. 10, 2026." That is her LAST DAY SERVED, so the
--   first vacant day is 2026-09-11 and vacate_office() writes term_end = 2026-09-10.
--
-- D10 IN.  WFYI, "Shaila Mulholland sworn in as newest Indianapolis City-County Council
--   member to represent Lawrence", published 2026-10-05: "Shaila Mulholland was sworn in at
--   the District 10 councilor ... on Monday, Oct. 5, 2026", and again in the body: "Mulholland
--   was sworn in as councilor Oct. 5". That is the OATH date, which is the term start.
--   ⚠ Note the shape: she was chosen at a precinct caucus EARLIER and seated only at the oath.
--   A caucus win is not a term start. This is why Fries, below, is left undated.
--   A genuine vacancy therefore ran 2026-09-11 .. 2026-10-04 and is recorded as such.
--
-- D11 OUT. Mirror Indy, "Why Crista Lee Wells is resigning from the City-County Council",
--   published 2026-10-30: "City-County Councilwoman Crista Lee Wells is resigning from her
--   seat representing District 11 effective Oct. 31."
--   ⚠ READ THIS ONE CAREFULLY. "Effective Oct. 31" is taken here as her LAST DAY SERVED, the
--   commoner American convention and the one our stored rows already use (CLAUDE.md cites
--   Bloomington closing a cycle at 2023-12-31). So first vacant day = 2026-11-01 and
--   term_end = 2026-10-31. The competing reading — that the resignation takes effect at the
--   start of Oct 31, making Oct 30 her last day — would move both dates back one day. If a
--   council record settles it the other way, this is the row to correct.
--
-- D11 IN.  Mirror Indy, "Jaclyn Fries wins Indianapolis council seat in caucus vote",
--   published 2026-11-24: "Jaclyn Fries won a vote among westside Democratic party leaders
--   Nov. 23 to fill the vacancy in City-County Council District 11", 11-3 over Carla Simon,
--   and "Indianapolis has a new city-county councilor."
--   🔴 NO OUTLET PUBLISHES HER SWEARING-IN DATE, and indy.gov's CMS had not yet added her on
--   2026-12-03. She holds the seat; the exact day she took it is not published.
--   ⚠ THE DATE WRITTEN HERE IS THE CAUCUS DATE, 2026-11-23, AND NOT AN OATH DATE. Read it as
--   "the documented event that filled this vacancy", the same way Ballotpedia's *Assumed
--   office* is preferred over *Appointed*. Leaving it undated is not available: the exclusion
--   constraint office_terms_no_overlap treats a NULL term_start as an unbounded start, so an
--   undated row would overlap Wells's closed term and the insert is rejected. That is also why
--   the other 23 Indianapolis council rows can be undated — each of those offices has only one
--   term. Of the two datable options, 2026-11-23 is wrong by at most the few days between
--   caucus and oath, whereas the 'month' convention's 2026-11-01 would be wrong by 23 days AND
--   would erase a vacancy that really existed from 2026-11-01 to the caucus.
--   ▶ Follow-up: sharpen this row to the oath date once the council publishes it.
--
-- D21 DATE. Same WFYI piece of 2026-10-05: "The council faced another vacancy in August after
--   former Councilor Joshua Bain, who represented District 21 ... resigned and accepted an
--   appointment by Gov. Mike Braun ... The Marion County Republican Party appointed Josh
--   Masquelier to fill that vacancy on Sept. 2." Masquelier is already correctly seated; this
--   only puts the sourced date on his previously undated term. Bain is not in our data and no
--   term is written for him.
--
-- ─── ALSO CHECKED, DELIBERATELY NOT CHANGED ──────────────────────────────────────────────
-- The Sheriff seat (ad15e649-a298-4333-9569-cdf72b48a0ee) is correctly flagged vacant: Kerry
-- Forestal resigned in early November 2026 after winning an Indiana Senate seat (the state
-- constitution bars holding both), Chief Deputy Reginald Roney Sr. is interim, and Kelvis
-- Williams takes office 2027-01-01. Seat Williams on or after that date, not now.
--
-- ─── NEW PEOPLE ──────────────────────────────────────────────────────────────────────────
-- Shaila Mulholland and Jaclyn Fries do not exist in essentials.politicians. Checked
-- 2026-12-03 on BOTH keys, because the duplicate-name guard keys on (first_name, last_name)
-- and an identically-named row split differently is invisible to it: no row matches
-- last_name 'Mulholland' or 'Fries' as that person, active or inactive. The three
-- "MULHOLLAND FOR ..." rows are inactive California CAL-ACCESS committee artifacts with empty
-- first_name, not people; Henry Fries (Dane County WI) and Ken Fries (Allen County IN) are
-- different people with their own terms. Both ids below are minted here so Mulholland's
-- headshot could be uploaded under hers first.
--
-- Mulholland's headshot is seated in the same file: 2048x2048 original from the indy.gov CMS,
-- centre-cropped 4:5 to 600x750 and byte-verified on its public URL. Licence 'unknown' for
-- the same reason as CC_0586 — indy.gov publishes no photo or copyright policy, only federal
-- works are public domain, and silence is not a grant. Fries has no portrait anywhere.
--
-- Idempotent. Dry-run with backend/scripts/dry-run-migration.mjs first.

BEGIN;

-- ── The plan: every politician whose office_terms rows this migration touches ─────────────
-- Both sides of each seating. vacate_office() and seat_officeholder() move the PREDECESSOR's
-- dates too, so the leavers are in scope as much as the arrivals.
CREATE TEMP TABLE indy_plan (politician_id uuid, who text) ON COMMIT DROP;
INSERT INTO indy_plan (politician_id, who) VALUES
  ('43b8936c-3ee3-452e-81fe-9aba9beb63c6'::uuid, 'Ali Brown (D10, out)'),
  ('ddf989fd-5b37-4b01-ba63-9da8e970d35a'::uuid, 'Shaila Mulholland (D10, in)'),
  ('dfdd80c0-7c63-4e0e-bbdb-60486599d928'::uuid, 'Crista Lee Wells (D11, out)'),
  ('83f3170e-6573-4edb-8bcb-30de36bf664d'::uuid, 'Jaclyn Fries (D11, in)'),
  ('4c7c8e48-f7f0-40d7-8714-bd27dc3ea106'::uuid, 'Josh Masquelier (D21, dated)');

-- ── Pre-check: the seats and the leavers are what we think they are ──────────────────────
-- A namesake or a moved seat would otherwise vacate the wrong person's term silently.
DO $$
DECLARE v_d10 text; v_d11 text; v_d21 text;
BEGIN
  SELECT p.full_name INTO v_d10 FROM essentials.office_current_holder och
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE och.office_id = '32ed488f-ef8b-4da3-97f0-d9349a1ae0fc';
  SELECT p.full_name INTO v_d11 FROM essentials.office_current_holder och
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE och.office_id = 'c7c2cc10-7eac-45db-bca8-166414c0252f';
  SELECT p.full_name INTO v_d21 FROM essentials.office_current_holder och
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE och.office_id = 'ec366142-4d57-47f9-b488-6820ab42f344';
  IF v_d10 IS DISTINCT FROM 'Ali Brown' THEN
    RAISE EXCEPTION 'CC_0587 pre-check: District 10 holds %, expected Ali Brown', coalesce(v_d10, '(vacant)');
  END IF;
  IF v_d11 IS DISTINCT FROM 'Crista Lee Wells' THEN
    RAISE EXCEPTION 'CC_0587 pre-check: District 11 holds %, expected Crista Lee Wells', coalesce(v_d11, '(vacant)');
  END IF;
  IF v_d21 IS DISTINCT FROM 'Josh Masquelier' THEN
    RAISE EXCEPTION 'CC_0587 pre-check: District 21 holds %, expected Josh Masquelier', coalesce(v_d21, '(vacant)');
  END IF;
END $$;

-- ── The two arrivals ─────────────────────────────────────────────────────────────────────
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
VALUES
  ('ddf989fd-5b37-4b01-ba63-9da8e970d35a'::uuid, 'Shaila Mulholland', 'Shaila', 'Mulholland', true,
   'WFYI 2026-10-05, sworn in as District 10 councilor Oct. 5 2026; indy.gov CMS roster read 2026-12-03 | CC_0587',
   'manual'),
  ('83f3170e-6573-4edb-8bcb-30de36bf664d'::uuid, 'Jaclyn Fries', 'Jaclyn', 'Fries', true,
   'Mirror Indy 2026-11-24, won the District 11 Democratic caucus 11-3 on Nov. 23 2026; swearing-in date not published | CC_0587',
   'manual')
ON CONFLICT (id) DO NOTHING;

-- Guard the arrivals against an accidental duplicate person under the same name.
DO $$
DECLARE dupes int;
BEGIN
  SELECT count(*) INTO dupes
  FROM essentials.politicians p
  WHERE p.is_active = true
    AND p.id NOT IN ('ddf989fd-5b37-4b01-ba63-9da8e970d35a'::uuid,
                     '83f3170e-6573-4edb-8bcb-30de36bf664d'::uuid)
    AND ((p.first_name ILIKE 'Shaila' AND p.last_name ILIKE 'Mulholland')
      OR (p.first_name ILIKE 'Jaclyn' AND p.last_name ILIKE 'Fries')
      OR p.full_name ILIKE 'Shaila Mulholland'
      OR p.full_name ILIKE 'Jaclyn Fries');
  IF dupes > 0 THEN
    RAISE EXCEPTION 'CC_0587: % existing active politician row(s) already carry these names; merge instead of creating', dupes;
  END IF;
END $$;

-- ═════════════════════════════════════════════════════════════════════════════════════════
-- ▼▼ BLOCK A — incumbency snapshot, before the first write to essentials.office_terms ▼▼

-- @incumbency-decision: gated — this closes two council terms, opens two, and puts a sourced
-- term_start on a third, so it restates who held D10/D11/D21 on any election day in scope.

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
   AND rc.politician_id IN (SELECT politician_id FROM indy_plan);

-- ▲▲ END OF BLOCK A ▲▲
-- ═════════════════════════════════════════════════════════════════════════════════════════

-- ── District 10: Brown out 2026-09-10, Mulholland in 2026-10-05 ──────────────────────────
SELECT essentials.vacate_office(
  '32ed488f-ef8b-4da3-97f0-d9349a1ae0fc'::uuid,
  DATE '2026-09-11',
  'Ali Brown resigned 2026-09-10 (WFYI 2026-09-12) | CC_0587',
  'resigned');

SELECT essentials.seat_officeholder(
  '32ed488f-ef8b-4da3-97f0-d9349a1ae0fc'::uuid,
  'ddf989fd-5b37-4b01-ba63-9da8e970d35a'::uuid,
  DATE '2026-10-05',
  'Sworn in as District 10 councilor Monday 2026-10-05 after a Marion County Democratic precinct caucus (WFYI 2026-10-05) | CC_0587',
  'appointed',
  'day');

-- 🔴 seat_officeholder does NOT clear is_vacant; vacate_office set it a moment ago.
UPDATE essentials.offices
   SET is_vacant = false, vacant_since = NULL
 WHERE id = '32ed488f-ef8b-4da3-97f0-d9349a1ae0fc'::uuid;

-- ── District 11: Wells out 2026-10-31, Fries in (undated — see header) ───────────────────
SELECT essentials.vacate_office(
  'c7c2cc10-7eac-45db-bca8-166414c0252f'::uuid,
  DATE '2026-11-01',
  'Crista Lee Wells resigned effective 2026-10-31 (Mirror Indy 2026-10-30) | CC_0587',
  'resigned');

SELECT essentials.seat_officeholder(
  'c7c2cc10-7eac-45db-bca8-166414c0252f'::uuid,
  '83f3170e-6573-4edb-8bcb-30de36bf664d'::uuid,
  DATE '2026-11-23',
  'CAUCUS DATE, NOT AN OATH DATE: won the District 11 Democratic caucus 11-3 on 2026-11-23 (Mirror Indy 2026-11-24, "Indianapolis has a new city-county councilor"). No outlet published her swearing-in, and indy.gov had not listed her by 2026-12-03; sharpen this to the oath date when it is published | CC_0587',
  'appointed',
  'day');

UPDATE essentials.offices
   SET is_vacant = false, vacant_since = NULL
 WHERE id = 'c7c2cc10-7eac-45db-bca8-166414c0252f'::uuid;

-- ── District 21: put the sourced date on Masquelier's existing, undated term ─────────────
UPDATE essentials.office_terms
   SET term_start      = DATE '2026-09-02',
       start_precision = 'day',
       how_started     = 'appointed',
       source          = source || ' | term_start 2026-09-02: appointed by the Marion County Republican Party to fill Joshua Bain''s vacancy (WFYI 2026-10-05) | CC_0587'
 WHERE id = '9c325508-6046-4f92-bbdd-04d7c4e16aaa'::uuid
   AND politician_id = '4c7c8e48-f7f0-40d7-8714-bd27dc3ea106'::uuid
   AND term_start IS DISTINCT FROM DATE '2026-09-02';

-- ── Mulholland's headshot: the scalar AND the image row, or it renders in only one place ──
INSERT INTO essentials.politician_images (politician_id, url, type, photo_license)
SELECT 'ddf989fd-5b37-4b01-ba63-9da8e970d35a'::uuid,
       'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/ddf989fd-5b37-4b01-ba63-9da8e970d35a-headshot.jpg',
       'default', 'unknown'
WHERE NOT EXISTS (
  SELECT 1 FROM essentials.politician_images pi
   WHERE pi.politician_id = 'ddf989fd-5b37-4b01-ba63-9da8e970d35a'::uuid AND pi.type = 'default'
);

UPDATE essentials.politicians
   SET photo_custom_url = 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/ddf989fd-5b37-4b01-ba63-9da8e970d35a-headshot.jpg',
       photo_origin_url = 'https://www.indy.gov/agency/city-county-council'
 WHERE id = 'ddf989fd-5b37-4b01-ba63-9da8e970d35a'::uuid
   AND photo_custom_url IS DISTINCT FROM 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/ddf989fd-5b37-4b01-ba63-9da8e970d35a-headshot.jpg';

-- ═════════════════════════════════════════════════════════════════════════════════════════
-- ▼▼ BLOCK B — incumbency gate, after the last write to essentials.office_terms ▼▼

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM indy_plan;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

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

-- ▲▲ END OF BLOCK B ▲▲
-- ═════════════════════════════════════════════════════════════════════════════════════════

-- ── Post-verify: assert WHO holds each seat and on what dates, not a count of rows ───────
DO $$
DECLARE
  v_d10 text; v_d11 text; v_d21 text;
  v_brown_end date; v_wells_end date; v_mul_start date; v_masq_start date;
  v_vacant int; v_fries_terms int; v_photo int;
BEGIN
  SELECT p.full_name INTO v_d10 FROM essentials.office_current_holder och
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE och.office_id = '32ed488f-ef8b-4da3-97f0-d9349a1ae0fc';
  SELECT p.full_name INTO v_d11 FROM essentials.office_current_holder och
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE och.office_id = 'c7c2cc10-7eac-45db-bca8-166414c0252f';
  SELECT p.full_name INTO v_d21 FROM essentials.office_current_holder och
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE och.office_id = 'ec366142-4d57-47f9-b488-6820ab42f344';

  IF v_d10 IS DISTINCT FROM 'Shaila Mulholland' THEN
    RAISE EXCEPTION 'CC_0587 post-verify: District 10 holds %, expected Shaila Mulholland', coalesce(v_d10, '(vacant)');
  END IF;
  IF v_d11 IS DISTINCT FROM 'Jaclyn Fries' THEN
    RAISE EXCEPTION 'CC_0587 post-verify: District 11 holds %, expected Jaclyn Fries', coalesce(v_d11, '(vacant)');
  END IF;
  IF v_d21 IS DISTINCT FROM 'Josh Masquelier' THEN
    RAISE EXCEPTION 'CC_0587 post-verify: District 21 holds %, expected Josh Masquelier', coalesce(v_d21, '(vacant)');
  END IF;

  SELECT term_end INTO v_brown_end FROM essentials.office_terms
   WHERE id = '241a7963-88cc-4e3c-b775-0be9881caa43';
  SELECT term_end INTO v_wells_end FROM essentials.office_terms
   WHERE id = 'f7f45282-e2b9-4911-b88d-66b83d632ba9';
  SELECT term_start INTO v_mul_start FROM essentials.office_terms
   WHERE office_id = '32ed488f-ef8b-4da3-97f0-d9349a1ae0fc'
     AND politician_id = 'ddf989fd-5b37-4b01-ba63-9da8e970d35a';
  SELECT term_start INTO v_masq_start FROM essentials.office_terms
   WHERE id = '9c325508-6046-4f92-bbdd-04d7c4e16aaa';

  IF v_brown_end IS DISTINCT FROM DATE '2026-09-10' THEN
    RAISE EXCEPTION 'CC_0587 post-verify: Ali Brown term_end is %, expected 2026-09-10', v_brown_end;
  END IF;
  IF v_wells_end IS DISTINCT FROM DATE '2026-10-31' THEN
    RAISE EXCEPTION 'CC_0587 post-verify: Crista Lee Wells term_end is %, expected 2026-10-31', v_wells_end;
  END IF;
  IF v_mul_start IS DISTINCT FROM DATE '2026-10-05' THEN
    RAISE EXCEPTION 'CC_0587 post-verify: Mulholland term_start is %, expected 2026-10-05', v_mul_start;
  END IF;
  IF v_masq_start IS DISTINCT FROM DATE '2026-09-02' THEN
    RAISE EXCEPTION 'CC_0587 post-verify: Masquelier term_start is %, expected 2026-09-02', v_masq_start;
  END IF;

  -- Fries must hold exactly one open term on D11, starting at the caucus date.
  SELECT count(*) INTO v_fries_terms FROM essentials.office_terms
   WHERE office_id = 'c7c2cc10-7eac-45db-bca8-166414c0252f'
     AND politician_id = '83f3170e-6573-4edb-8bcb-30de36bf664d'
     AND term_start = DATE '2026-11-23' AND term_end IS NULL;
  IF v_fries_terms <> 1 THEN
    RAISE EXCEPTION 'CC_0587 post-verify: expected exactly 1 open Fries term on D11 from 2026-11-23, found %', v_fries_terms;
  END IF;

  -- The vacancy between Wells and Fries must survive as a real gap, not be papered over.
  IF EXISTS (SELECT 1 FROM essentials.office_terms
              WHERE office_id = 'c7c2cc10-7eac-45db-bca8-166414c0252f'
                AND daterange(term_start, term_end, '[]') && daterange(DATE '2026-11-01', DATE '2026-11-22', '[]')) THEN
    RAISE EXCEPTION 'CC_0587 post-verify: the 2026-11-01..2026-11-22 District 11 vacancy was overwritten';
  END IF;

  -- Neither seat may be left flagged vacant: that is the is_vacant trap.
  SELECT count(*) INTO v_vacant FROM essentials.offices
   WHERE id IN ('32ed488f-ef8b-4da3-97f0-d9349a1ae0fc','c7c2cc10-7eac-45db-bca8-166414c0252f')
     AND (is_vacant = true OR vacant_since IS NOT NULL);
  IF v_vacant > 0 THEN
    RAISE EXCEPTION 'CC_0587 post-verify: % re-seated office(s) still flagged vacant', v_vacant;
  END IF;

  -- Mulholland's photo must be in BOTH places and agree.
  SELECT count(*) INTO v_photo
    FROM essentials.politicians p
    JOIN essentials.politician_images pi ON pi.politician_id = p.id AND pi.type = 'default'
   WHERE p.id = 'ddf989fd-5b37-4b01-ba63-9da8e970d35a'
     AND p.photo_custom_url = pi.url AND pi.photo_license = 'unknown';
  IF v_photo <> 1 THEN
    RAISE EXCEPTION 'CC_0587 post-verify: Mulholland headshot not seated in both places (%)', v_photo;
  END IF;

  RAISE NOTICE 'CC_0587 ok: D10 Mulholland 2026-10-05, D11 Fries 2026-11-23 (caucus date), D21 Masquelier 2026-09-02; Brown closed 2026-09-10, Wells closed 2026-10-31, D11 vacant 2026-11-01..2026-11-22';
END $$;

COMMIT;
