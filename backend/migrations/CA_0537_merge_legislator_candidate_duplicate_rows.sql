-- CA_0537_merge_legislator_candidate_duplicate_rows.sql
-- Identity merge of 6 sitting state legislators, each split across two essentials.politicians rows: the LEGISLATOR row
-- (the seat, the voting record, cosponsorships, member-id maps, some compass answers) and a 2026 CANDIDATE row for
-- higher office (the race row, FEC link, quotes, most compass answers). The legislator row survives; everything on the
-- candidate row moves to it; the candidate row is deactivated with a note. Nothing is deleted.
--
-- Slot CA_0537 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews).
-- No migration runner exists; this file records SQL applied by hand (pure DML).
-- ✅ APPLIED to prod 2026-12-05 (approval: Chris Andrews) with scripts/apply-migration-file.mjs; every guard passed and
--   check:duplicate-people was re-run after it (pairs only dropped, none added).
--
-- 🔴 THIS FILE EDITS A CLOSED SEASON, WITH THE OVERRIDE THE TRIGGER ASKS FOR. Ruling 2026-12-05 (Chris Andrews), for
-- this file only: merge with the CA_0184 override, legislator row survives. Why not the CA_0270 route (keep the row
-- whose Season 1 answers would otherwise move)? For Braun, Boehnke, Roys and Hong BOTH rows carry Season 1 answers, so
-- no survivor avoids a closed-season write; for Warner and Garrett it would mean moving the whole legislative record
-- (thousands of vote rows, cosponsorships, member-id maps) onto the campaign row. This is an IDENTITY correction, not a
-- position change: no value, season, topic or topic_revision pin changes; each answer moves from one row of a person to
-- the other row of the SAME person. inform.allow_closed_season_write is set with SET LOCAL and RESET right after.
--
-- THE PAIRS (candidate row -> legislator row) AND THE EVIDENCE (official sources, read 2026-12-05):
--  1. JOHN BRAUN  04ff9d00 (WA-3 race row; fec_house H6WA03275; 6 S1 answers; 6 quotes) -> 755f24a5 (WA Senate LD20).
--     leg.wa.gov: "Senator John Braun Republican Leader Chamber Senate Party Republican District District 20". FEC
--     H6WA03275: "BRAUN, JOHN", WA-03, REP, Chehalis WA (LD20 is Lewis County).
--  2. TODD WARNER  b8175280 (TN-9 race row; fec_house H6TN09472; 5 S1 + 1 S2 answers) -> 0a90ac77 (TN House 92).
--     capitol.tn.gov h92: "Representative Todd Warner ... Republican Chapel Hill District 92". FEC H6TN09472: "WARNER,
--     WILLIAM TODD", TN-09, REP, Chapel Hill TN.
--  3. KELDA ROYS  715f33be (WI governor primary race row; 13 S1 + 2 S2 answers; 7 meetings.speakers) -> 3079710f (WI Senate 26).
--     legis.wisconsin.gov/senate/26/roys: "Senator Kelda Roys | Senate District 26". WEC August 2026 Partisan Primary
--     Summary Results, GOVERNOR: "Kelda Roys Democrat".
--  4. JOHNNY GARRETT  60870f17 (TN-6 race row, won; U.S. House term from 2027-01-03; fec_house H6TN06213; 4 S1 answers;
--     4 quotes) -> 34266501 (TN House 45, term ended 2026-11-02). capitol.tn.gov member page for H45 (archived 2025-11-29): "Representative Johnny
--     Garrett / Republican / Goodlettsville / District 45". FEC H6TN06213: "GARRETT, JOHNNY", TN-06, REP, Goodlettsville TN.
--  5. MATT BOEHNKE  f07bf4ef (WA-4 race row; 2 S1 answers; 2 quotes) -> 7736eecd (WA Senate LD8). leg.wa.gov: "Senator Matt
--     Boehnke Chamber Senate Party Republican District District 8". FEC H6WA04224: "BOEHNKE, MATTHEW", WA-04, REP, Kennewick.
--  6. FRANCESCA HONG  dfe4ad6a (WI governor primary race row; 15 S1 + 2 S2 answers; 9 meetings.speakers) -> f1212497
--     (WI Assembly 76). legis.wisconsin.gov/assembly/76/hong: "State Representative Francesca Hong ... District 76 -
--     Madison". WEC August 2026 Partisan Primary Summary Results, GOVERNOR: "Francesca Hong Democrat".
--
-- WHAT MOVES (measured 2026-12-05; the candidate rows hold nothing else — every table with a politician_id column was
--   counted):
--   - inform.politician_answers + their politician_context rows, for each (topic, season) the legislator row does NOT
--     already answer: 48 answers (43 Season 1, 5 Season 2). Context is COPIED to the survivor then removed from the
--     duplicate (politician_context_evidence references context by (politician_id, topic_id, season_id); the duplicates
--     hold no evidence rows). Left behind: Braun Taxes S1 and Roys Abortion S1, which BOTH rows answer with the SAME
--     value (4 / 4, 1 / 1) — the survivor already has them.
--   - 6 race_candidates rows (keep their own full_name); 1 office_terms row (Garrett's U.S. House term from 2027-01-03,
--     dates untouched); 3 politician_sources rows (FEC; contributions follow by source id), 3 fec_candidate_ids,
--     3 fec_pac_career; 12 essentials.quotes; 16 meetings.speakers; 1 inform.topic_research_outcomes (Braun, a topic the
--     survivor lacks); finance_summary for Braun and Garrett (the survivors have none).
--   🔴 PRIOR VALUES: finance_summary NULL on all 6 survivors (measured 2026-12-05).
-- NOT MOVED: politician_images (each row keeps its own; every survivor already has an image and a photo, so the
--   race_candidate_mirror_data trigger writes nothing). Names are identical on both rows, so no alias is added.
-- Garrett's TN House 45 term is already closed (term_end 2026-11-02); the current capitol.tn.gov h45 page names
--   "Representative Brian Stewart", member of the 115th General Assembly. Not touched here.
-- ⚠ The candidate rows keep their federal-seed external_ids (-530305, -470904, -559006, -470602, -530411, -559004). A
--   re-run of a federal candidate seed would find the deactivated row; nothing replays migrations.
--
-- ROLLBACK: with the same override, re-point the moved answers / context (keys in _ans) and every moved row (ids in
--   _mv) back to the duplicate; strip the ' | merged onto' suffix from term 61057ea8; finance_summary NULL on the 6
--   survivors; duplicates is_active = true and remove their CA_0537 note.
-- IDEMPOTENT: every step is guarded on its pre-image; a re-run moves nothing and every gate still passes.

