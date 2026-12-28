-- CA_0791_fossil_fuels_s3_rev5_easier_harder.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-24.
-- APPLIED 2026-12-24 on production after Chris Andrews' yes: revision 5 = 00f12400-8a6a-45a2-9433-7bf97009211c (approved/parked, pinned in
-- draft Season 3); revision 4 rejected; 964 answer and 964 context rows carried; open Season 2 pin unchanged.
-- Dry run on prod 2026-12-24 (rolled back): gate OK once, and twice in one transaction (second run carried 0 rows);
-- voter answers 7 reworded, 1 invalidated; read back afterwards unchanged.
--
-- =============================================================================
-- CA_0791: fossil-fuels, Season 3 revision 5 (easier or harder), approved and pinned in the DRAFT season;
--          the draft-season rows are carried from revision 4
-- =============================================================================
-- Built from CA_0412 (gun-policy revision 6), the precedent for replacing an approved, unpublished revision.
--
-- WHAT THIS DOES
--   0b. Drops the two pin keys, moves the draft-season pin back to the published revision 3 and rejects revision 4
--       (94431d39-557b-4ad2-b41b-3be4d661638f), approved and parked by CA_0779, never published.
--   1.  Proposes revision 5: change_class substantive, version 2 (one above the published revision 3). Question: Should government make it easier or harder to drill and mine for fossil fuels (oil, gas and coal)?
--       Rungs:
--        1  Phase out all drilling and mining, including sites already running.
--        2  Stop approving new drilling and mining.
--        3  Allow new drilling and mining, but under today's rules and taxes or tougher ones.
--        4  Make it easier or cheaper to drill and mine where it's already allowed.
--        5  Open public land and waters where drilling and mining are banned now.
--       Rung map from revision 3: 1, 2, 4 and 5 carry; 3 is asked again. Approved and PARKED, not published.
--   1b. Pins revision 5 in the draft season and re-points every draft-season politician_answers and
--       politician_context row on this topic from revision 4 to 5 (no value, reasoning or evidence changes),
--       then re-adds the pin keys, which re-checks every row. All in one transaction.
--   2.  Post-verify gate.
--
-- OLD VALUES (to reverse): the draft season pinned 94431d39-557b-4ad2-b41b-3be4d661638f, status approved; its texts are
-- in CA_0779 and stay in the table under status rejected.
-- 🔴 964 draft-season answers were counted on 2026-12-24. RE-READ the count before every run: another session may write.
-- 🔴 politician_answers and politician_context are locked while this runs (a few seconds); lock_timeout is 5 s.
-- =============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

