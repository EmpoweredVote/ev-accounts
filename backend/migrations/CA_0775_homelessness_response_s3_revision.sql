-- CA_0775_homelessness_response_s3_revision.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-22.
--
-- =============================================================================
-- CA_0775: homelessness-response — Season 3 revision 3, approved
--           and pinned in the DRAFT season
-- =============================================================================
-- From .claude/skills/season-topic-prep/templates/stage4-revision.sql.
--
-- Drafted 2026-12-22, offline, as the Stage 4 package of the Season 3 prep for this
-- topic. Actor 854fbc06-40fc-458d-b523-20ef8e5ad1b2 (Chris Andrews).
--
-- APPLIED: 2026-12-22 on production after Chris Andrews' yes ("approve"): revision 3 = 749f4a19-594d-4cfa-9d82-065228f144f9.
-- Dry run on prod 2026-12-22 (body twice inside BEGIN, forced RAISE): all checks passed,
-- second run skipped propose/approve, voter answer rows: 6 invalidated and 1 reworded, rollback confirmed.
--
-- WHAT THIS DOES
--   1. Proposes revision 3 of homelessness-response: change_class substantive, version 3.
--      Rungs:
--        1  Permanent housing, with support to help people stay housed.
--        2  Permanent housing, as long as people stay sober or take part in treatment.
--        3  Shelter and services, such as treatment and job training, so people can get back into housing on their own.
--        4  Only emergency basics, such as food and a warm place to go in bad weather.
--        5  No government help. Leave it to charities and families.
--      Rung map (key = the OLD rung of revision 0e47ec98-46af-4e77-ae81-04d1311b4543; "invalidated" allowed): {"1": "invalidated", "2": "invalidated", "3": "invalidated", "4": "invalidated", "5": 5}
--   2. Sets the new guidance on the draft row. guidance is NOT a propose parameter; the trigger would
--      otherwise copy the previous revision's line. guidance is outside the immutable-content trigger.
--   3. Approves it and PARKS it (approved, NOT published; is_current stays on the previous revision).
--      The open season keeps serving the previous revision.
--   4. Pins it into the draft season. The pin is inert until that season opens.
--   Writes nothing to politician_answers, politician_context or compass_responses.
--
-- L1 POLES (stored internally as the first line of rationale, not shown to voters)
--   Permanent housing, with support to help people stay housed.  <->  No government help. Leave it to charities and families.
--
-- EVIDENCE: no Stage 3 run on this wording; see (s3-prep-homelessness-response/TRAIL.md (T9 to T20), test-e/score.txt, check-new/score.txt, wording-test-3/, stage4/revision.md).
-- SEAT COST (T5): 20 Season 2 placements, none carries; voter answers in the gate output
-- EXPERT REVIEW: owed, not done; 0 seated rows queued.
--
-- 🔴 Do not push `--season draft` research for this topic before this is applied: rows written earlier
--    pin the previous revision in the draft season, and the precondition below refuses to re-pin.
-- 🔴 Season question counts in the gate (60 open, 60 draft) were read on 2026-12-22.
--    RE-READ THEM just before the dry run and again before applying.
--
-- Idempotent: steps are guarded on revision number 3 with the five new rung texts (on any
-- revision other than the previous one, so a clarifying revision with unchanged rungs works); a re-run
-- is a no-op and the gate still asserts the full shape.
-- =============================================================================

BEGIN;

-- ── 0. Preconditions ─────────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topics
                 WHERE id = '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f' AND topic_key = 'homelessness-response') THEN
    RAISE EXCEPTION 'CA_0775 precondition: homelessness-response topic id/key mismatch';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0775 precondition: the target season is not a draft (its pins would be frozen)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND status = 'open') THEN
    RAISE EXCEPTION 'CA_0775 precondition: 86d893a1-c1a2-4bbf-b4e5-69ec43221194 is not the open season';
  END IF;
  -- The open season's pin for this topic. It is usually 0e47ec98-46af-4e77-ae81-04d1311b4543, but not when a clarifying
  -- revision was published after the open season locked its pins (the season keeps the older pin and
  -- is served the newer text by version). Fill 0e47ec98-46af-4e77-ae81-04d1311b4543 from the facts query's 'pin' row.
  IF NOT EXISTS (SELECT 1 FROM inform.season_questions
                 WHERE season_id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND topic_id = '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f'
                   AND topic_revision_id = '0e47ec98-46af-4e77-ae81-04d1311b4543') THEN
    RAISE EXCEPTION 'CA_0775 precondition: the open season does not pin 0e47ec98-46af-4e77-ae81-04d1311b4543 for this topic';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = '0e47ec98-46af-4e77-ae81-04d1311b4543' AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0775 precondition: 0e47ec98-46af-4e77-ae81-04d1311b4543 is not the current published revision';
  END IF;
  -- A draft-season answer on this topic carries the previous revision in its pin key; re-pinning
  -- under it would strand the row. There must be none.
  IF EXISTS (SELECT 1 FROM inform.politician_answers
              WHERE topic_id = '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075') THEN
    RAISE EXCEPTION 'CA_0775 precondition: the draft season already holds politician answers for this topic';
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
    jsonb_build_object('value', 1, 'text', $r1$Permanent housing, with support to help people stay housed.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Permanent housing, as long as people stay sober or take part in treatment.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Shelter and services, such as treatment and job training, so people can get back into housing on their own.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Only emergency basics, such as food and a warm place to go in bad weather.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$No government help. Leave it to charities and families.$r5$)
  );
  v_open     uuid;
  v_new      uuid;