BEGIN;

CREATE TEMP TABLE _pair (dup uuid PRIMARY KEY, keep uuid UNIQUE NOT NULL, who text NOT NULL) ON COMMIT DROP;
INSERT INTO _pair VALUES
  ('04ff9d00-cf63-4d3b-875a-48c027a46a37', '755f24a5-2330-4546-9679-d5f7fa94aaa9', 'John Braun'),
  ('b8175280-a47e-45f4-8ee4-594330e348cd', '0a90ac77-c426-4f4e-add8-f5454c42229f', 'Todd Warner'),
  ('715f33be-f879-4d31-ba5e-197438689dc3', '3079710f-a2bc-4e9d-a72a-69ba41722966', 'Kelda Roys'),
  ('60870f17-4e23-4f5a-9cf4-8d37870206f8', '34266501-a4d8-4d2c-83c6-ee49335cf0b9', 'Johnny Garrett'),
  ('f07bf4ef-4e79-4e25-b7a6-27c8ff49d286', '7736eecd-7c77-4de7-b2e4-ba0bf1aac7ec', 'Matt Boehnke'),
  ('dfe4ad6a-6017-4dc6-a2e9-a609bb7c232e', 'f1212497-7049-413a-ac19-81c5baba900d', 'Francesca Hong');

-- the answers to move: on the duplicate, for a (topic, season) the survivor does not answer. On a re-run they are on
-- the survivor already, so this is empty; the pre-flight accepts 48 or 0.
CREATE TEMP TABLE _ans (dup uuid, keep uuid, topic_id uuid, season_id uuid, PRIMARY KEY (dup, topic_id, season_id)) ON COMMIT DROP;
INSERT INTO _ans
SELECT pr.dup, pr.keep, a.topic_id, a.season_id
  FROM _pair pr JOIN inform.politician_answers a ON a.politician_id = pr.dup
 WHERE NOT EXISTS (SELECT 1 FROM inform.politician_answers k
                    WHERE k.politician_id = pr.keep AND k.topic_id = a.topic_id AND k.season_id = a.season_id);

