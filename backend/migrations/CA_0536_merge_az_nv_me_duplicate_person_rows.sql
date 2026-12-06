-- CA_0536_merge_az_nv_me_duplicate_person_rows.sql
-- Identity merge of 4 person pairs flagged by check:duplicate-people (Arizona x2, Nevada, Maine). In each pair the
-- twin is the sitting officeholder with the compass answers; the duplicate holds a second seat or a 2026 race row for
-- the same person. Those rows move to the twin; the duplicate is deactivated with a note. Same pattern as CA_0227 /
-- CA_0261. Nothing is deleted. No inform.* row is touched (no duplicate here holds an answer).
--
-- Slot CA_0536 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews).
-- No migration runner exists; this file records SQL applied by hand (pure DML).
-- ✅ APPLIED to prod 2026-12-05 (approval: Chris Andrews) with scripts/apply-migration-file.mjs; every guard passed and
--   check:duplicate-people was re-run after it (pairs only dropped, none added).
--
-- THE PAIRS (duplicate -> twin) AND THE EVIDENCE (official sources, read 2026-12-05):
--  1. 344e7d4a "Warren Petersen" (2026 AZ Attorney General race row 8e18026b; 1 meetings.speakers row 097cc94a)
--     -> 49b806b1 "Warren Petersen", AZ State Senate LD14 (2 answers).
--     azleg.gov Senate roster: "Warren Petersen -- President 14 R". AZ SOS 2026 general canvass, Coconino County
--     official summary (apps.azsos.gov/election/2026/canvass/Coconino/Summary_Official.pdf), Attorney General:
--     "PETERSEN, WARREN (REP) 17,359". Same name and party; the Senate President was the Republican AG nominee.
--  2. 3ac86254 "Ralph Heap" (2026 AZ Corporation Commission race row e6b78946) -> 92b03e09 "Ralph Heap", AZ House LD10.
--     azleg.gov House roster: "Ralph Heap 10 R". Same Coconino summary, Corporation Commissioner: "HEAP, RALPH (REP)
--     14,805". Same name and party.
--  3. f297e12a "Isaac Barron" (CCSD appointed-trustee term 9b220b92) -> 59c8b352 "Isaac E. Barrón", North Las Vegas
--     Ward 1 (4 answers). ccsd.net/o/ccsd/page/isaac-barron: "Trustee Isaac E. Barron was appointed by his council
--     peers to represent the City of North Las Vegas as its appointed Trustee to the CCSD Board. Trustee Barron was
--     elected to represent Ward 1 in June 2013, and was reelected in 2017 and 2022."
--     ⚠ NOT FIXED HERE: the NLV Ward 1 page now reads "Ward 1: Councilwoman Esmeralda Villeda", so the twin's open
--     Ward 1 term is stale. Closing it needs a sourced end date; that is a separate seat fix.
--  4. c7088ceb "Scott A. Harriman" (Lewiston Ward 3 council term cd30629f; Lewiston School Committee council-rep term
--     922236b0) -> 9664affa "Scott Harriman", Maine House District 94 (7 answers).
--     legislature.maine.gov MemberProfiles/Details/3141: "District: House District 94 ... Residence: Lewiston ...
--     University of Maine - Farmington / Degree: B.A. , 2007". lewistonmaine.gov/1184: "Scott A. Harriman / Ward 3 City
--     Councilor ... B.A. in Computer Science and Mathematics, University of Maine at Farmington, 2007".
--
-- WHAT MOVES: 3 office_terms rows (dates untouched; office_terms_no_overlap keys on office, not person), 2
--   race_candidates rows (keep their own full_name), 1 meetings.speakers row. The race_candidate_mirror_data trigger
--   writes nothing: both receiving twins (49b806b1, 92b03e09) already have an image and a photo_custom_url.
--   Barrón and Harriman twins gain the duplicate's spelling in alternate_names.
--   🔴 PRIOR VALUES: alternate_names '{}' on all 4 twins; finance_summary NULL on all 8 rows (measured 2026-12-05).
-- NOT MOVED: politician_images (each row keeps its own). Measured 2026-12-05: the duplicates hold nothing else.
--
-- ROLLBACK: re-point the 3 terms, 2 race rows and 1 speaker row (ids below) back to their duplicate; strip the
--   ' | merged onto' suffix from the 3 terms; alternate_names '{}' on the 4 twins; duplicates is_active = true and
--   remove their CA_0536 note.
-- IDEMPOTENT: every step is guarded on its pre-image; a re-run changes nothing and every gate still passes.