BEGIN
  -- The new revision is the approved/published revision 3 whose five rungs match these texts
  -- exactly. Requiring the number stops an older revision that happens to share the rung texts from
  -- being taken for it.
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.id <> '0e47ec98-46af-4e77-ae81-04d1311b4543' AND r.revision = 3
     AND r.status IN ('approved','published')
     AND (SELECT count(*) FROM inform.compass_stance_revisions s
           JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
          WHERE s.topic_revision_id = r.id) = 5
   ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NOT NULL THEN
    RAISE NOTICE 'CA_0775: approved revision already present (%) — skipping propose/approve.', v_new;
  ELSE
    SELECT id INTO v_open FROM inform.compass_topic_revisions
     WHERE topic_id = v_topic AND status IN ('draft','approved');
    IF v_open IS NOT NULL THEN
      RAISE EXCEPTION 'CA_0775: topic already has an open revision % — resolve it first', v_open;
    END IF;

    v_new := inform.admin_propose_topic_revision(
      v_key, v_actor, 'substantive',
      $t$Homelessness Response$t$, $st$Homelessness Response$st$,
      $q$What should government provide for people who are homeless?$q$,
      v_rungs,
      $rat$L1 poles: provide permanent housing = "Permanent housing, with support to help people stay housed."; provide nothing = "No government help. Leave it to charities and families.".
Axis: how much help government gives a person who is homeless. Each step offers less than the one above. Rungs: permanent housing with support (1), permanent housing that depends on sobriety or treatment (2), shelter and services in place of permanent housing (3), emergency basics only (4), no government help (5).
Season 3 rewrite of revision 2 (Season 2), which asked how much a community should spend. Package approved by Chris Andrews on 2026-12-22.
Why: the old question asked about an amount, but its rung 4 named who runs the programs. In Season 2, 15 of its 20 placements shared rung 2. The topic now asks about policy; a funding vote is evidence for the policy it pays for.
Rung map from revision 2: 1, 2, 3 and 4 are invalidated, because they name an amount of money and not a kind of help. 5 to 5: no public money, left to charities.
Checks: six clean readers told neighbouring rungs apart in 24 of 24 readings and placed 12 of 12 everyday opinions alike. Several earlier ladders were tried on 189 people from 20 places and five states. An earlier form of this ladder, whose rung 1 said "with no conditions", missed two marks set in advance: 40 of 120 people with evidence placed, then 9 of 53 on new places. Many officials back permanent housing and never mention conditions, so rung 1 no longer names them. A re-count of those runs, not a new test, suggests about 99 of 173 would be placed, about 82 of them on rung 1. Chris Andrews accepted the crowded rung on 2026-12-22. NOT run on this wording: blind drafts, the Stage 3 test set and the adversarial check.
T5: 20 Season 2 placements, all on rungs 1 to 3; none carries. Seven voter answer rows; one, on old rung 5, keeps its position. Expert review is owed: 0 seated rows are queued, because none carries.$rat$,
      $pub$This question now asks what kind of help government should give people who are homeless. It used to ask how much to spend, and one of its answers was about who runs the programs instead. How people camping in public are treated is a separate question. If you answered the old question, we will ask you again, unless you chose the answer that leaves this to private charity.$pub$,
      $ref$s3-prep-homelessness-response/TRAIL.md (T9 to T20), test-e/score.txt, check-new/score.txt, wording-test-3/, stage4/revision.md$ref$,
      '{"1": "invalidated", "2": "invalidated", "3": "invalidated", "4": "invalidated", "5": 5}'::jsonb
    );

    -- guidance is not a propose parameter: set it on the draft row BEFORE approving.
    UPDATE inform.compass_topic_revisions SET guidance = v_guidance
     WHERE id = v_new AND status = 'draft';
    IF NOT FOUND THEN RAISE EXCEPTION 'CA_0775: could not set guidance on draft revision %', v_new; END IF;

    PERFORM inform.admin_approve_topic_revision(v_new, v_actor);  -- approve, NOT publish (park)
    RAISE NOTICE 'CA_0775: proposed + approved (parked) substantive revision %', v_new;
  END IF;

  PERFORM inform.admin_season_pin_revision(v_draft, v_topic, v_new, v_actor);
  RAISE NOTICE 'CA_0775: draft season pinned to revision %', v_new;
END $$;