-- every other row that moves, by id (snapshot of what sits on the duplicates now)
CREATE TEMP TABLE _mv ON COMMIT DROP AS
SELECT 'race'::text AS kind, rc.id, pr.dup, pr.keep FROM essentials.race_candidates rc JOIN _pair pr ON pr.dup = rc.politician_id
UNION ALL SELECT 'term',  t.id,  pr.dup, pr.keep FROM essentials.office_terms t JOIN _pair pr ON pr.dup = t.politician_id
UNION ALL SELECT 'src',   s.id,  pr.dup, pr.keep FROM transparent_motivations.politician_sources s JOIN _pair pr ON pr.dup = s.essentials_politician_id
UNION ALL SELECT 'quote', q.id,  pr.dup, pr.keep FROM essentials.quotes q JOIN _pair pr ON pr.dup = q.politician_id
UNION ALL SELECT 'spk',   sp.id, pr.dup, pr.keep FROM meetings.speakers sp JOIN _pair pr ON pr.dup = sp.politician_id;

CREATE TEMP TABLE _plan ON COMMIT DROP AS SELECT dup AS politician_id FROM _pair UNION SELECT keep FROM _pair;

-- ─── Pre-flight ──────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE v_n int; v_first boolean;
BEGIN
  SELECT count(*) INTO v_n FROM _pair pr
    JOIN essentials.politicians d ON d.id = pr.dup  AND d.full_name = pr.who
    JOIN essentials.politicians k ON k.id = pr.keep AND k.full_name = pr.who AND k.is_active;
  IF v_n <> 6 THEN RAISE EXCEPTION 'PRE: % of 6 pairs carry the reviewed name with an active survivor', v_n; END IF;

  -- each survivor is the legislator row: it holds a state-legislature term (Garrett's TN House 45 term already
  -- ended 2026-11-02; the other five are open or end in January 2027)
  SELECT count(DISTINCT pr.keep) INTO v_n FROM _pair pr JOIN essentials.office_terms t ON t.politician_id = pr.keep
    JOIN essentials.offices o ON o.id = t.office_id JOIN essentials.chambers ch ON ch.id = o.chamber_id
   WHERE ch.name ~* '(senate|house of representatives|assembly)';
  IF v_n <> 6 THEN RAISE EXCEPTION 'PRE: % of 6 survivors hold a state-legislature term', v_n; END IF;

  v_first := EXISTS (SELECT 1 FROM essentials.politicians d JOIN _pair pr ON pr.dup = d.id WHERE d.is_active);

  IF v_first THEN
    SELECT count(*) INTO v_n FROM _ans;
    IF v_n <> 48 THEN RAISE EXCEPTION 'PRE: % answers to move, expected 48', v_n; END IF;
    SELECT count(*) INTO v_n FROM _ans x JOIN inform.seasons s ON s.id = x.season_id WHERE s.status = 'closed';
    IF v_n <> 43 THEN RAISE EXCEPTION 'PRE: % closed-season answers to move, expected 43', v_n; END IF;
    SELECT count(*) INTO v_n FROM _mv;
    IF v_n <> 38 THEN RAISE EXCEPTION 'PRE: % rows to move, expected 38 (6 race, 1 term, 3 src, 12 quote, 16 spk)', v_n; END IF;
    SELECT count(*) INTO v_n FROM _mv WHERE kind = 'race';  IF v_n <> 6  THEN RAISE EXCEPTION 'PRE: % race rows', v_n; END IF;
    SELECT count(*) INTO v_n FROM _mv WHERE kind = 'term';  IF v_n <> 1  THEN RAISE EXCEPTION 'PRE: % terms', v_n; END IF;
    SELECT count(*) INTO v_n FROM _mv WHERE kind = 'src';   IF v_n <> 3  THEN RAISE EXCEPTION 'PRE: % sources', v_n; END IF;
    SELECT count(*) INTO v_n FROM _mv WHERE kind = 'quote'; IF v_n <> 12 THEN RAISE EXCEPTION 'PRE: % quotes', v_n; END IF;
    SELECT count(*) INTO v_n FROM _mv WHERE kind = 'spk';   IF v_n <> 16 THEN RAISE EXCEPTION 'PRE: % speakers', v_n; END IF;
    SELECT count(*) INTO v_n FROM essentials.office_terms
     WHERE id = '61057ea8-9a0d-470a-9f88-f7ea965e2710' AND politician_id = '60870f17-4e23-4f5a-9cf4-8d37870206f8'
       AND office_id = '5f80659d-9fb7-445b-b576-28668cbcec34' AND term_start = DATE '2027-01-03';
    IF v_n <> 1 THEN RAISE EXCEPTION 'PRE: Garrett''s U.S. House term is not in its reviewed state'; END IF;
  ELSE
    SELECT count(*) INTO v_n FROM _ans; IF v_n <> 0 THEN RAISE EXCEPTION 'PRE (re-run): % answers still to move', v_n; END IF;
  END IF;

  -- every answer to move has its context row, and the survivor has none for that key
  SELECT count(*) INTO v_n FROM _ans x
   WHERE NOT EXISTS (SELECT 1 FROM inform.politician_context c WHERE c.politician_id = x.dup AND c.topic_id = x.topic_id AND c.season_id = x.season_id)
      OR EXISTS (SELECT 1 FROM inform.politician_context c WHERE c.politician_id = x.keep AND c.topic_id = x.topic_id AND c.season_id = x.season_id);
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % answer(s) lack a context row or collide on the survivor', v_n; END IF;

  -- answers both rows give: identical values only (left on the duplicate)
  SELECT count(*) INTO v_n FROM _pair pr JOIN inform.politician_answers a ON a.politician_id = pr.dup
    JOIN inform.politician_answers k ON k.politician_id = pr.keep AND k.topic_id = a.topic_id AND k.season_id = a.season_id
   WHERE k.value IS DISTINCT FROM a.value;
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % answer(s) CONFLICT between the rows; this file does not choose', v_n; END IF;

  -- tables this file does not move are empty on the duplicates
  SELECT (SELECT count(*) FROM inform.politician_context_evidence WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM inform.evidence_items              WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM inform.stance_research_review      WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM inform.own_words_passages          WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM inform.stance_coder_labels         WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM inform.stance_gold_labels          WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM essentials.politician_contacts     WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM essentials.politician_name_aliases WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM essentials.legislative_politician_id_map WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM essentials.legislative_service     WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM essentials.legislative_bill_cosponsors WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM essentials.legislative_sponsorships WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM essentials.zip_politicians         WHERE politician_id IN (SELECT dup FROM _pair))
    INTO v_n;
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % row(s) on the duplicates in tables this file does not move', v_n; END IF;

  -- FEC side tables: survivors hold none (PK on fec_pac_career.politician_id; unique source index)
  SELECT (SELECT count(*) FROM transparent_motivations.fec_pac_career WHERE politician_id IN (SELECT keep FROM _pair))
       + (SELECT count(*) FROM transparent_motivations.politician_sources WHERE essentials_politician_id IN (SELECT keep FROM _pair))
    INTO v_n;
  IF v_first AND v_n <> 0 THEN RAISE EXCEPTION 'PRE: survivors already hold % FEC row(s)', v_n; END IF;
  -- topic_research_outcomes: the duplicate's keys are free on the survivor
  SELECT count(*) INTO v_n FROM _pair pr JOIN inform.topic_research_outcomes x ON x.politician_id = pr.dup
    JOIN inform.topic_research_outcomes k ON k.politician_id = pr.keep AND k.topic_id = x.topic_id AND k.season_id = x.season_id;
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % topic_research_outcomes key(s) collide', v_n; END IF;

  -- every survivor has an image and a photo (the mirror trigger will write nothing); finance_summary NULL or copied
  SELECT count(*) INTO v_n FROM _pair pr JOIN essentials.politicians k ON k.id = pr.keep
   WHERE coalesce(k.photo_custom_url, '') <> '' AND (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = k.id) = 1;
  IF v_n <> 6 THEN RAISE EXCEPTION 'PRE: % of 6 survivors have a photo and exactly one image', v_n; END IF;
  SELECT count(*) INTO v_n FROM _pair pr JOIN essentials.politicians k ON k.id = pr.keep JOIN essentials.politicians d ON d.id = pr.dup
   WHERE NOT (k.finance_summary IS NULL OR k.finance_summary = d.finance_summary);
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % survivor(s) carry a different finance_summary', v_n; END IF;

  RAISE NOTICE 'CA_0537 pre-flight OK';