-- ── 0. Preconditions ─────────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topics
                 WHERE id = 'a22215c3-6693-4bc2-b248-01aebba14570' AND topic_key = 'fossil-fuels') THEN
    RAISE EXCEPTION 'CA_0791 precondition: fossil-fuels topic id/key mismatch';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0791 precondition: the target season is not a draft (its pins would be frozen)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND status = 'open') THEN
    RAISE EXCEPTION 'CA_0791 precondition: 86d893a1-c1a2-4bbf-b4e5-69ec43221194 is not the open season';
  END IF;
  -- The open season's pin for this topic. It is usually 58796165-cd12-44de-a9b6-84df43f6eda0, but not when a clarifying
  -- revision was published after the open season locked its pins (the season keeps the older pin and
  -- is served the newer text by version). Fill c8e12b53-64f6-48ac-9c2d-0a3cf4d3df9b from the facts query's 'pin' row.
  IF NOT EXISTS (SELECT 1 FROM inform.season_questions
                 WHERE season_id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND topic_id = 'a22215c3-6693-4bc2-b248-01aebba14570'
                   AND topic_revision_id = 'c8e12b53-64f6-48ac-9c2d-0a3cf4d3df9b') THEN
    RAISE EXCEPTION 'CA_0791 precondition: the open season does not pin c8e12b53-64f6-48ac-9c2d-0a3cf4d3df9b for this topic';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = '58796165-cd12-44de-a9b6-84df43f6eda0' AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0791 precondition: 58796165-cd12-44de-a9b6-84df43f6eda0 is not the current published revision';
  END IF;
  -- Revision 5 replaces revision 4 (94431d39-557b-4ad2-b41b-3be4d661638f, approved and parked by CA_0779, pinned in the draft
  -- season). On a first run it must still be approved and pinned there; on a re-run it is rejected.
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = '94431d39-557b-4ad2-b41b-3be4d661638f' AND topic_id = 'a22215c3-6693-4bc2-b248-01aebba14570'
                   AND status IN ('approved','rejected')) THEN
    RAISE EXCEPTION 'CA_0791 precondition: revision 4 94431d39-557b-4ad2-b41b-3be4d661638f is missing or not approved/rejected';
  END IF;
  IF EXISTS (SELECT 1 FROM inform.compass_topic_revisions WHERE id = '94431d39-557b-4ad2-b41b-3be4d661638f' AND status = 'approved')
     AND NOT EXISTS (SELECT 1 FROM inform.season_questions
                      WHERE season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND topic_id = 'a22215c3-6693-4bc2-b248-01aebba14570'
                        AND topic_revision_id = '94431d39-557b-4ad2-b41b-3be4d661638f') THEN
    RAISE EXCEPTION 'CA_0791 precondition: revision 4 is approved but the draft season does not pin it';
  END IF;
  -- The draft-season rows on this topic are CARRIED to the new revision, not refused (RULINGS.md, Stage 4:
  -- "a draft that replaces an approved, unpublished revision"; precedent CA_0412). The count was read just
  -- before the dry run; other sessions write rows on this topic, so RE-READ it before every run.
  IF (SELECT count(*) FROM inform.politician_answers
       WHERE topic_id = 'a22215c3-6693-4bc2-b248-01aebba14570' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075') <> 964 THEN
    RAISE EXCEPTION 'CA_0791 precondition: expected 964 draft-season answers on this topic (re-measure; another session may have written rows)';
  END IF;
  IF EXISTS (SELECT 1 FROM inform.politician_answers
              WHERE topic_id = 'a22215c3-6693-4bc2-b248-01aebba14570' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075'
                AND topic_revision_id NOT IN ('94431d39-557b-4ad2-b41b-3be4d661638f')
                AND topic_revision_id NOT IN (SELECT id FROM inform.compass_topic_revisions WHERE topic_id = 'a22215c3-6693-4bc2-b248-01aebba14570' AND revision = 5)) THEN
    RAISE EXCEPTION 'CA_0791 precondition: a draft-season answer cites a revision other than 4 or 5';
  END IF;
END $$;

CREATE TEMP TABLE IF NOT EXISTS slot_pre_answers ON COMMIT DROP AS
  SELECT politician_id, value FROM inform.politician_answers
   WHERE topic_id = 'a22215c3-6693-4bc2-b248-01aebba14570' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075';

-- ── 0b. Reject revision 4 (approved, pinned, never published) ───────────────────────────────────
-- The pin keys are dropped first: the draft-season rows cite revision 4 until step 1b re-points them.
ALTER TABLE inform.politician_answers DROP CONSTRAINT IF EXISTS politician_answers_pin_fkey;
ALTER TABLE inform.politician_context DROP CONSTRAINT IF EXISTS politician_context_pin_fkey;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM inform.compass_topic_revisions WHERE id = '94431d39-557b-4ad2-b41b-3be4d661638f' AND status = 'approved') THEN
    PERFORM inform.admin_season_pin_revision('7b3a066c-815d-43b2-a6a0-6a3029778075', 'a22215c3-6693-4bc2-b248-01aebba14570', '58796165-cd12-44de-a9b6-84df43f6eda0', '854fbc06-40fc-458d-b523-20ef8e5ad1b2');
    PERFORM inform.admin_reject_topic_revision('94431d39-557b-4ad2-b41b-3be4d661638f', '854fbc06-40fc-458d-b523-20ef8e5ad1b2',
      $why$Replaced before Season 3 opened by revision 5: the question asks easier or harder, and rungs 3 and 4 now cover rules on how companies drill and taxes on drilling (Chris Andrews, 2026-12-24). Research folder TRAIL.md T62 to T64.$why$);
    RAISE NOTICE 'CA_0791: draft season re-pinned to revision 3 and revision 4 rejected (replaced)';
  ELSE
    RAISE NOTICE 'CA_0791: revision 4 already rejected — skipping';
  END IF;
