-- CA_0854_same_sex_marriage_s3_rights_revision.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-29.
--
-- =============================================================================
-- CA_0854: same-sex-marriage — Season 3 revision 3, approved
--           and pinned in the DRAFT season
-- =============================================================================
-- Template: .claude/skills/season-topic-prep/templates/stage4-revision.sql (structure of CA_0314,
-- education-equity-programs, applied 2026-10-20). Fill every placeholder (a name in double curly
-- braces); a grep of the filled file for two opening curly braces must print nothing before the dry
-- run. Recipe: .claude/skills/season-topic-prep/STAGE4-RECIPE.md.
--
-- Drafted 2026-12-29, offline, as the Stage 4 package of the Season 3 prep for this
-- topic. Actor 854fbc06-40fc-458d-b523-20ef8e5ad1b2 (Chris Andrews).
--
-- APPLIED: 2026-12-29, approved the same day. Revision 42f11142-a5fb-4ee7-aeea-fa0d3dfb294e. Read back word for word.
-- Dry run on prod 2026-12-29 (body twice inside BEGIN, forced RAISE): gate OK, second run
-- skipped propose/approve; voter answers 6 reworded, 2 moved, 2 invalidated; stored rows unchanged after it.
--
-- WHAT THIS DOES
--   1. Proposes revision 3 of same-sex-marriage: change_class substantive, version 3.
--      Rungs:
--        1  Guarantee same-sex couples the right to marry.
--        2  Expand rights without guaranteeing marriage, such as ending old bans, recognizing marriages from other states, or banning discrimination.
--        3  Recognize civil unions for same-sex couples, but reserve marriage for opposite-sex couples.
--        4  Only recognize marriage between one man and one woman.
--        5  Put marriage as only one man and one woman in the constitution, so courts can't change it.
--      Rung map (key = the OLD rung of revision 8bc3d240-bfb8-4e4c-b0f1-760e3cdf0c2f; "invalidated" allowed): {"1": 1, "2": "invalidated", "3": "invalidated", "4": 3, "5": 4}
--   2. Sets the new guidance on the draft row. guidance is NOT a propose parameter; the trigger would
--      otherwise copy the previous revision's line. guidance is outside the immutable-content trigger.
--   3. Approves it and PARKS it (approved, NOT published; is_current stays on the previous revision).
--      The open season keeps serving the previous revision.
--   4. Pins it into the draft season. The pin is inert until that season opens.
--   Writes nothing to politician_answers, politician_context or compass_responses.
--
-- L1 POLES (stored internally as the first line of rationale, not shown to voters)
--   Same-sex couples have a guaranteed right to marry  <->  The constitution allows only marriage between one man and one woman
--
-- EVIDENCE: no Stage 3 run; reader checks, bill readings and a count of all officials (s3-prep-same-sex-marriage/TRAIL.md (T4-T30), RESULT.md, wording-test-1/R, stage5/m, stage5/r, stage4/).
-- SEAT COST (T5): 740 Season 2 seats (7 / 430 / 108 / 47 / 148) are not carried by this file; each person is placed again on the new rungs. The draft season holds none.
-- EXPERT REVIEW: owed, not done; 0 seated rows queued.
--
-- 🔴 Do not push `--season draft` research for this topic before this is applied: rows written earlier
--    pin the previous revision in the draft season, and the precondition below refuses to re-pin.
-- 🔴 Season question counts in the gate (60 open, 60 draft) were read on 2026-12-29.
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
                 WHERE id = 'c5ab4eab-702f-49b8-9277-8ea53f3835c6' AND topic_key = 'same-sex-marriage') THEN
    RAISE EXCEPTION 'CA_0854 precondition: same-sex-marriage topic id/key mismatch';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0854 precondition: the target season is not a draft (its pins would be frozen)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND status = 'open') THEN
    RAISE EXCEPTION 'CA_0854 precondition: 86d893a1-c1a2-4bbf-b4e5-69ec43221194 is not the open season';
  END IF;
  -- The open season's pin for this topic. It is usually 8bc3d240-bfb8-4e4c-b0f1-760e3cdf0c2f, but not when a clarifying
  -- revision was published after the open season locked its pins (the season keeps the older pin and
  -- is served the newer text by version). Fill 8bc3d240-bfb8-4e4c-b0f1-760e3cdf0c2f from the facts query's 'pin' row.
  IF NOT EXISTS (SELECT 1 FROM inform.season_questions
                 WHERE season_id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND topic_id = 'c5ab4eab-702f-49b8-9277-8ea53f3835c6'
                   AND topic_revision_id = '8bc3d240-bfb8-4e4c-b0f1-760e3cdf0c2f') THEN
    RAISE EXCEPTION 'CA_0854 precondition: the open season does not pin 8bc3d240-bfb8-4e4c-b0f1-760e3cdf0c2f for this topic';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = '8bc3d240-bfb8-4e4c-b0f1-760e3cdf0c2f' AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0854 precondition: 8bc3d240-bfb8-4e4c-b0f1-760e3cdf0c2f is not the current published revision';
  END IF;
  -- A draft-season answer on this topic carries the previous revision in its pin key; re-pinning
  -- under it would strand the row. There must be none.
  IF EXISTS (SELECT 1 FROM inform.politician_answers
              WHERE topic_id = 'c5ab4eab-702f-49b8-9277-8ea53f3835c6' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075') THEN
    RAISE EXCEPTION 'CA_0854 precondition: the draft season already holds politician answers for this topic';
  END IF;
END $$;

-- ── 1. Lifecycle: propose → set guidance → approve (park) → pin in the draft season ─────────────
DO $$
DECLARE
  v_actor    CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_key      CONSTANT text := 'same-sex-marriage';
  v_topic    CONSTANT uuid := 'c5ab4eab-702f-49b8-9277-8ea53f3835c6';
  v_draft    CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_guidance CONSTANT text := '';
  v_rungs    CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Guarantee same-sex couples the right to marry.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Expand rights without guaranteeing marriage, such as ending old bans, recognizing marriages from other states, or banning discrimination.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Recognize civil unions for same-sex couples, but reserve marriage for opposite-sex couples.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Only recognize marriage between one man and one woman.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Put marriage as only one man and one woman in the constitution, so courts can't change it.$r5$)
  );
  v_open     uuid;
  v_new      uuid;
