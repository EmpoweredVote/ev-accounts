-- CA_0779_fossil_fuels_s3_drilling_revision.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-22.
--
-- =============================================================================
-- CA_0779: fossil-fuels — Season 3 revision 4, approved
--           and pinned in the DRAFT season
-- =============================================================================
-- Template: .claude/skills/season-topic-prep/templates/stage4-revision.sql (structure of CA_0314,
-- education-equity-programs, applied 2026-10-20). Fill every placeholder (a name in double curly
-- braces); a grep of the filled file for two opening curly braces must print nothing before the dry
-- run. Recipe: .claude/skills/season-topic-prep/STAGE4-RECIPE.md.
--
-- Drafted 2026-12-22, offline, as the Stage 4 package of the Season 3 prep for this
-- topic. Actor 854fbc06-40fc-458d-b523-20ef8e5ad1b2 (Chris Andrews).
--
-- APPLIED 2026-12-22 on production after Chris Andrews' yes ("yes to all"): revision 4 = 94431d39-557b-4ad2-b41b-3be4d661638f.
-- Dry run on prod 2026-12-22 (body twice inside BEGIN, forced RAISE): gate OK twice, second run skipped propose/approve,
-- voter answers: invalidated x1, reworded x7; rollback confirmed.
--
-- WHAT THIS DOES
--   1. Proposes revision 4 of fossil-fuels: change_class substantive, version 2.
--      Rungs:
--        1  Phase out drilling and mining, including wells and mines already running.
--        2  Stop approving new drilling and mining.
--        3  Allow drilling and mining, but keep today's limits or add new ones, such as no wells near homes or no fracking.
--        4  Allow more drilling and mining in places already open to it, such as through faster approvals or looser rules.
--        5  Open public land or waters that are now closed to drilling and mining, such as parts of the coast.
--      Rung map (key = the OLD rung of revision 58796165-cd12-44de-a9b6-84df43f6eda0; "invalidated" allowed): {"1": 1, "2": 2, "3": "invalidated", "4": 4, "5": 5}
--   2. Sets the new guidance on the draft row. guidance is NOT a propose parameter; the trigger would
--      otherwise copy the previous revision's line. guidance is outside the immutable-content trigger.
--   3. Approves it and PARKS it (approved, NOT published; is_current stays on the previous revision).
--      The open season keeps serving the previous revision.
--   4. Pins it into the draft season. The pin is inert until that season opens.
--   Writes nothing to politician_answers, politician_context or compass_responses.
--
-- L1 POLES (stored internally as the first line of rationale, not shown to voters)
--   Drilling and mining for fossil fuels ends, including at existing wells and mines  <->  Drilling and mining are allowed on public land and waters now closed to them
--
-- EVIDENCE: Stage 3 results (s3-prep-fossil-fuel-policy/TRAIL.md (T1-T6), ladder/wording-test-1a to 3b, stage4/).
-- SEAT COST (T5): 16 Season 2 seats (2 / 3 / 5 / 5 / 1) are not carried; each is researched again on the new rungs. The draft season holds none.
-- EXPERT REVIEW: owed, not done; 0 seated rows queued in stage3/expert-queue.json.
--
-- 🔴 Do not push `--season draft` research for this topic before this is applied: rows written earlier
--    pin the previous revision in the draft season, and the precondition below refuses to re-pin.
-- 🔴 Season question counts in the gate (60 open, 60 draft) were read on 2026-12-22.
--    RE-READ THEM just before the dry run and again before applying.
--
-- Idempotent: steps are guarded on revision number 4 with the five new rung texts (on any
-- revision other than the previous one, so a clarifying revision with unchanged rungs works); a re-run
-- is a no-op and the gate still asserts the full shape.
-- =============================================================================

BEGIN;