END $$;

-- ─── 1. Answers and context (closed-season override, identity fix only) ──────────────────────────
SET LOCAL inform.allow_closed_season_write = 'on';

INSERT INTO inform.politician_context (politician_id, topic_id, reasoning, sources, season_id, topic_revision_id, editor_id,
                                       created_at, updated_at, evidence_tier, summary_sha256)
SELECT x.keep, c.topic_id, c.reasoning, c.sources, c.season_id, c.topic_revision_id, c.editor_id,
       c.created_at, c.updated_at, c.evidence_tier, c.summary_sha256
  FROM _ans x JOIN inform.politician_context c ON c.politician_id = x.dup AND c.topic_id = x.topic_id AND c.season_id = x.season_id;

UPDATE inform.politician_context_evidence e SET politician_id = x.keep
  FROM _ans x WHERE e.politician_id = x.dup AND e.topic_id = x.topic_id AND e.season_id = x.season_id;

DELETE FROM inform.politician_context c
 USING _ans x WHERE c.politician_id = x.dup AND c.topic_id = x.topic_id AND c.season_id = x.season_id;

UPDATE inform.politician_answers a SET politician_id = x.keep
  FROM _ans x WHERE a.politician_id = x.dup AND a.topic_id = x.topic_id AND a.season_id = x.season_id;

