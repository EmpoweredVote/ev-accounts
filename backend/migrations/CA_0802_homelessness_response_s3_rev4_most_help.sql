-- CA_0802_homelessness_response_s3_rev4_most_help.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-27.
-- APPLIED 2026-12-27 on production after Chris Andrews' yes: revision 4 = 058f9ba8-9ca4-45af-8ed9-57533601e321 (approved/parked, pinned in
-- draft Season 3); revision 3 rejected; 2014 answer and 2014 context rows carried; open Season 2 pin unchanged.
-- Dry run on prod 2026-12-27 (rolled back): gate OK once, and twice in one transaction (second run carried 0 rows);
-- voter answers 6 invalidated, 1 reworded; Season 1 and 2 answers read back unchanged (md5).
--
-- =============================================================================
-- CA_0802: homelessness-response, Season 3 revision 3 (the most help), approved and pinned in the DRAFT season;
--          the draft-season rows are carried from revision 3
-- =============================================================================
-- Built from CA_0791 (fossil-fuels revision 5), the precedent for replacing an approved, unpublished revision.
--
-- WHAT THIS DOES
--   0b. Drops the two pin keys, moves the draft-season pin back to the published revision 2 and rejects revision 3
--       (749f4a19-594d-4cfa-9d82-065228f144f9), approved and parked by CA_0775, never published.
--   1.  Proposes revision 3: change_class substantive, version 3 (one above the published revision 2). Question: What is the most government should do to help people who are homeless?
--       Rungs:
--        1  Guarantee everyone a permanent home.
--        2  Help people get a permanent home, without guaranteeing one.
--        3  Provide temporary shelter all year, with services such as treatment and job help.
--        4  Provide emergency help only, such as food and a warm place in dangerous weather.
--        5  Leave help to individuals, families and charities.
--       Rung map from revision 2: 5 carries; 1 to 4 are asked again. Approved and PARKED, not published.
--   1b. Pins revision 3 in the draft season and re-points every draft-season politician_answers and
--       politician_context row on this topic from revision 3 to 4 (no value, reasoning or evidence changes),
--       then re-adds the pin keys, which re-checks every row. All in one transaction.
--   2.  Post-verify gate.
--
-- 🔴 THE CARRIED VALUES ARE STILL THE OLD RUNGS. Until everyone is placed again, 298 draft rows on old rung 1
--    (permanent housing with support) sit under a rung 1 that now says "guarantee". No voter sees draft rows.
--    Do not open Season 3 before that placement is saved.
--
-- OLD VALUES (to reverse): the draft season pinned 749f4a19-594d-4cfa-9d82-065228f144f9, status approved; its texts are
-- in CA_0775 and stay in the table under status rejected.
-- 🔴 2014 draft-season answers were counted on 2026-12-27. RE-READ the count before every run: another session may write.
-- 🔴 politician_answers and politician_context are locked while this runs (a few seconds); lock_timeout is 5 s.
-- =============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