-- ── 0. Preconditions ─────────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topics
                 WHERE id = 'a22215c3-6693-4bc2-b248-01aebba14570' AND topic_key = 'fossil-fuels') THEN
    RAISE EXCEPTION 'CA_0779 precondition: fossil-fuels topic id/key mismatch';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0779 precondition: the target season is not a draft (its pins would be frozen)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND status = 'open') THEN
    RAISE EXCEPTION 'CA_0779 precondition: 86d893a1-c1a2-4bbf-b4e5-69ec43221194 is not the open season';
  END IF;
  -- The open season's pin for this topic. It is usually 58796165-cd12-44de-a9b6-84df43f6eda0, but not when a clarifying
  -- revision was published after the open season locked its pins (the season keeps the older pin and
  -- is served the newer text by version). Fill c8e12b53-64f6-48ac-9c2d-0a3cf4d3df9b from the facts query's 'pin' row.
  IF NOT EXISTS (SELECT 1 FROM inform.season_questions
                 WHERE season_id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND topic_id = 'a22215c3-6693-4bc2-b248-01aebba14570'
                   AND topic_revision_id = 'c8e12b53-64f6-48ac-9c2d-0a3cf4d3df9b') THEN
    RAISE EXCEPTION 'CA_0779 precondition: the open season does not pin c8e12b53-64f6-48ac-9c2d-0a3cf4d3df9b for this topic';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = '58796165-cd12-44de-a9b6-84df43f6eda0' AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0779 precondition: 58796165-cd12-44de-a9b6-84df43f6eda0 is not the current published revision';
  END IF;
  -- A draft-season answer on this topic carries the previous revision in its pin key; re-pinning
  -- under it would strand the row. There must be none.
  IF EXISTS (SELECT 1 FROM inform.politician_answers
              WHERE topic_id = 'a22215c3-6693-4bc2-b248-01aebba14570' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075') THEN
    RAISE EXCEPTION 'CA_0779 precondition: the draft season already holds politician answers for this topic';
  END IF;
END $$;

-- ── 1. Lifecycle: propose → set guidance → approve (park) → pin in the draft season ─────────────
DO $$
DECLARE
  v_actor    CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_key      CONSTANT text := 'fossil-fuels';
  v_topic    CONSTANT uuid := 'a22215c3-6693-4bc2-b248-01aebba14570';
  v_draft    CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_guidance CONSTANT text := $g$Whether to end it, limit it, or allow more of it.$g$;
  v_rungs    CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Phase out drilling and mining, including wells and mines already running.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Stop approving new drilling and mining.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Allow drilling and mining, but keep today's limits or add new ones, such as no wells near homes or no fracking.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Allow more drilling and mining in places already open to it, such as through faster approvals or looser rules.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Open public land or waters that are now closed to drilling and mining, such as parts of the coast.$r5$)
  );
  v_open     uuid;
  v_new      uuid;