RESET inform.allow_closed_season_write;

UPDATE inform.topic_research_outcomes tro SET politician_id = pr.keep
  FROM _pair pr
 WHERE tro.politician_id = pr.dup
   AND NOT EXISTS (SELECT 1 FROM inform.topic_research_outcomes k WHERE k.politician_id = pr.keep AND k.topic_id = tro.topic_id AND k.season_id = tro.season_id);

-- ─── 2. Campaign data: FEC links, quotes, speakers ───────────────────────────────────────────────
UPDATE transparent_motivations.politician_sources s SET essentials_politician_id = m.keep, updated_at = now()
  FROM _mv m WHERE m.kind = 'src' AND s.id = m.id AND s.essentials_politician_id = m.dup;
UPDATE transparent_motivations.fec_candidate_ids f SET politician_id = pr.keep, updated_at = now()
  FROM _pair pr WHERE f.politician_id = pr.dup;
UPDATE transparent_motivations.fec_pac_career f SET politician_id = pr.keep
  FROM _pair pr WHERE f.politician_id = pr.dup;
UPDATE essentials.quotes q SET politician_id = m.keep
  FROM _mv m WHERE m.kind = 'quote' AND q.id = m.id AND q.politician_id = m.dup;
UPDATE meetings.speakers sp SET politician_id = m.keep
  FROM _mv m WHERE m.kind = 'spk' AND sp.id = m.id AND sp.politician_id = m.dup;