BEGIN;

CREATE TEMP TABLE _pair (dup uuid PRIMARY KEY, keep uuid UNIQUE NOT NULL, dup_name text, keep_name text, alias text)
  ON COMMIT DROP;
INSERT INTO _pair VALUES
  ('344e7d4a-0a61-44d3-a2ca-df80e3757728', '49b806b1-f15d-4998-a94e-de542d9e323e', 'Warren Petersen',   'Warren Petersen', NULL),
  ('3ac86254-fdc1-4b92-b9d8-6365f2846f70', '92b03e09-8251-4eb8-a50e-966d52a592e1', 'Ralph Heap',        'Ralph Heap',      NULL),
  ('f297e12a-2fac-4de4-b2d1-0ee1c769f93d', '59c8b352-1ffb-44fc-89c2-68627ade8a8c', 'Isaac Barron',      'Isaac E. Barrón', 'Isaac Barron'),
  ('c7088ceb-3326-40ac-81b7-d93926c6060f', '9664affa-96b6-461f-976e-6cdf077cbf11', 'Scott A. Harriman', 'Scott Harriman',  'Scott A. Harriman');

-- every row that moves: (kind, id, dup)
CREATE TEMP TABLE _mv (kind text, id uuid PRIMARY KEY, dup uuid NOT NULL) ON COMMIT DROP;
INSERT INTO _mv VALUES
  ('race', '8e18026b-fbe1-4100-b8d3-ed7aa064fbaf', '344e7d4a-0a61-44d3-a2ca-df80e3757728'),
  ('spk',  '097cc94a-248b-4a4d-baa4-9f9f99f7af94', '344e7d4a-0a61-44d3-a2ca-df80e3757728'),
  ('race', 'e6b78946-64bc-419a-825e-1996945d9849', '3ac86254-fdc1-4b92-b9d8-6365f2846f70'),
  ('term', '9b220b92-8c0f-4c4e-9ca4-b78d88930070', 'f297e12a-2fac-4de4-b2d1-0ee1c769f93d'),
  ('term', 'cd30629f-55e5-40f2-9fef-48b20c9f21c1', 'c7088ceb-3326-40ac-81b7-d93926c6060f'),
  ('term', '922236b0-70f6-41ea-b263-90ce04a06ffa', 'c7088ceb-3326-40ac-81b7-d93926c6060f');

CREATE TEMP TABLE _plan ON COMMIT DROP AS SELECT dup AS politician_id FROM _pair UNION SELECT keep FROM _pair;