BEGIN
  -- The new revision is the approved/published revision 4 whose five rungs match these texts
  -- exactly. Requiring the number stops an older revision that happens to share the rung texts from
  -- being taken for it.
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.id <> '58796165-cd12-44de-a9b6-84df43f6eda0' AND r.revision = 4
     AND r.status IN ('approved','published')
     AND (SELECT count(*) FROM inform.compass_stance_revisions s
           JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
          WHERE s.topic_revision_id = r.id) = 5
   ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NOT NULL THEN
    RAISE NOTICE 'CA_0779: approved revision already present (%) — skipping propose/approve.', v_new;
  ELSE
    SELECT id INTO v_open FROM inform.compass_topic_revisions
     WHERE topic_id = v_topic AND status IN ('draft','approved');
    IF v_open IS NOT NULL THEN
      RAISE EXCEPTION 'CA_0779: topic already has an open revision % — resolve it first', v_open;
    END IF;

    v_new := inform.admin_propose_topic_revision(
      v_key, v_actor, 'substantive',
      $t$Fossil Fuel Policy$t$, $st$Fossil Fuels$st$,
      $q$What should happen with drilling and mining for fossil fuels (oil, gas and coal)?$q$,
      v_rungs,
      $rat$L1 poles: 1 = "Drilling and mining for fossil fuels ends, including at existing wells and mines"; 5 = "Drilling and mining are allowed on public land and waters now closed to them".
Rungs: 1 existing production ends too; 2 no new approvals; 3 allowed, with limits on where or what kind kept or added; 4 more, where it is already allowed; 5 closed public land or waters opened.
Why the earlier ladder changed: it ordered levels of production. No law sets a level, so "keep production steady" could not be shown by a record, and a vote on new permits fitted two rungs. Rung 5 used a degree word ("maximize").
Rung map: 1 to 1, 2 to 2, 4 to 4 and 5 to 5 keep the voter's position. 3 (steady production) has no single new home, so it is invalidated.
Wording tests, 2026-12-22: three versions, two exams each. This is version 2: 23 of 24 neighbour comparisons easy and 12 of 12 opinions placed as expected, in both exams. Version 1 failed because rungs 4 and 5 overlapped; version 3 failed on rungs 3 and 4.
Rulings (Chris Andrews, 2026-12-22): people content with today's rules sit on 3; pipelines and export terminals stay off the topic; "more drilling, but not near homes" has no exact rung, and a record that does both sits on 4.
The Stage 0a to 3 record tests were not run before this revision; the count of blanks is checked at the Stage 5 early check.
Expert review is owed: 0 seated rows that rest on a bill or ordinance are queued; disputes ruled: 0.$rat$,
      $pub$This topic now asks one thing: what should happen with drilling and mining for oil, gas and coal. The earlier version asked how much fossil fuel the country should produce, but no law sets that amount, so it was hard to tell from a public record where an official stood. The middle answer now covers keeping today's limits on drilling or adding new ones. If you chose the middle answer before, we will ask you again, because it no longer means the same thing. If you chose any other answer, it carries over.$pub$,
      $ref$s3-prep-fossil-fuel-policy/TRAIL.md (T1-T6), ladder/wording-test-1a to 3b, stage4/$ref$,
      '{"1": 1, "2": 2, "3": "invalidated", "4": 4, "5": 5}'::jsonb
    );

    -- guidance is not a propose parameter: set it on the draft row BEFORE approving.
    UPDATE inform.compass_topic_revisions SET guidance = v_guidance
     WHERE id = v_new AND status = 'draft';
    IF NOT FOUND THEN RAISE EXCEPTION 'CA_0779: could not set guidance on draft revision %', v_new; END IF;

    PERFORM inform.admin_approve_topic_revision(v_new, v_actor);  -- approve, NOT publish (park)
    RAISE NOTICE 'CA_0779: proposed + approved (parked) substantive revision %', v_new;
  END IF;

  PERFORM inform.admin_season_pin_revision(v_draft, v_topic, v_new, v_actor);
  RAISE NOTICE 'CA_0779: draft season pinned to revision %', v_new;
END $$;