-- ── 0. Preconditions ─────────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topics
                 WHERE id = '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f' AND topic_key = 'homelessness-response') THEN
    RAISE EXCEPTION 'CA_0802 precondition: homelessness-response topic id/key mismatch';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0802 precondition: the target season is not a draft (its pins would be frozen)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND status = 'open') THEN
    RAISE EXCEPTION 'CA_0802 precondition: 86d893a1-c1a2-4bbf-b4e5-69ec43221194 is not the open season';
  END IF;
  -- The open season's pin for this topic. It is usually 0e47ec98-46af-4e77-ae81-04d1311b4543, but not when a clarifying
  -- revision was published after the open season locked its pins (the season keeps the older pin and
  -- is served the newer text by version). Fill 0e47ec98-46af-4e77-ae81-04d1311b4543 from the facts query's 'pin' row.
  IF NOT EXISTS (SELECT 1 FROM inform.season_questions
                 WHERE season_id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND topic_id = '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f'
                   AND topic_revision_id = '0e47ec98-46af-4e77-ae81-04d1311b4543') THEN
    RAISE EXCEPTION 'CA_0802 precondition: the open season does not pin 0e47ec98-46af-4e77-ae81-04d1311b4543 for this topic';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = '0e47ec98-46af-4e77-ae81-04d1311b4543' AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0802 precondition: 0e47ec98-46af-4e77-ae81-04d1311b4543 is not the current published revision';
  END IF;
  -- Revision 4 replaces revision 3 (749f4a19-594d-4cfa-9d82-065228f144f9, approved and parked by CA_0775, pinned in the draft
  -- season). On a first run it must still be approved and pinned there; on a re-run it is rejected.
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = '749f4a19-594d-4cfa-9d82-065228f144f9' AND topic_id = '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f'
                   AND status IN ('approved','rejected')) THEN
    RAISE EXCEPTION 'CA_0802 precondition: revision 3 749f4a19-594d-4cfa-9d82-065228f144f9 is missing or not approved/rejected';
  END IF;
  IF EXISTS (SELECT 1 FROM inform.compass_topic_revisions WHERE id = '749f4a19-594d-4cfa-9d82-065228f144f9' AND status = 'approved')
     AND NOT EXISTS (SELECT 1 FROM inform.season_questions
                      WHERE season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND topic_id = '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f'
                        AND topic_revision_id = '749f4a19-594d-4cfa-9d82-065228f144f9') THEN
    RAISE EXCEPTION 'CA_0802 precondition: revision 3 is approved but the draft season does not pin it';
  END IF;
  -- The draft-season rows on this topic are CARRIED to the new revision, not refused (RULINGS.md, Stage 4:
  -- "a draft that replaces an approved, unpublished revision"; precedent CA_0412). The count was read just
  -- before the dry run; other sessions write rows on this topic, so RE-READ it before every run.
  IF (SELECT count(*) FROM inform.politician_answers
       WHERE topic_id = '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075') <> 2014 THEN
    RAISE EXCEPTION 'CA_0802 precondition: expected 2014 draft-season answers on this topic (re-measure; another session may have written rows)';
  END IF;
  IF EXISTS (SELECT 1 FROM inform.politician_answers
              WHERE topic_id = '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075'
                AND topic_revision_id NOT IN ('749f4a19-594d-4cfa-9d82-065228f144f9')
                AND topic_revision_id NOT IN (SELECT id FROM inform.compass_topic_revisions WHERE topic_id = '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f' AND revision = 4)) THEN
    RAISE EXCEPTION 'CA_0802 precondition: a draft-season answer cites a revision other than 3 or 4';
  END IF;
END $$;

CREATE TEMP TABLE IF NOT EXISTS slot_pre_answers ON COMMIT DROP AS
  SELECT politician_id, value FROM inform.politician_answers
   WHERE topic_id = '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075';

-- ── 0b. Reject revision 3 (approved, pinned, never published) ───────────────────────────────────
-- The pin keys are dropped first: the draft-season rows cite revision 3 until step 1b re-points them.
ALTER TABLE inform.politician_answers DROP CONSTRAINT IF EXISTS politician_answers_pin_fkey;
ALTER TABLE inform.politician_context DROP CONSTRAINT IF EXISTS politician_context_pin_fkey;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM inform.compass_topic_revisions WHERE id = '749f4a19-594d-4cfa-9d82-065228f144f9' AND status = 'approved') THEN
    PERFORM inform.admin_season_pin_revision('7b3a066c-815d-43b2-a6a0-6a3029778075', '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f', '0e47ec98-46af-4e77-ae81-04d1311b4543', '854fbc06-40fc-458d-b523-20ef8e5ad1b2');
    PERFORM inform.admin_reject_topic_revision('749f4a19-594d-4cfa-9d82-065228f144f9', '854fbc06-40fc-458d-b523-20ef8e5ad1b2',
      $why$Replaced before Season 3 opened by revision 4: the question asks for the most help government should give, and each rung is an amount of help (Chris Andrews, 2026-12-27). Research folder TRAIL.md T79 to T83.$why$);
    RAISE NOTICE 'CA_0802: draft season re-pinned to revision 2 and revision 3 rejected (replaced)';
  ELSE
    RAISE NOTICE 'CA_0802: revision 3 already rejected — skipping';
  END IF;
END $$;