-- ─── 3. Garrett's U.S. House term and the six race rows (incumbency guard around the term write) ─
-- ▼▼ BLOCK A — PASTE BEFORE YOUR FIRST WRITE TO essentials.office_terms ▼▼

-- @incumbency-decision: gated — re-points Garrett's U.S. House term (from 2027-01-03, dates untouched) from his candidate row to his legislator row, together with his TN-6 race row; the other five candidates' race rows move in the same file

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
   SET politician_id = m.keep,
       source = t.source || ' | merged onto ' || m.keep::text || ' by CA_0537 (2026-12-05): duplicate candidate / legislator rows'
  FROM _mv m WHERE m.kind = 'term' AND t.id = m.id AND t.politician_id = m.dup;

UPDATE essentials.race_candidates rc SET politician_id = m.keep, updated_at = now()
  FROM _mv m WHERE m.kind = 'race' AND rc.id = m.id AND rc.politician_id = m.dup;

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
-- ─── 4. finance_summary follows the campaign; deactivate the candidate rows ──────────────────────
UPDATE essentials.politicians k
   SET finance_summary = d.finance_summary
  FROM _pair pr JOIN essentials.politicians d ON d.id = pr.dup
 WHERE k.id = pr.keep AND k.finance_summary IS NULL AND d.finance_summary IS NOT NULL;

UPDATE essentials.politicians d
   SET is_active = false,
       notes = COALESCE(d.notes, ARRAY[]::text[]) || ('CA_0537 (2026-12-05): DUPLICATE of ' || pr.keep::text || ' (' || pr.who
               || ', the sitting legislator row), found by check:duplicate-people. Its 2026 race row, campaign data and the '
               || 'compass answers the legislator row lacked moved there (closed-season override, identity fix). Answers both '
               || 'rows gave with the same value stay here. Deactivated, not deleted.')::text
  FROM _pair pr
 WHERE d.id = pr.dup AND d.is_active;