END $$;

-- ── 1. Lifecycle: propose → set guidance → approve (park) → pin in the draft season ─────────────
DO $$
DECLARE
  v_actor    CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_key      CONSTANT text := 'fossil-fuels';
  v_topic    CONSTANT uuid := 'a22215c3-6693-4bc2-b248-01aebba14570';
  v_draft    CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_guidance CONSTANT text := $g$Whether to end it, limit it, or make it easier.$g$;
  v_rungs    CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Phase out all drilling and mining, including sites already running.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Stop approving new drilling and mining.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Allow new drilling and mining, but under today's rules and taxes or tougher ones.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Make it easier or cheaper to drill and mine where it's already allowed.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Open public land and waters where drilling and mining are banned now.$r5$)
  );
  v_open     uuid;
  v_new      uuid;
BEGIN
  -- The new revision is the approved/published revision 5 whose five rungs match these texts
  -- exactly. Requiring the number stops an older revision that happens to share the rung texts from
  -- being taken for it.
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.id <> '58796165-cd12-44de-a9b6-84df43f6eda0' AND r.revision = 5
     AND r.status IN ('approved','published')
     AND (SELECT count(*) FROM inform.compass_stance_revisions s
           JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
          WHERE s.topic_revision_id = r.id) = 5
   ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NOT NULL THEN
    RAISE NOTICE 'CA_0791: approved revision already present (%) — skipping propose/approve.', v_new;
  ELSE
    SELECT id INTO v_open FROM inform.compass_topic_revisions
     WHERE topic_id = v_topic AND status IN ('draft','approved');
    IF v_open IS NOT NULL THEN
      RAISE EXCEPTION 'CA_0791: topic already has an open revision % — resolve it first', v_open;
    END IF;

    v_new := inform.admin_propose_topic_revision(
      v_key, v_actor, 'substantive',
      $t$Fossil Fuel Policy$t$, $st$Fossil Fuels$st$,
      $q$Should government make it easier or harder to drill and mine for fossil fuels (oil, gas and coal)?$q$,
      v_rungs,
      $rat$L1 poles: 1 = "Drilling and mining for fossil fuels ends, including at sites already running"; 5 = "Drilling and mining are allowed on public land and waters where they are banned now".
Axis: how hard or easy the government makes it to drill and mine for oil, gas and coal.
Rungs: 1 existing production ends too; 2 no new approvals; 3 new drilling allowed, with today's rules and taxes kept or made tougher; 4 rules loosened, approvals sped up or taxes on drilling and mining cut, where it is already allowed; 5 closed public land or waters opened.
It replaces revision 4 (approved 2026-12-22 by CA_0779, pinned in the draft season, never published). Rungs 2 and 5 keep their meaning, and rung 1 too. Rungs 3 and 4 widen: rules on HOW companies drill or mine, and taxes on drilling and mining, now count beside rules on where.
Why: in Stage 5, about 40% of the people with evidence fitted no rung. 805 state legislators had acted only on how companies drill, on taxes, or through general resolutions, and 95% of them leaned one way.
Checks (research folder, TRAIL.md T62 and T63): votes on taxes match the side of the same person's drilling votes 93% of the time (29 people), votes on how companies work 91% (221 people). Two clean readers put 72 real bills on the rungs and agreed on 68 (94.4%); all 8 made-up bills were right for both. That reading used a longer wording of the same acts (version 5). Nine versions were tried in all. This one, version 9, passed two wording exams: 23 of 24 neighbour comparisons easy and 12 of 12 opinions as expected in each. Versions 6, 7 and 8 failed.
Not on this topic: pipelines and exports, power plants, carbon capture, climate lawsuits. A bill that only makes companies disclose something shows a side, not a rung.
Rung map from revision 3: 1, 2, 4 and 5 keep the voter's position; 3 (steady production) has no single new home, so it is asked again. The same map as revision 4.
Rulings (Chris Andrews, 2026-12-24): this wording, with taxes on drilling included; pipelines and fossil fuels in general stay off.
T5: the draft Season 3 rows on this topic are carried to this revision unchanged in this migration (a draft that replaces an approved, unpublished revision); the people the wider rungs touch are then coded again. The 16 Season 2 seats stay on the Season 2 pin.
Expert review is owed, as for revision 4.$rat$,
      $pub$This topic now asks one thing: should government make it easier or harder to drill and mine for oil, gas and coal? The earlier version asked how much fossil fuel the country should produce, but no law sets that amount, so it was hard to tell from a public record where an official stood. The middle answer now covers keeping today's rules and taxes on drilling or making them tougher. If you chose the middle answer before, we will ask you again, because it no longer means the same thing. If you chose any other answer, it carries over.$pub$,
      $ref$s3-prep-fossil-fuel-policy/ (local research folder): TRAIL.md T62 to T64, ladder/wording-test-9a and 9b, stage5/state-read-v5/, stage4-r5/$ref$,
      '{"1": 1, "2": 2, "3": "invalidated", "4": 4, "5": 5}'::jsonb
    );

    -- guidance is not a propose parameter: set it on the draft row BEFORE approving.
    UPDATE inform.compass_topic_revisions SET guidance = v_guidance
     WHERE id = v_new AND status = 'draft';
    IF NOT FOUND THEN RAISE EXCEPTION 'CA_0791: could not set guidance on draft revision %', v_new; END IF;

    PERFORM inform.admin_approve_topic_revision(v_new, v_actor);  -- approve, NOT publish (park)
    RAISE NOTICE 'CA_0791: proposed + approved (parked) substantive revision %', v_new;
  END IF;