-- ── 1. Lifecycle: propose → set guidance → approve (park) → pin in the draft season ─────────────
DO $$
DECLARE
  v_actor    CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_key      CONSTANT text := 'homelessness-response';
  v_topic    CONSTANT uuid := '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f';
  v_draft    CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_guidance CONSTANT text := $g$What help people who are homeless should get. How people camping in public are treated is a separate topic.$g$;
  v_rungs    CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Guarantee everyone a permanent home.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Help people get a permanent home, without guaranteeing one.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Provide temporary shelter all year, with services such as treatment and job help.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Provide emergency help only, such as food and a warm place in dangerous weather.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Leave help to individuals, families and charities.$r5$)
  );
  v_open     uuid;
  v_new      uuid;
BEGIN
  -- The new revision is the approved/published revision 4 whose five rungs match these texts
  -- exactly. Requiring the number stops an older revision that happens to share the rung texts from
  -- being taken for it.
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.id <> '0e47ec98-46af-4e77-ae81-04d1311b4543' AND r.revision = 4
     AND r.status IN ('approved','published')
     AND (SELECT count(*) FROM inform.compass_stance_revisions s
           JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
          WHERE s.topic_revision_id = r.id) = 5
   ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NOT NULL THEN
    RAISE NOTICE 'CA_0802: approved revision already present (%) — skipping propose/approve.', v_new;
  ELSE
    SELECT id INTO v_open FROM inform.compass_topic_revisions
     WHERE topic_id = v_topic AND status IN ('draft','approved');
    IF v_open IS NOT NULL THEN
      RAISE EXCEPTION 'CA_0802: topic already has an open revision % — resolve it first', v_open;
    END IF;

    v_new := inform.admin_propose_topic_revision(
      v_key, v_actor, 'substantive',
      $t$Homelessness Response$t$, $st$Homelessness Response$st$,
      $q$What is the most government should do to help people who are homeless?$q$,
      v_rungs,
      $rat$L1 poles: 1 = "Government guarantees everyone a permanent home"; 5 = "Help is left to individuals, families and charities".
Axis: the most help government should give a person who is homeless. Each rung is less than the one above, so someone who backs both shelter and permanent housing sits on the higher one.
Rungs: 1 a permanent home is guaranteed; 2 help to get a permanent home, not guaranteed; 3 temporary shelter all year, with services; 4 emergency help only; 5 no government help.
It replaces revision 3 (approved 2026-12-22 by CA_0775, pinned in the draft season, never published).
Why: revision 3 asked what to provide, and its rung 2 mixed a kind of help with a condition on it. In Stage 5, 306 people had a rung and 1,708 with a record had none. About twenty wordings were tried; every one that put requirements beside amounts of help read as two scales. Requirements such as sobriety go in the written summary.
Checks (research folder, TRAIL.md T79 to T83): six clean readers told neighbouring rungs apart in 23 of 24 readings and placed 10 of 12 everyday opinions as expected. Two readers coded the records of 3,766 people and agreed on 97.5%; 1,138 (30.2%) get a rung: 4, 790, 344, 0 and 0 on rungs 1 to 5. Marks set in advance: agreement 80% met; placed 40% and largest rung 60% missed (30.2% and 69.4%); the marks of the version before it, 25% and 75%, met. The records are not new ones.
Rung 4 has nobody and rung 5 has nobody. Chris Andrews accepted nearly empty rungs 1 and 5, asked whether rung 4 should go, and chose five rungs on 2026-12-27 after seeing the counts.
Rung map from revision 2, which asked how much to spend: 1 to 4 are invalidated because they name an amount of money; 5 keeps its position. The same map as revision 3.
T5: the draft Season 3 rows on this topic are carried to this revision unchanged in this migration (a draft that replaces an approved, unpublished revision); everyone is then placed again. The Season 2 seats stay on the Season 2 pin.
Expert review is owed, as for revision 3.$rat$,
      $pub$This question now asks for the most that government should do to help people who are homeless. It used to ask how much to spend, and one of its answers was about who runs the programs instead. How people camping in public are treated is a separate question. If you answered the old question, we will ask you again, unless you chose the answer that leaves this to private charity.$pub$,
      $ref$s3-prep-homelessness-response/ (local research folder): TRAIL.md T79 to T83, stage5/variants-1227/, stage5/ladder-7/, stage4-r4/$ref$,
      '{"1": "invalidated", "2": "invalidated", "3": "invalidated", "4": "invalidated", "5": 5}'::jsonb
    );

    -- guidance is not a propose parameter: set it on the draft row BEFORE approving.
    UPDATE inform.compass_topic_revisions SET guidance = v_guidance
     WHERE id = v_new AND status = 'draft';
    IF NOT FOUND THEN RAISE EXCEPTION 'CA_0802: could not set guidance on draft revision %', v_new; END IF;

    PERFORM inform.admin_approve_topic_revision(v_new, v_actor);  -- approve, NOT publish (park)
    RAISE NOTICE 'CA_0802: proposed + approved (parked) substantive revision %', v_new;
  END IF;