-- ─── Post-verify ─────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE v_n int;
BEGIN
  IF coalesce(current_setting('inform.allow_closed_season_write', true), '') = 'on' THEN
    RAISE EXCEPTION 'POST: the closed-season override is still on';
  END IF;

  SELECT count(*) INTO v_n FROM essentials.politicians d JOIN _pair pr ON pr.dup = d.id
   WHERE NOT d.is_active AND (SELECT count(*) FROM unnest(d.notes) x WHERE x LIKE 'CA_0537 (2026-12-05): DUPLICATE of%') = 1;
  IF v_n <> 6 THEN RAISE EXCEPTION 'POST: % of 6 duplicates inactive with one CA_0537 note', v_n; END IF;

  -- nothing the survivor lacks is left on a duplicate; only same-value answers remain (Braun Taxes, Roys Abortion)
  SELECT count(*) INTO v_n FROM _pair pr JOIN inform.politician_answers a ON a.politician_id = pr.dup
   WHERE NOT EXISTS (SELECT 1 FROM inform.politician_answers k WHERE k.politician_id = pr.keep AND k.topic_id = a.topic_id
                       AND k.season_id = a.season_id AND k.value = a.value);
  IF v_n <> 0 THEN RAISE EXCEPTION 'POST: % answer(s) on a duplicate that the survivor does not match', v_n; END IF;
  SELECT count(*) INTO v_n FROM _pair pr JOIN inform.politician_answers a ON a.politician_id = pr.dup;
  IF v_n <> 2 THEN RAISE EXCEPTION 'POST: % answers left on the duplicates, expected 2 (same-value)', v_n; END IF;

  -- every survivor answer has its context row; no orphan context left on the duplicates
  SELECT count(*) INTO v_n FROM _pair pr JOIN inform.politician_answers a ON a.politician_id = pr.keep
   WHERE NOT EXISTS (SELECT 1 FROM inform.politician_context c WHERE c.politician_id = pr.keep AND c.topic_id = a.topic_id AND c.season_id = a.season_id);
  IF v_n <> 0 THEN RAISE EXCEPTION 'POST: % survivor answer(s) without a context row', v_n; END IF;
  SELECT count(*) INTO v_n FROM _pair pr JOIN inform.politician_context c ON c.politician_id = pr.dup
   WHERE NOT EXISTS (SELECT 1 FROM inform.politician_answers a WHERE a.politician_id = pr.dup AND a.topic_id = c.topic_id AND a.season_id = c.season_id);
  IF v_n <> 0 THEN RAISE EXCEPTION 'POST: % orphan context row(s) on the duplicates', v_n; END IF;

  -- every other moved row is on its survivor, and nothing of those kinds remains on a duplicate
  SELECT count(*) INTO v_n FROM _mv m
   WHERE (m.kind = 'race'  AND NOT EXISTS (SELECT 1 FROM essentials.race_candidates x WHERE x.id = m.id AND x.politician_id = m.keep))
      OR (m.kind = 'term'  AND NOT EXISTS (SELECT 1 FROM essentials.office_terms x WHERE x.id = m.id AND x.politician_id = m.keep))
      OR (m.kind = 'src'   AND NOT EXISTS (SELECT 1 FROM transparent_motivations.politician_sources x WHERE x.id = m.id AND x.essentials_politician_id = m.keep))
      OR (m.kind = 'quote' AND NOT EXISTS (SELECT 1 FROM essentials.quotes x WHERE x.id = m.id AND x.politician_id = m.keep))
      OR (m.kind = 'spk'   AND NOT EXISTS (SELECT 1 FROM meetings.speakers x WHERE x.id = m.id AND x.politician_id = m.keep));
  IF v_n <> 0 THEN RAISE EXCEPTION 'POST: % moved row(s) not on their survivor', v_n; END IF;
  SELECT (SELECT count(*) FROM essentials.race_candidates WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM essentials.office_terms    WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM essentials.quotes          WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM meetings.speakers          WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM transparent_motivations.politician_sources WHERE essentials_politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM transparent_motivations.fec_candidate_ids  WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM transparent_motivations.fec_pac_career     WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM inform.topic_research_outcomes             WHERE politician_id IN (SELECT dup FROM _pair))
    INTO v_n;
  IF v_n <> 0 THEN RAISE EXCEPTION 'POST: % row(s) still on the duplicates', v_n; END IF;

  -- Garrett's U.S. House seat resolves to the survivor from 2027 (office-rooted, next-term view)
  SELECT count(*) INTO v_n FROM essentials.office_terms
   WHERE id = '61057ea8-9a0d-470a-9f88-f7ea965e2710' AND politician_id = '34266501-a4d8-4d2c-83c6-ee49335cf0b9'
     AND term_start = DATE '2027-01-03' AND strpos(source, 'merged onto 34266501-a4d8-4d2c-83c6-ee49335cf0b9 by CA_0537') > 0;
  IF v_n <> 1 THEN RAISE EXCEPTION 'POST: Garrett''s U.S. House term not moved and marked'; END IF;

  -- survivors keep their seats, single image, and gained finance_summary where the campaign had one
  SELECT count(*) INTO v_n FROM _pair pr JOIN essentials.politicians k ON k.id = pr.keep
   WHERE k.is_active AND (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = k.id) = 1;
  IF v_n <> 6 THEN RAISE EXCEPTION 'POST: % of 6 survivors active with one image', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.politicians
   WHERE (id = '755f24a5-2330-4546-9679-d5f7fa94aaa9' AND (finance_summary->>'total_raised')::numeric = 3311756.42)
      OR (id = '34266501-a4d8-4d2c-83c6-ee49335cf0b9' AND (finance_summary->>'total_raised')::numeric = 3000586.11);
  IF v_n <> 2 THEN RAISE EXCEPTION 'POST: finance_summary on % of 2 survivors', v_n; END IF;

  RAISE NOTICE 'CA_0537 applied: 6 legislator/candidate pairs merged onto the legislator rows; override off';
END $$;

COMMIT;