-- ── 2. Post-verify gate ──────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_topic CONSTANT uuid := '6fbf39ae-6b19-4182-b4c2-6a8d25c86c0f';
  v_openS CONSTANT uuid := '86d893a1-c1a2-4bbf-b4e5-69ec43221194';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_prev  CONSTANT uuid := '0e47ec98-46af-4e77-ae81-04d1311b4543';
  v_openPin CONSTANT uuid := '0e47ec98-46af-4e77-ae81-04d1311b4543';
  v_rungs CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Permanent housing, with support to help people stay housed.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Permanent housing, as long as people stay sober or take part in treatment.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Shelter and services, such as treatment and job training, so people can get back into housing on their own.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Only emergency basics, such as food and a warm place to go in bad weather.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$No government help. Leave it to charities and families.$r5$)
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
  WHERE r.topic_id = v_topic AND r.id <> '0e47ec98-46af-4e77-ae81-04d1311b4543' AND r.revision = 3
    AND (SELECT count(*) FROM inform.compass_stance_revisions s
          JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
         WHERE s.topic_revision_id = r.id) = 5
  ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0775 verify: new revision not found (rung text mismatch?)'; END IF;
  IF v_num <> 3 THEN RAISE EXCEPTION 'CA_0775 verify: revision number is % (expected 3)', v_num; END IF;
  IF v_ver <> 3 THEN RAISE EXCEPTION 'CA_0775 verify: version is % (expected 3)', v_ver; END IF;
  IF v_stat <> 'approved' THEN RAISE EXCEPTION 'CA_0775 verify: status is % (expected approved — must NOT be published)', v_stat; END IF;
  IF v_curr THEN RAISE EXCEPTION 'CA_0775 verify: new revision is is_current (the open season would drift)'; END IF;
  IF v_title <> $t$Homelessness Response$t$ OR v_short <> $st$Homelessness Response$st$ THEN
    RAISE EXCEPTION 'CA_0775 verify: title/short title are "%" / "%"', v_title, v_short;
  END IF;
  IF v_q <> $q$What should government provide for people who are homeless?$q$ THEN RAISE EXCEPTION 'CA_0775 verify: question text is "%"', v_q; END IF;
  IF v_g IS DISTINCT FROM $g$What help people who are homeless should get. How people camping in public are treated is a separate topic.$g$ THEN
    RAISE EXCEPTION 'CA_0775 verify: guidance is "%" (the previous line was inherited?)', v_g;
  END IF;
  IF v_rat NOT LIKE 'L1 poles: %' THEN RAISE EXCEPTION 'CA_0775 verify: rationale does not start with the L1 poles line'; END IF;
  IF v_map <> '{"1": "invalidated", "2": "invalidated", "3": "invalidated", "4": "invalidated", "5": 5}'::jsonb THEN RAISE EXCEPTION 'CA_0775 verify: rung map is %', v_map; END IF;
  SELECT count(*) INTO v_n FROM inform.compass_stance_revisions WHERE topic_revision_id = v_new;
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0775 verify: new revision has % rungs (expected 5)', v_n; END IF;

  -- The previous revision is still the current published one (the open season is unaffected).
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                  WHERE id = v_prev AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0775 verify: 0e47ec98-46af-4e77-ae81-04d1311b4543 is no longer current/published';
  END IF;

  -- The open season's pin is unchanged (0e47ec98-46af-4e77-ae81-04d1311b4543); the draft season pins the new one.
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_openS AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_openPin THEN RAISE EXCEPTION 'CA_0775 verify: open-season pin is % (expected 0e47ec98-46af-4e77-ae81-04d1311b4543, unchanged)', v_pin; END IF;
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_draft AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_new THEN RAISE EXCEPTION 'CA_0775 verify: draft-season pin is % (expected %)', v_pin, v_new; END IF;

  -- Season sizes unchanged: a re-pin, not an add. RE-READ these counts before the dry run and before
  -- applying: another season migration may have run since 2026-12-22.
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_openS;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0775 verify: open season holds % questions (expected 60)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_draft;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0775 verify: draft season holds % questions (expected 60)', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons WHERE id = v_draft AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0775 verify: the target season is no longer a draft';
  END IF;

  -- No answers written into the draft season by this migration.
  SELECT count(*) INTO v_n FROM inform.politician_answers WHERE topic_id = v_topic AND season_id = v_draft;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0775 verify: % draft-season politician answers on this topic (expected 0)', v_n; END IF;

  -- What opening the draft season will do to voter answers (report only; the open season is not touched).
  -- Counts ANSWER ROWS of compass_responses (not deleted), not voters: take the expected figure from the
  -- 'voter_answer_rows' lines of templates/stage4-facts.sql, never from compass_answer_dispositions.
  SELECT string_agg(d || ' x' || c, ', ') INTO v_disp FROM (
    SELECT inform.compass_answer_disposition(r.answered_revision_id, v_new, r.value) AS d, count(*) AS c
      FROM inform.compass_responses r
     WHERE r.topic_id = v_topic AND r.deleted_at IS NULL
     GROUP BY 1) z;
  RAISE NOTICE 'CA_0775: voter answers against the new revision at season open: % (expected, as answer rows: one kept on rung 5, six asked again)', coalesce(v_disp, 'none');

  RAISE NOTICE 'CA_0775 post-verify OK: revision % approved/parked (v3, is_current=false), draft season -> new, open season -> previous.', v_new;
END $$;

COMMIT;