END $$;

-- ── 1b. Pin the new revision and carry the draft-season rows to it ───────────────────────────────
DO $$
DECLARE
  v_actor CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_topic CONSTANT uuid := 'a22215c3-6693-4bc2-b248-01aebba14570';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_rev4  CONSTANT uuid := '94431d39-557b-4ad2-b41b-3be4d661638f';
  v_new   uuid;
  v_a     int;
  v_c     int;
BEGIN
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.revision = 5 AND r.status = 'approved';
  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0791 carry: approved revision 5 not found'; END IF;
  PERFORM inform.admin_season_pin_revision(v_draft, v_topic, v_new, v_actor);
  UPDATE inform.politician_answers SET topic_revision_id = v_new
   WHERE topic_id = v_topic AND season_id = v_draft AND topic_revision_id = v_rev4;
  GET DIAGNOSTICS v_a = ROW_COUNT;
  UPDATE inform.politician_context SET topic_revision_id = v_new
   WHERE topic_id = v_topic AND season_id = v_draft AND topic_revision_id = v_rev4;
  GET DIAGNOSTICS v_c = ROW_COUNT;
  RAISE NOTICE 'CA_0791: draft season pinned to revision %; carried % answer and % context row(s)', v_new, v_a, v_c;
END $$;
ALTER TABLE inform.politician_answers
  ADD CONSTRAINT politician_answers_pin_fkey
  FOREIGN KEY (season_id, topic_id, topic_revision_id)
  REFERENCES inform.season_questions (season_id, topic_id, topic_revision_id);