-- ─── Pre-flight ──────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE v_n int; r record;
BEGIN
  SELECT count(*) INTO v_n FROM _pair pr
    JOIN essentials.politicians d ON d.id = pr.dup  AND d.full_name = pr.dup_name
    JOIN essentials.politicians k ON k.id = pr.keep AND k.full_name = pr.keep_name AND k.is_active;
  IF v_n <> 4 THEN RAISE EXCEPTION 'PRE: % of 4 pairs carry their reviewed names with an active twin', v_n; END IF;

  -- each reviewed row sits on its duplicate (first run) or twin (re-run)
  SELECT count(*) INTO v_n FROM _mv m JOIN _pair pr ON pr.dup = m.dup
   WHERE (m.kind = 'term' AND EXISTS (SELECT 1 FROM essentials.office_terms x WHERE x.id = m.id AND x.politician_id IN (pr.dup, pr.keep)))
      OR (m.kind = 'race' AND EXISTS (SELECT 1 FROM essentials.race_candidates x WHERE x.id = m.id AND x.politician_id IN (pr.dup, pr.keep)))
      OR (m.kind = 'spk'  AND EXISTS (SELECT 1 FROM meetings.speakers x WHERE x.id = m.id AND x.politician_id IN (pr.dup, pr.keep)));
  IF v_n <> 6 THEN RAISE EXCEPTION 'PRE: % of 6 reviewed rows found on their pair', v_n; END IF;

  -- nothing else hangs on the duplicates
  FOR r IN SELECT dup, dup_name FROM _pair LOOP
    SELECT (SELECT count(*) FROM essentials.office_terms     WHERE politician_id = r.dup AND id NOT IN (SELECT id FROM _mv))
         + (SELECT count(*) FROM essentials.race_candidates  WHERE politician_id = r.dup AND id NOT IN (SELECT id FROM _mv))
         + (SELECT count(*) FROM meetings.speakers           WHERE politician_id = r.dup AND id NOT IN (SELECT id FROM _mv))
         + (SELECT count(*) FROM transparent_motivations.politician_sources WHERE essentials_politician_id = r.dup)
         + (SELECT count(*) FROM transparent_motivations.fec_candidate_ids  WHERE politician_id = r.dup)
         + (SELECT count(*) FROM inform.politician_answers          WHERE politician_id = r.dup)
         + (SELECT count(*) FROM inform.politician_context          WHERE politician_id = r.dup)
         + (SELECT count(*) FROM inform.politician_context_evidence WHERE politician_id = r.dup)
         + (SELECT count(*) FROM inform.evidence_items              WHERE politician_id = r.dup)
         + (SELECT count(*) FROM inform.stance_research_review      WHERE politician_id = r.dup)
         + (SELECT count(*) FROM inform.topic_research_outcomes     WHERE politician_id = r.dup)
         + (SELECT count(*) FROM essentials.quotes                  WHERE politician_id = r.dup)
         + (SELECT count(*) FROM essentials.politician_contacts     WHERE politician_id = r.dup)
         + (SELECT count(*) FROM essentials.politician_name_aliases WHERE politician_id = r.dup)
         + (SELECT count(*) FROM essentials.legislative_politician_id_map WHERE politician_id = r.dup)
         + (SELECT count(*) FROM essentials.legislative_bill_cosponsors   WHERE politician_id = r.dup)
         + (SELECT count(*) FROM essentials.zip_politicians         WHERE politician_id = r.dup)
      INTO v_n;
    IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: duplicate % (%) holds % row(s) this file does not move', r.dup, r.dup_name, v_n; END IF;
  END LOOP;

  SELECT count(*) INTO v_n FROM _pair pr JOIN essentials.politicians k ON k.id = pr.keep
   WHERE NOT (coalesce(k.alternate_names, ARRAY[]::text[]) = ARRAY[]::text[] OR (pr.alias IS NOT NULL AND k.alternate_names = ARRAY[pr.alias]));
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % twin(s) outside the reviewed alternate_names pre-image', v_n; END IF;

  SELECT count(*) INTO v_n FROM essentials.politicians k
   WHERE k.id IN ('49b806b1-f15d-4998-a94e-de542d9e323e', '92b03e09-8251-4eb8-a50e-966d52a592e1') AND coalesce(k.photo_custom_url, '') <> ''
     AND (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = k.id) = 1;
  IF v_n <> 2 THEN RAISE EXCEPTION 'PRE: a race-row twin lacks its photo or single image'; END IF;

  RAISE NOTICE 'CA_0536 pre-flight OK';
END $$;

-- ▼▼ BLOCK A — PASTE BEFORE YOUR FIRST WRITE TO essentials.office_terms ▼▼

-- @incumbency-decision: gated — re-points 3 office_terms rows (dates untouched): Barrón's CCSD trustee term and Harriman's two Lewiston terms, from duplicate rows to the twins; Petersen's and Heap's 2026 race rows move in the same file

-- Snapshot what the cached column says, and what office_terms says, for every race row belonging to
-- a person this migration touches. `expected` is reconcile-incumbency.mjs's own SQL.
--
-- ⚠ KEEP THE `expected` EXPRESSION AND THE THREE WHERE CLAUSES CHARACTER-IDENTICAL TO THE SCRIPT
-- (backend/scripts/reconcile-incumbency.mjs, computeIncumbencyDrift). If they drift apart, this
-- passes while CI fails, which is worse than having no guard — you would then believe the question
-- had been asked.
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
   AND rc.politician_id IN (SELECT politician_id FROM _plan);

-- 🔴 `o2` IS THE SCRIPT'S OWN ALIAS AND IT IS A TRAP. Never write `o2.politician_id` anywhere near
-- this block. `check:occupancy` reads `o<digits>.politician_id` as the dropped essentials.offices
-- column — that is the repo's offices alias convention — and CC_0394 turned the "static guards" job
-- red on exactly that. Here `o2` is only ever read for `chamber_id`, which is safe. Rename it to
-- something not starting with `o` if you need any other column off it.

-- ▲▲ END OF BLOCK A ▲▲
UPDATE essentials.office_terms t
   SET politician_id = pr.keep,
       source = t.source || ' | merged onto ' || pr.keep::text || ' by CA_0536 (2026-12-05): duplicate '
                || pr.dup_name || ' / ' || pr.keep_name || ' rows'
  FROM _mv m JOIN _pair pr ON pr.dup = m.dup
 WHERE m.kind = 'term' AND t.id = m.id AND t.politician_id = pr.dup;