BEGIN
  -- The new revision is the approved/published revision 3 whose five rungs match these texts
  -- exactly. Requiring the number stops an older revision that happens to share the rung texts from
  -- being taken for it.
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.id <> '8bc3d240-bfb8-4e4c-b0f1-760e3cdf0c2f' AND r.revision = 3
     AND r.status IN ('approved','published')
     AND (SELECT count(*) FROM inform.compass_stance_revisions s
           JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
          WHERE s.topic_revision_id = r.id) = 5
   ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NOT NULL THEN
    RAISE NOTICE 'CA_0854: approved revision already present (%) — skipping propose/approve.', v_new;
  ELSE
    SELECT id INTO v_open FROM inform.compass_topic_revisions
     WHERE topic_id = v_topic AND status IN ('draft','approved');
    IF v_open IS NOT NULL THEN
      RAISE EXCEPTION 'CA_0854: topic already has an open revision % — resolve it first', v_open;
    END IF;

    v_new := inform.admin_propose_topic_revision(
      v_key, v_actor, 'substantive',
      $t$Same-Sex Marriage$t$, $st$Same-Sex Marriage$st$,
      $q$What rights and protections should the law give same-sex couples?$q$,
      v_rungs,
      $rat$L1 poles: 1 = "Same-sex couples have a guaranteed right to marry"; 5 = "The constitution allows only marriage between one man and one woman".
Rungs: 1 a guaranteed right to marry; 2 more rights, short of that guarantee; 3 civil unions, with marriage kept for opposite-sex couples; 4 only marriage between one man and one woman is recognized; 5 the same, written into the constitution. One scale from more rights to fewer. Each law is judged by what it changes in the law of its place on its date.
Why the earlier ladder changed: over half of the officials with a usable act fitted none of its answers. Old rung 1 joined marriage with protection from discrimination, so an act on one of them met only half. Old rung 2 named benefits, so laws that open marriage or end a ban met it only in part. Old rung 3 joined marriage with the right of churches to decline, which belongs to religious-freedom. Old rung 5 said both "illegal" and "define", and most acts do only the second.
Written exceptions for rung 2 (approved 2026-12-29): L2, L6 and L7, because it lists several kinds of act (ending a ban, recognizing marriages, banning discrimination). It overlaps with civil-rights on discrimination bans.
Rung map: old 1 (full equality, with marriage) carries to 1. Old 4 (civil unions, marriage reserved) is now 3, with the same words. Old 5 (marriage defined as one man and one woman) is now 4. Old 2 (the same benefits and protections as other marriages) falls between the new 1 and 2, and old 3 (marriage, with churches free to decline) has no rung. Both are invalidated.
Reader check of this wording, 2026-12-29, six clean readers, one round: 12 of 12 everyday opinions landed on the expected rung with all six (mark 10). Pairs called easy to tell apart: 1-2 6 of 6, 2-3 0 of 6, 3-4 3 of 6, 4-5 6 of 6. The wording was approved with 2 and 3 known to be a close pair.
Bills: two blind readers agreed on 210 of 221 texts near rungs 1 and 2 (95%), and on all 14 texts near rung 3.
Count from votes, sponsorships and signatures, files only, every state and Congress: 1,615 of the 2,005 officials with an act that can count are placed (81%): 618 / 679 / 0 / 162 / 156. 17.8% fit no rung (limit 20%); the largest rung holds 42% (limit 60%). The earlier ladder placed 954 of the same people. Nobody is on rung 3 by acts.
What the count leans on: 112 people are on rung 4 only through a formal request to the Supreme Court or Congress that states the one-man-one-woman definition. That such requests count was approved 2026-12-29. Without them 23.7% fit none.
Not run: no Stage 3 seatability run and no adversarial check exist for this topic. The reader checks, the bill readings and the count stand in their place.
Seats and answers that move (T5): 740 Season 2 seats are not carried by this revision; each person is placed again. Of 10 stored voter answers, 6 carry and 4 are asked again.
Expert review is owed: 0 seated rows that rest on a bill or ordinance are queued (no Stage 3 queue exists); disputes ruled: 0.$rat$,
      $pub$The question now asks what rights and protections the law should give same-sex couples, not only how their marriages are recognized. The answers run from a guaranteed right to marry to a constitution that allows only marriage between one man and one woman. The answer about churches declining to host weddings is gone, because it is about religious freedom. If you picked the first answer before, it carries over with new words, and you can change it at any time. If you picked any other answer, we will ask you again, because that answer has changed or moved.$pub$,
      $ref$s3-prep-same-sex-marriage/TRAIL.md (T4-T30), RESULT.md, wording-test-1/R, stage5/m, stage5/r, stage4/$ref$,
      '{"1": 1, "2": "invalidated", "3": "invalidated", "4": 3, "5": 4}'::jsonb
    );

    -- guidance is not a propose parameter: set it on the draft row BEFORE approving.
    UPDATE inform.compass_topic_revisions SET guidance = v_guidance
     WHERE id = v_new AND status = 'draft';
    IF NOT FOUND THEN RAISE EXCEPTION 'CA_0854: could not set guidance on draft revision %', v_new; END IF;

    PERFORM inform.admin_approve_topic_revision(v_new, v_actor);  -- approve, NOT publish (park)
    RAISE NOTICE 'CA_0854: proposed + approved (parked) substantive revision %', v_new;
  END IF;

  PERFORM inform.admin_season_pin_revision(v_draft, v_topic, v_new, v_actor);
  RAISE NOTICE 'CA_0854: draft season pinned to revision %', v_new;