ALTER TABLE inform.politician_context
  ADD CONSTRAINT politician_context_pin_fkey
  FOREIGN KEY (season_id, topic_id, topic_revision_id)
  REFERENCES inform.season_questions (season_id, topic_id, topic_revision_id);

-- ── 2. Post-verify gate ──────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_topic CONSTANT uuid := 'a22215c3-6693-4bc2-b248-01aebba14570';
  v_openS CONSTANT uuid := '86d893a1-c1a2-4bbf-b4e5-69ec43221194';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_prev  CONSTANT uuid := '58796165-cd12-44de-a9b6-84df43f6eda0';
  v_openPin CONSTANT uuid := 'c8e12b53-64f6-48ac-9c2d-0a3cf4d3df9b';
  v_rungs CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Phase out all drilling and mining, including sites already running.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Stop approving new drilling and mining.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Allow new drilling and mining, but under today's rules and taxes or tougher ones.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Make it easier or cheaper to drill and mine where it's already allowed.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Open public land and waters where drilling and mining are banned now.$r5$)
  );
  v_new   uuid;
  v_ver   int;
  v_num   int;
  v_stat  text;
  v_curr  boolean;
  v_title text;
  v_short text;
  v_q     text;
  v_g     text;
  v_rat   text;
  v_map   jsonb;
  v_n     int;
  v_pin   uuid;
  v_disp  text;