UPDATE essentials.race_candidates rc
   SET politician_id = pr.keep, updated_at = now()
  FROM _mv m JOIN _pair pr ON pr.dup = m.dup
 WHERE m.kind = 'race' AND rc.id = m.id AND rc.politician_id = pr.dup;

UPDATE meetings.speakers s
   SET politician_id = pr.keep
  FROM _mv m JOIN _pair pr ON pr.dup = m.dup
 WHERE m.kind = 'spk' AND s.id = m.id AND s.politician_id = pr.dup;

-- ▼▼ BLOCK B — PASTE AFTER YOUR LAST WRITE TO essentials.office_terms, BEFORE COMMIT ▼▼

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _plan;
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

-- ▲▲ END OF BLOCK B ▲▲
UPDATE essentials.politicians k
   SET alternate_names = ARRAY[pr.alias]
  FROM _pair pr
 WHERE k.id = pr.keep AND pr.alias IS NOT NULL AND coalesce(k.alternate_names, ARRAY[]::text[]) = ARRAY[]::text[];

UPDATE essentials.politicians d
   SET is_active = false,
       notes = COALESCE(d.notes, ARRAY[]::text[]) || ('CA_0536 (2026-12-05): DUPLICATE of ' || pr.keep::text || ' (' || pr.keep_name
               || '), found by check:duplicate-people. Its term(s) / race row moved there. Deactivated, not deleted.')::text
  FROM _pair pr
 WHERE d.id = pr.dup AND d.is_active;

-- ─── Post-verify ─────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.politicians d JOIN _pair pr ON pr.dup = d.id
   WHERE NOT d.is_active AND (SELECT count(*) FROM unnest(d.notes) x WHERE x LIKE 'CA_0536 (2026-12-05): DUPLICATE of%') = 1;
  IF v_n <> 4 THEN RAISE EXCEPTION 'POST: % of 4 duplicates inactive with one CA_0536 note', v_n; END IF;

  SELECT (SELECT count(*) FROM essentials.office_terms    WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM essentials.race_candidates WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM meetings.speakers          WHERE politician_id IN (SELECT dup FROM _pair))
    INTO v_n;
  IF v_n <> 0 THEN RAISE EXCEPTION 'POST: % row(s) still on the duplicates', v_n; END IF;

  SELECT count(*) INTO v_n FROM _mv m JOIN _pair pr ON pr.dup = m.dup
   WHERE (m.kind = 'term' AND EXISTS (SELECT 1 FROM essentials.office_terms x WHERE x.id = m.id AND x.politician_id = pr.keep))
      OR (m.kind = 'race' AND EXISTS (SELECT 1 FROM essentials.race_candidates x WHERE x.id = m.id AND x.politician_id = pr.keep))
      OR (m.kind = 'spk'  AND EXISTS (SELECT 1 FROM meetings.speakers x WHERE x.id = m.id AND x.politician_id = pr.keep));
  IF v_n <> 6 THEN RAISE EXCEPTION 'POST: % of 6 rows on their twin', v_n; END IF;

  -- the moved seats resolve to the twins (office-rooted)
  SELECT count(*) INTO v_n FROM essentials.office_current_holder och
   WHERE (och.office_id = '44cc2176-39e7-44d9-ad59-715ac4098acd' AND och.politician_id = '59c8b352-1ffb-44fc-89c2-68627ade8a8c')
      OR (och.office_id = '2128a02a-f953-4fda-bca6-2a1ffa20ff07' AND och.politician_id = '9664affa-96b6-461f-976e-6cdf077cbf11')
      OR (och.office_id = 'bcdd5dd1-6912-43ee-9117-97cc809def16' AND och.politician_id = '9664affa-96b6-461f-976e-6cdf077cbf11');
  IF v_n <> 3 THEN RAISE EXCEPTION 'POST: % of 3 moved seats resolve to the twin', v_n; END IF;

  -- the mirror trigger wrote no image
  SELECT count(*) INTO v_n FROM essentials.politician_images
   WHERE politician_id IN ('49b806b1-f15d-4998-a94e-de542d9e323e', '92b03e09-8251-4eb8-a50e-966d52a592e1');
  IF v_n <> 2 THEN RAISE EXCEPTION 'POST: race-row twins hold % images, expected 2', v_n; END IF;

  RAISE NOTICE 'CA_0536 applied: 4 duplicates merged and deactivated';
END $$;

COMMIT;