-- ── 2. Post-verify gate ──────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_topic CONSTANT uuid := 'a22215c3-6693-4bc2-b248-01aebba14570';
  v_openS CONSTANT uuid := '86d893a1-c1a2-4bbf-b4e5-69ec43221194';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_prev  CONSTANT uuid := '58796165-cd12-44de-a9b6-84df43f6eda0';
  v_openPin CONSTANT uuid := 'c8e12b53-64f6-48ac-9c2d-0a3cf4d3df9b';
  v_rungs CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Phase out drilling and mining, including wells and mines already running.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Stop approving new drilling and mining.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Allow drilling and mining, but keep today's limits or add new ones, such as no wells near homes or no fracking.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Allow more drilling and mining in places already open to it, such as through faster approvals or looser rules.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Open public land or waters that are now closed to drilling and mining, such as parts of the coast.$r5$)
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
  WHERE r.topic_id = v_topic AND r.id <> '58796165-cd12-44de-a9b6-84df43f6eda0' AND r.revision = 4
    AND (SELECT count(*) FROM inform.compass_stance_revisions s
          JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
         WHERE s.topic_revision_id = r.id) = 5
  ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0779 verify: new revision not found (rung text mismatch?)'; END IF;
  IF v_num <> 4 THEN RAISE EXCEPTION 'CA_0779 verify: revision number is % (expected 4)', v_num; END IF;
  IF v_ver <> 2 THEN RAISE EXCEPTION 'CA_0779 verify: version is % (expected 2)', v_ver; END IF;
  IF v_stat <> 'approved' THEN RAISE EXCEPTION 'CA_0779 verify: status is % (expected approved — must NOT be published)', v_stat; END IF;
  IF v_curr THEN RAISE EXCEPTION 'CA_0779 verify: new revision is is_current (the open season would drift)'; END IF;
  IF v_title <> $t$Fossil Fuel Policy$t$ OR v_short <> $st$Fossil Fuels$st$ THEN
    RAISE EXCEPTION 'CA_0779 verify: title/short title are "%" / "%"', v_title, v_short;
  END IF;
  IF v_q <> $q$What should happen with drilling and mining for fossil fuels (oil, gas and coal)?$q$ THEN RAISE EXCEPTION 'CA_0779 verify: question text is "%"', v_q; END IF;
  IF v_g IS DISTINCT FROM $g$Whether to end it, limit it, or allow more of it.$g$ THEN
    RAISE EXCEPTION 'CA_0779 verify: guidance is "%" (the previous line was inherited?)', v_g;
  END IF;
  IF v_rat NOT LIKE 'L1 poles: %' THEN RAISE EXCEPTION 'CA_0779 verify: rationale does not start with the L1 poles line'; END IF;
  IF v_map <> '{"1": 1, "2": 2, "3": "invalidated", "4": 4, "5": 5}'::jsonb THEN RAISE EXCEPTION 'CA_0779 verify: rung map is %', v_map; END IF;
  SELECT count(*) INTO v_n FROM inform.compass_stance_revisions WHERE topic_revision_id = v_new;
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0779 verify: new revision has % rungs (expected 5)', v_n; END IF;

  -- The previous revision is still the current published one (the open season is unaffected).
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                  WHERE id = v_prev AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0779 verify: 58796165-cd12-44de-a9b6-84df43f6eda0 is no longer current/published';
  END IF;

  -- The open season's pin is unchanged (c8e12b53-64f6-48ac-9c2d-0a3cf4d3df9b); the draft season pins the new one.
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_openS AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_openPin THEN RAISE EXCEPTION 'CA_0779 verify: open-season pin is % (expected c8e12b53-64f6-48ac-9c2d-0a3cf4d3df9b, unchanged)', v_pin; END IF;
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_draft AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_new THEN RAISE EXCEPTION 'CA_0779 verify: draft-season pin is % (expected %)', v_pin, v_new; END IF;

  -- Season sizes unchanged: a re-pin, not an add. RE-READ these counts before the dry run and before
  -- applying: another season migration may have run since 2026-12-22.
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_openS;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0779 verify: open season holds % questions (expected 60)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_draft;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0779 verify: draft season holds % questions (expected 60)', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons WHERE id = v_draft AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0779 verify: the target season is no longer a draft';
  END IF;

  -- No answers written into the draft season by this migration.
  SELECT count(*) INTO v_n FROM inform.politician_answers WHERE topic_id = v_topic AND season_id = v_draft;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0779 verify: % draft-season politician answers on this topic (expected 0)', v_n; END IF;

  -- What opening the draft season will do to voter answers (report only; the open season is not touched).
  -- Counts ANSWER ROWS of compass_responses (not deleted), not voters: take the expected figure from the
  -- 'voter_answer_rows' lines of templates/stage4-facts.sql, never from compass_answer_dispositions.
  SELECT string_agg(d || ' x' || c, ', ') INTO v_disp FROM (
    SELECT inform.compass_answer_disposition(r.answered_revision_id, v_new, r.value) AS d, count(*) AS c
      FROM inform.compass_responses r
     WHERE r.topic_id = v_topic AND r.deleted_at IS NULL
     GROUP BY 1) z;
  RAISE NOTICE 'CA_0779: voter answers against the new revision at season open: % (expected, as answer rows: 8 rows: 2 on old rung 1, 2 on old rung 2, 1 on old rung 4 and 2 on old rung 5 keep their rung; 1 on old rung 3 is asked again)', coalesce(v_disp, 'none');

  RAISE NOTICE 'CA_0779 post-verify OK: revision % approved/parked (v2, is_current=false), draft season -> new, open season -> previous.', v_new;
END $$;

COMMIT;