BEGIN
  SELECT r.id, r.version, r.revision, r.status::text, r.is_current, r.title, r.short_title,
         r.question_text, r.guidance, r.rationale, r.rung_map
    INTO v_new, v_ver, v_num, v_stat, v_curr, v_title, v_short, v_q, v_g, v_rat, v_map
  FROM inform.compass_topic_revisions r
  WHERE r.topic_id = v_topic AND r.id <> '58796165-cd12-44de-a9b6-84df43f6eda0' AND r.revision = 5
    AND (SELECT count(*) FROM inform.compass_stance_revisions s
          JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
         WHERE s.topic_revision_id = r.id) = 5
  ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0791 verify: new revision not found (rung text mismatch?)'; END IF;
  IF v_num <> 5 THEN RAISE EXCEPTION 'CA_0791 verify: revision number is % (expected 5)', v_num; END IF;
  IF v_ver <> 2 THEN RAISE EXCEPTION 'CA_0791 verify: version is % (expected 2)', v_ver; END IF;
  IF v_stat <> 'approved' THEN RAISE EXCEPTION 'CA_0791 verify: status is % (expected approved — must NOT be published)', v_stat; END IF;
  IF v_curr THEN RAISE EXCEPTION 'CA_0791 verify: new revision is is_current (the open season would drift)'; END IF;
  IF v_title <> $t$Fossil Fuel Policy$t$ OR v_short <> $st$Fossil Fuels$st$ THEN
    RAISE EXCEPTION 'CA_0791 verify: title/short title are "%" / "%"', v_title, v_short;
  END IF;
  IF v_q <> $q$Should government make it easier or harder to drill and mine for fossil fuels (oil, gas and coal)?$q$ THEN RAISE EXCEPTION 'CA_0791 verify: question text is "%"', v_q; END IF;
  IF v_g IS DISTINCT FROM $g$Whether to end it, limit it, or make it easier.$g$ THEN
    RAISE EXCEPTION 'CA_0791 verify: guidance is "%" (the previous line was inherited?)', v_g;
  END IF;
  IF v_rat NOT LIKE 'L1 poles: %' THEN RAISE EXCEPTION 'CA_0791 verify: rationale does not start with the L1 poles line'; END IF;
  IF v_map <> '{"1": 1, "2": 2, "3": "invalidated", "4": 4, "5": 5}'::jsonb THEN RAISE EXCEPTION 'CA_0791 verify: rung map is %', v_map; END IF;
  SELECT count(*) INTO v_n FROM inform.compass_stance_revisions WHERE topic_revision_id = v_new;
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0791 verify: new revision has % rungs (expected 5)', v_n; END IF;

  -- The previous revision is still the current published one (the open season is unaffected).
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                  WHERE id = v_prev AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0791 verify: 58796165-cd12-44de-a9b6-84df43f6eda0 is no longer current/published';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions WHERE id = '94431d39-557b-4ad2-b41b-3be4d661638f' AND status = 'rejected') THEN
    RAISE EXCEPTION 'CA_0791 verify: revision 4 94431d39-557b-4ad2-b41b-3be4d661638f is not rejected';
  END IF;
  -- The open season's pin is unchanged (c8e12b53-64f6-48ac-9c2d-0a3cf4d3df9b); the draft season pins the new one.
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_openS AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_openPin THEN RAISE EXCEPTION 'CA_0791 verify: open-season pin is % (expected c8e12b53-64f6-48ac-9c2d-0a3cf4d3df9b, unchanged)', v_pin; END IF;
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_draft AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_new THEN RAISE EXCEPTION 'CA_0791 verify: draft-season pin is % (expected %)', v_pin, v_new; END IF;

  -- Season sizes unchanged: a re-pin, not an add. RE-READ these counts before the dry run and before
  -- applying: another season migration may have run since 2026-12-24.
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_openS;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0791 verify: open season holds % questions (expected 60)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_draft;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0791 verify: draft season holds % questions (expected 60)', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons WHERE id = v_draft AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0791 verify: the target season is no longer a draft';
  END IF;

  -- The draft-season rows were carried, unchanged, to the new revision.
  SELECT count(*) INTO v_n FROM inform.politician_answers
   WHERE topic_id = v_topic AND season_id = v_draft AND topic_revision_id = v_new;
  IF v_n <> 964 THEN RAISE EXCEPTION 'CA_0791 verify: % draft-season answers cite the new revision (expected 964)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.politician_context
   WHERE topic_id = v_topic AND season_id = v_draft AND topic_revision_id <> v_new;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0791 verify: % draft-season context rows do not cite the new revision', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.politician_answers a
   WHERE a.topic_id = v_topic AND a.season_id = v_draft
     AND NOT EXISTS (SELECT 1 FROM slot_pre_answers p WHERE p.politician_id = a.politician_id AND p.value = a.value);
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0791 verify: % carried answer(s) changed value or person', v_n; END IF;
  IF (SELECT count(*) FROM pg_constraint
       WHERE conname IN ('politician_answers_pin_fkey','politician_context_pin_fkey')) <> 2 THEN
    RAISE EXCEPTION 'CA_0791 verify: a pin key is missing after the carry';
  END IF;

  -- What opening the draft season will do to voter answers (report only; the open season is not touched).
  -- Counts ANSWER ROWS of compass_responses (not deleted), not voters: take the expected figure from the
  -- 'voter_answer_rows' lines of templates/stage4-facts.sql, never from compass_answer_dispositions.
  SELECT string_agg(d || ' x' || c, ', ') INTO v_disp FROM (
    SELECT inform.compass_answer_disposition(r.answered_revision_id, v_new, r.value) AS d, count(*) AS c
      FROM inform.compass_responses r
     WHERE r.topic_id = v_topic AND r.deleted_at IS NULL
     GROUP BY 1) z;
  RAISE NOTICE 'CA_0791: voter answers against the new revision at season open: % (expected, as answer rows: 8 rows: 2 on old rung 1, 2 on 2, 1 on 4 and 2 on 5 keep their rung; 1 on 3 is asked again)', coalesce(v_disp, 'none');

  RAISE NOTICE 'CA_0791 post-verify OK: revision % approved/parked (v2, is_current=false), draft season -> new, open season -> previous.', v_new;
END $$;

COMMIT;