END $$;

-- ── 1b. Pin the new revision and carry the draft-season rows to it ───────────────────────────────
DO $$
DECLARE
  v_actor CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_topic CONSTANT uuid := '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_revold  CONSTANT uuid := '749f4a19-594d-4cfa-9d82-065228f144f9';
  v_new   uuid;
  v_a     int;
  v_c     int;
BEGIN
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.revision = 4 AND r.status = 'approved';
  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0802 carry: approved revision 4 not found'; END IF;
  PERFORM inform.admin_season_pin_revision(v_draft, v_topic, v_new, v_actor);
  UPDATE inform.politician_answers SET topic_revision_id = v_new
   WHERE topic_id = v_topic AND season_id = v_draft AND topic_revision_id = v_revold;
  GET DIAGNOSTICS v_a = ROW_COUNT;
  UPDATE inform.politician_context SET topic_revision_id = v_new
   WHERE topic_id = v_topic AND season_id = v_draft AND topic_revision_id = v_revold;
  GET DIAGNOSTICS v_c = ROW_COUNT;
  RAISE NOTICE 'CA_0802: draft season pinned to revision %; carried % answer and % context row(s)', v_new, v_a, v_c;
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
  v_topic CONSTANT uuid := '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f';
  v_openS CONSTANT uuid := '86d893a1-c1a2-4bbf-b4e5-69ec43221194';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_prev  CONSTANT uuid := '0e47ec98-46af-4e77-ae81-04d1311b4543';
  v_openPin CONSTANT uuid := '0e47ec98-46af-4e77-ae81-04d1311b4543';
  v_rungs CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Guarantee everyone a permanent home.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Help people get a permanent home, without guaranteeing one.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Provide temporary shelter all year, with services such as treatment and job help.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Provide emergency help only, such as food and a warm place in dangerous weather.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Leave help to individuals, families and charities.$r5$)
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
  WHERE r.topic_id = v_topic AND r.id <> '0e47ec98-46af-4e77-ae81-04d1311b4543' AND r.revision = 4
    AND (SELECT count(*) FROM inform.compass_stance_revisions s
          JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
         WHERE s.topic_revision_id = r.id) = 5
  ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0802 verify: new revision not found (rung text mismatch?)'; END IF;
  IF v_num <> 4 THEN RAISE EXCEPTION 'CA_0802 verify: revision number is % (expected 4)', v_num; END IF;
  IF v_ver <> 3 THEN RAISE EXCEPTION 'CA_0802 verify: version is % (expected 3)', v_ver; END IF;
  IF v_stat <> 'approved' THEN RAISE EXCEPTION 'CA_0802 verify: status is % (expected approved — must NOT be published)', v_stat; END IF;
  IF v_curr THEN RAISE EXCEPTION 'CA_0802 verify: new revision is is_current (the open season would drift)'; END IF;
  IF v_title <> $t$Homelessness Response$t$ OR v_short <> $st$Homelessness Response$st$ THEN
    RAISE EXCEPTION 'CA_0802 verify: title/short title are "%" / "%"', v_title, v_short;
  END IF;
  IF v_q <> $q$What is the most government should do to help people who are homeless?$q$ THEN RAISE EXCEPTION 'CA_0802 verify: question text is "%"', v_q; END IF;
  IF v_g IS DISTINCT FROM $g$What help people who are homeless should get. How people camping in public are treated is a separate topic.$g$ THEN
    RAISE EXCEPTION 'CA_0802 verify: guidance is "%" (the previous line was inherited?)', v_g;
  END IF;
  IF v_rat NOT LIKE 'L1 poles: %' THEN RAISE EXCEPTION 'CA_0802 verify: rationale does not start with the L1 poles line'; END IF;
  IF v_map <> '{"1": "invalidated", "2": "invalidated", "3": "invalidated", "4": "invalidated", "5": 5}'::jsonb THEN RAISE EXCEPTION 'CA_0802 verify: rung map is %', v_map; END IF;
  SELECT count(*) INTO v_n FROM inform.compass_stance_revisions WHERE topic_revision_id = v_new;
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0802 verify: new revision has % rungs (expected 5)', v_n; END IF;

  -- The previous revision is still the current published one (the open season is unaffected).
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                  WHERE id = v_prev AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0802 verify: 0e47ec98-46af-4e77-ae81-04d1311b4543 is no longer current/published';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions WHERE id = '749f4a19-594d-4cfa-9d82-065228f144f9' AND status = 'rejected') THEN
    RAISE EXCEPTION 'CA_0802 verify: revision 3 749f4a19-594d-4cfa-9d82-065228f144f9 is not rejected';
  END IF;
  -- The open season's pin is unchanged (0e47ec98-46af-4e77-ae81-04d1311b4543); the draft season pins the new one.
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_openS AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_openPin THEN RAISE EXCEPTION 'CA_0802 verify: open-season pin is % (expected 0e47ec98-46af-4e77-ae81-04d1311b4543, unchanged)', v_pin; END IF;
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_draft AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_new THEN RAISE EXCEPTION 'CA_0802 verify: draft-season pin is % (expected %)', v_pin, v_new; END IF;

  -- Season sizes unchanged: a re-pin, not an add. RE-READ these counts before the dry run and before
  -- applying: another season migration may have run since 2026-12-27.
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_openS;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0802 verify: open season holds % questions (expected 60)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_draft;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0802 verify: draft season holds % questions (expected 60)', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons WHERE id = v_draft AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0802 verify: the target season is no longer a draft';
  END IF;

  -- The draft-season rows were carried, unchanged, to the new revision.
  SELECT count(*) INTO v_n FROM inform.politician_answers
   WHERE topic_id = v_topic AND season_id = v_draft AND topic_revision_id = v_new;
  IF v_n <> 2014 THEN RAISE EXCEPTION 'CA_0802 verify: % draft-season answers cite the new revision (expected 2014)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.politician_context
   WHERE topic_id = v_topic AND season_id = v_draft AND topic_revision_id <> v_new;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0802 verify: % draft-season context rows do not cite the new revision', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.politician_answers a
   WHERE a.topic_id = v_topic AND a.season_id = v_draft
     AND NOT EXISTS (SELECT 1 FROM slot_pre_answers p WHERE p.politician_id = a.politician_id AND p.value = a.value);
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0802 verify: % carried answer(s) changed value or person', v_n; END IF;
  IF (SELECT count(*) FROM pg_constraint
       WHERE conname IN ('politician_answers_pin_fkey','politician_context_pin_fkey')) <> 2 THEN
    RAISE EXCEPTION 'CA_0802 verify: a pin key is missing after the carry';
  END IF;

  -- What opening the draft season will do to voter answers (report only; the open season is not touched).
  -- Counts ANSWER ROWS of compass_responses (not deleted), not voters: take the expected figure from the
  -- 'voter_answer_rows' lines of templates/stage4-facts.sql, never from compass_answer_dispositions.
  SELECT string_agg(d || ' x' || c, ', ') INTO v_disp FROM (
    SELECT inform.compass_answer_disposition(r.answered_revision_id, v_new, r.value) AS d, count(*) AS c
      FROM inform.compass_responses r
     WHERE r.topic_id = v_topic AND r.deleted_at IS NULL
     GROUP BY 1) z;
  RAISE NOTICE 'CA_0802: voter answers against the new revision at season open: % (expected, as answer rows: 7 rows: 6 asked again, 1 on old rung 5 keeps its place)', coalesce(v_disp, 'none');

  RAISE NOTICE 'CA_0802 post-verify OK: revision % approved/parked (v3, is_current=false), draft season -> new, open season -> previous.', v_new;
END $$;

COMMIT;