END $$;

-- ── 2. Post-verify gate ──────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_topic CONSTANT uuid := 'c5ab4eab-702f-49b8-9277-8ea53f3835c6';
  v_openS CONSTANT uuid := '86d893a1-c1a2-4bbf-b4e5-69ec43221194';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_prev  CONSTANT uuid := '8bc3d240-bfb8-4e4c-b0f1-760e3cdf0c2f';
  v_openPin CONSTANT uuid := '8bc3d240-bfb8-4e4c-b0f1-760e3cdf0c2f';
  v_rungs CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Guarantee same-sex couples the right to marry.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Expand rights without guaranteeing marriage, such as ending old bans, recognizing marriages from other states, or banning discrimination.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Recognize civil unions for same-sex couples, but reserve marriage for opposite-sex couples.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Only recognize marriage between one man and one woman.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Put marriage as only one man and one woman in the constitution, so courts can't change it.$r5$)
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
  WHERE r.topic_id = v_topic AND r.id <> '8bc3d240-bfb8-4e4c-b0f1-760e3cdf0c2f' AND r.revision = 3
    AND (SELECT count(*) FROM inform.compass_stance_revisions s
          JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
         WHERE s.topic_revision_id = r.id) = 5
  ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0854 verify: new revision not found (rung text mismatch?)'; END IF;
  IF v_num <> 3 THEN RAISE EXCEPTION 'CA_0854 verify: revision number is % (expected 3)', v_num; END IF;
  IF v_ver <> 3 THEN RAISE EXCEPTION 'CA_0854 verify: version is % (expected 3)', v_ver; END IF;
  IF v_stat <> 'approved' THEN RAISE EXCEPTION 'CA_0854 verify: status is % (expected approved — must NOT be published)', v_stat; END IF;
  IF v_curr THEN RAISE EXCEPTION 'CA_0854 verify: new revision is is_current (the open season would drift)'; END IF;
  IF v_title <> $t$Same-Sex Marriage$t$ OR v_short <> $st$Same-Sex Marriage$st$ THEN
    RAISE EXCEPTION 'CA_0854 verify: title/short title are "%" / "%"', v_title, v_short;
  END IF;
  IF v_q <> $q$What rights and protections should the law give same-sex couples?$q$ THEN RAISE EXCEPTION 'CA_0854 verify: question text is "%"', v_q; END IF;
  IF v_g IS DISTINCT FROM '' THEN
    RAISE EXCEPTION 'CA_0854 verify: guidance is "%" (the previous line was inherited?)', v_g;
  END IF;
  IF v_rat NOT LIKE 'L1 poles: %' THEN RAISE EXCEPTION 'CA_0854 verify: rationale does not start with the L1 poles line'; END IF;
  IF v_map <> '{"1": 1, "2": "invalidated", "3": "invalidated", "4": 3, "5": 4}'::jsonb THEN RAISE EXCEPTION 'CA_0854 verify: rung map is %', v_map; END IF;
  SELECT count(*) INTO v_n FROM inform.compass_stance_revisions WHERE topic_revision_id = v_new;
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0854 verify: new revision has % rungs (expected 5)', v_n; END IF;

  -- The previous revision is still the current published one (the open season is unaffected).
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                  WHERE id = v_prev AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0854 verify: 8bc3d240-bfb8-4e4c-b0f1-760e3cdf0c2f is no longer current/published';
  END IF;

  -- The open season's pin is unchanged (8bc3d240-bfb8-4e4c-b0f1-760e3cdf0c2f); the draft season pins the new one.
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_openS AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_openPin THEN RAISE EXCEPTION 'CA_0854 verify: open-season pin is % (expected 8bc3d240-bfb8-4e4c-b0f1-760e3cdf0c2f, unchanged)', v_pin; END IF;
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_draft AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_new THEN RAISE EXCEPTION 'CA_0854 verify: draft-season pin is % (expected %)', v_pin, v_new; END IF;

  -- Season sizes unchanged: a re-pin, not an add. RE-READ these counts before the dry run and before
  -- applying: another season migration may have run since 2026-12-29.
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_openS;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0854 verify: open season holds % questions (expected 60)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_draft;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0854 verify: draft season holds % questions (expected 60)', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons WHERE id = v_draft AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0854 verify: the target season is no longer a draft';
  END IF;

  -- No answers written into the draft season by this migration.
  SELECT count(*) INTO v_n FROM inform.politician_answers WHERE topic_id = v_topic AND season_id = v_draft;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0854 verify: % draft-season politician answers on this topic (expected 0)', v_n; END IF;

  -- What opening the draft season will do to voter answers (report only; the open season is not touched).
  -- Counts ANSWER ROWS of compass_responses (not deleted), not voters: take the expected figure from the
  -- 'voter_answer_rows' lines of templates/stage4-facts.sql, never from compass_answer_dispositions.
  SELECT string_agg(d || ' x' || c, ', ') INTO v_disp FROM (
    SELECT inform.compass_answer_disposition(r.answered_revision_id, v_new, r.value) AS d, count(*) AS c
      FROM inform.compass_responses r
     WHERE r.topic_id = v_topic AND r.deleted_at IS NULL
     GROUP BY 1) z;
  RAISE NOTICE 'CA_0854: voter answers against the new revision at season open: % (expected, as answer rows: 10 rows: 6 on value 1 reworded, 2 on value 3 invalidated, 2 on value 4 moved)', coalesce(v_disp, 'none');

  RAISE NOTICE 'CA_0854 post-verify OK: revision % approved/parked (v3, is_current=false), draft season -> new, open season -> previous.', v_new;
END $$;

COMMIT;
