-- CA_0814_healthcare_s3_insurance_revision.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-28.
--
-- =============================================================================
-- CA_0814: healthcare — Season 3 revision 4, approved
--           and pinned in the DRAFT season
-- =============================================================================
-- Template: .claude/skills/season-topic-prep/templates/stage4-revision.sql (structure of CA_0314,
-- education-equity-programs, applied 2026-10-20). Fill every placeholder (a name in double curly
-- braces); a grep of the filled file for two opening curly braces must print nothing before the dry
-- run. Recipe: .claude/skills/season-topic-prep/STAGE4-RECIPE.md.
--
-- Drafted 2026-12-28, offline, as the Stage 4 package of the Season 3 prep for this
-- topic. Actor 854fbc06-40fc-458d-b523-20ef8e5ad1b2 (Chris Andrews).
--
-- APPLIED 2026-12-28 on production: revision 4 = b5c4b68f-9438-49b6-bfa8-a9057391250a.
-- Chris Andrews approved the wording for the hidden Season 3 draft the same day ("yes, approved, put it in the draft
-- and start the research, though we'll want to reevaluate after a bit of research").
-- Dry run on prod 2026-12-28 (body twice inside BEGIN, forced RAISE): gate OK twice, second run skipped
-- propose/approve, voter answers: reworded x4, invalidated x2; rollback confirmed.
-- Read back after apply: every Season 1 and 2 answer and context row, every voter answer and the open season's pin are
-- identical to the fingerprint taken before.
-- Previous draft-season pin (to undo): 87719e15-58aa-4729-a73f-d47e64d5a954 (revision 3).
--
-- WHAT THIS DOES
--   1. Proposes revision 4 of healthcare: change_class substantive, version 2.
--      Rungs:
--        1  Cover everyone through one public plan instead of private insurance.
--        2  Offer a public plan that people can choose instead of private insurance.
--        3  Help people pay for private insurance, and require insurers to accept people who are already sick.
--        4  Help only people with low incomes pay for private insurance, and set few rules for insurers.
--        5  Leave insurance to the private market, with no government help or rules.
--      Rung map (key = the OLD rung of revision 87719e15-58aa-4729-a73f-d47e64d5a954; "invalidated" allowed): {"1": 1, "2": "invalidated", "3": "invalidated", "4": "invalidated", "5": 5}
--   2. Sets the new guidance on the draft row. guidance is NOT a propose parameter; the trigger would
--      otherwise copy the previous revision's line. guidance is outside the immutable-content trigger.
--   3. Approves it and PARKS it (approved, NOT published; is_current stays on the previous revision).
--      The open season keeps serving the previous revision.
--   4. Pins it into the draft season. The pin is inert until that season opens.
--   Writes nothing to politician_answers, politician_context or compass_responses.
--
-- L1 POLES (stored internally as the first line of rationale, not shown to voters)
--   One public plan covers everyone  <->  Health insurance is left to the private market
--
-- EVIDENCE: no Stage 3 run; wording exams and a 45-bill test (s3-prep-healthcare/TRAIL.md (T1-T4), ladder/test-L9, test-L10, records-L, stage4/).
-- SEAT COST (T5): 36 Season 2 seats are not carried; each person is researched again on the new rungs. The draft season holds none.
-- EXPERT REVIEW: owed, not done; 0 seated rows queued.
--
-- 🔴 Do not push `--season draft` research for this topic before this is applied: rows written earlier
--    pin the previous revision in the draft season, and the precondition below refuses to re-pin.
-- 🔴 Season question counts in the gate (60 open, 60 draft) were read on 2026-12-28.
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
                 WHERE id = 'e8dad4a8-eb93-4931-91f5-d8fb5d7dd529' AND topic_key = 'healthcare') THEN
    RAISE EXCEPTION 'CA_0814 precondition: healthcare topic id/key mismatch';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0814 precondition: the target season is not a draft (its pins would be frozen)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND status = 'open') THEN
    RAISE EXCEPTION 'CA_0814 precondition: 86d893a1-c1a2-4bbf-b4e5-69ec43221194 is not the open season';
  END IF;
  -- The open season's pin for this topic. It is usually 87719e15-58aa-4729-a73f-d47e64d5a954, but not when a clarifying
  -- revision was published after the open season locked its pins (the season keeps the older pin and
  -- is served the newer text by version). Fill afc91aa2-4d48-4db6-aebd-f4c9788e6ad7 from the facts query's 'pin' row.
  IF NOT EXISTS (SELECT 1 FROM inform.season_questions
                 WHERE season_id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND topic_id = 'e8dad4a8-eb93-4931-91f5-d8fb5d7dd529'
                   AND topic_revision_id = 'afc91aa2-4d48-4db6-aebd-f4c9788e6ad7') THEN
    RAISE EXCEPTION 'CA_0814 precondition: the open season does not pin afc91aa2-4d48-4db6-aebd-f4c9788e6ad7 for this topic';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = '87719e15-58aa-4729-a73f-d47e64d5a954' AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0814 precondition: 87719e15-58aa-4729-a73f-d47e64d5a954 is not the current published revision';
  END IF;
  -- A draft-season answer on this topic carries the previous revision in its pin key; re-pinning
  -- under it would strand the row. There must be none.
  IF EXISTS (SELECT 1 FROM inform.politician_answers
              WHERE topic_id = 'e8dad4a8-eb93-4931-91f5-d8fb5d7dd529' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075') THEN
    RAISE EXCEPTION 'CA_0814 precondition: the draft season already holds politician answers for this topic';
  END IF;
END $$;

-- ── 1. Lifecycle: propose → set guidance → approve (park) → pin in the draft season ─────────────
DO $$
DECLARE
  v_actor    CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_key      CONSTANT text := 'healthcare';
  v_topic    CONSTANT uuid := 'e8dad4a8-eb93-4931-91f5-d8fb5d7dd529';
  v_draft    CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_guidance CONSTANT text := $g$Medicare and Medicaid have their own question.$g$;
  v_rungs    CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Cover everyone through one public plan instead of private insurance.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Offer a public plan that people can choose instead of private insurance.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Help people pay for private insurance, and require insurers to accept people who are already sick.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Help only people with low incomes pay for private insurance, and set few rules for insurers.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Leave insurance to the private market, with no government help or rules.$r5$)
  );
  v_open     uuid;
  v_new      uuid;
BEGIN
  -- The new revision is the approved/published revision 4 whose five rungs match these texts
  -- exactly. Requiring the number stops an older revision that happens to share the rung texts from
  -- being taken for it.
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.id <> '87719e15-58aa-4729-a73f-d47e64d5a954' AND r.revision = 4
     AND r.status IN ('approved','published')
     AND (SELECT count(*) FROM inform.compass_stance_revisions s
           JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
          WHERE s.topic_revision_id = r.id) = 5
   ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NOT NULL THEN
    RAISE NOTICE 'CA_0814: approved revision already present (%) — skipping propose/approve.', v_new;
  ELSE
    SELECT id INTO v_open FROM inform.compass_topic_revisions
     WHERE topic_id = v_topic AND status IN ('draft','approved');
    IF v_open IS NOT NULL THEN
      RAISE EXCEPTION 'CA_0814: topic already has an open revision % — resolve it first', v_open;
    END IF;

    v_new := inform.admin_propose_topic_revision(
      v_key, v_actor, 'substantive',
      $t$Healthcare Access$t$, $st$Healthcare$st$,
      $q$What should government do about health insurance?$q$,
      v_rungs,
      $rat$L1 poles: 1 = "One public plan covers everyone"; 5 = "Health insurance is left to the private market".
Rungs: 1 one public plan replaces private insurance; 2 a public plan people can choose; 3 help with the cost of private insurance and a duty on insurers to accept people who are sick; 4 help for people with low incomes only, and few rules; 5 no help and no rules.
Why the earlier ladder changed: old rungs 2 and 3 were hard to tell apart, both keeping private insurance and widening public programs. Old rungs 3 and 4 rested on programs for seniors and people with low incomes, which are the Medicare and Medicaid question. Common records (premium help, insurer rules, Affordable Care Act repeal) fitted two old rungs or none.
Rung map: 1 to 1 and 5 to 5, the same position on a narrower subject. Old 2 (everyone covered through a mix), old 3 (help people who cannot afford care and expand programs for seniors and low-income residents) and old 4 (help only the poorest, which meant public programs) are invalidated: no new rung holds the same position.
Wording exams, 2026-12-28: 23 wordings, up to two exams each with clean readers. On this one, 12 of 12 opinions were placed as expected in both exams, and neighbour comparisons were easy to readers in 21 of 24 cases in both. The marks are 22 of 24, and no pair below 5 of 6; the pair 3-4 was easy to 4 of 6 in both. So this wording MISSED the neighbour mark in both exams. It was approved with that known.
Test on 45 real bills, three clean readers: 28 reach a rung, and 45 of 45 were read the same by at least two of three.
No Stage 3 seatability run exists for this topic. The wording exams and the 45-bill test stand in its place, and the wording is reviewed again after the first research, before the full roster is coded.
No rung, note or guidance refers to the present (Chris Andrews, 2026-12-28: "that can shift over time"). Cost: "leave things as they are" has no rung, and wanting more help and wanting the same help share rung 3.
Rungs 3 and 4 each have two parts. A record that shows either one, with nothing against the other, is enough.
Forecast, rough and never used for placing: rungs 1 to 5 hold 131, 11, 118, 25 and 9 members of Congress, and 162, 92, 1,038, 418 and 2 state legislators. Rung 3 holds 60.6% of placed state legislators, just over the 60% mark.
Ruling (Chris Andrews, 2026-12-28): "yes, approved, put it in the draft and start the research, though we'll want to reevaluate after a bit of research".
Seats and answers that move (T5): 36 Season 2 seats are not carried. Of 6 voter answers, 4 keep their rung and 2 are asked again.
Expert review is owed: 0 seated rows that rest on a bill or ordinance are queued (no Stage 3 queue exists); disputes ruled: 0.$rat$,
      $pub$The question is now only about health insurance. The old question asked about all of healthcare, and its middle answers mixed private insurance with Medicare and Medicaid, which have their own question. Each new answer names one approach: one public plan for everyone, a public plan people can choose, help and rules for private insurance, help only for people with low incomes, or no government role. If you picked the first or the last answer before, your answer carries over, and you can change it at any time. If you picked one of the three in between, we will ask you again, because none of the new answers says the same thing.$pub$,
      $ref$s3-prep-healthcare/TRAIL.md (T1-T4), ladder/test-L9, test-L10, records-L, stage4/$ref$,
      '{"1": 1, "2": "invalidated", "3": "invalidated", "4": "invalidated", "5": 5}'::jsonb
    );

    -- guidance is not a propose parameter: set it on the draft row BEFORE approving.
    UPDATE inform.compass_topic_revisions SET guidance = v_guidance
     WHERE id = v_new AND status = 'draft';
    IF NOT FOUND THEN RAISE EXCEPTION 'CA_0814: could not set guidance on draft revision %', v_new; END IF;

    PERFORM inform.admin_approve_topic_revision(v_new, v_actor);  -- approve, NOT publish (park)
    RAISE NOTICE 'CA_0814: proposed + approved (parked) substantive revision %', v_new;
  END IF;

  PERFORM inform.admin_season_pin_revision(v_draft, v_topic, v_new, v_actor);
  RAISE NOTICE 'CA_0814: draft season pinned to revision %', v_new;
END $$;

-- ── 2. Post-verify gate ──────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_topic CONSTANT uuid := 'e8dad4a8-eb93-4931-91f5-d8fb5d7dd529';
  v_openS CONSTANT uuid := '86d893a1-c1a2-4bbf-b4e5-69ec43221194';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_prev  CONSTANT uuid := '87719e15-58aa-4729-a73f-d47e64d5a954';
  v_openPin CONSTANT uuid := 'afc91aa2-4d48-4db6-aebd-f4c9788e6ad7';
  v_rungs CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Cover everyone through one public plan instead of private insurance.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Offer a public plan that people can choose instead of private insurance.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Help people pay for private insurance, and require insurers to accept people who are already sick.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Help only people with low incomes pay for private insurance, and set few rules for insurers.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Leave insurance to the private market, with no government help or rules.$r5$)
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
  WHERE r.topic_id = v_topic AND r.id <> '87719e15-58aa-4729-a73f-d47e64d5a954' AND r.revision = 4
    AND (SELECT count(*) FROM inform.compass_stance_revisions s
          JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
         WHERE s.topic_revision_id = r.id) = 5
  ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0814 verify: new revision not found (rung text mismatch?)'; END IF;
  IF v_num <> 4 THEN RAISE EXCEPTION 'CA_0814 verify: revision number is % (expected 4)', v_num; END IF;
  IF v_ver <> 2 THEN RAISE EXCEPTION 'CA_0814 verify: version is % (expected 2)', v_ver; END IF;
  IF v_stat <> 'approved' THEN RAISE EXCEPTION 'CA_0814 verify: status is % (expected approved — must NOT be published)', v_stat; END IF;
  IF v_curr THEN RAISE EXCEPTION 'CA_0814 verify: new revision is is_current (the open season would drift)'; END IF;
  IF v_title <> $t$Healthcare Access$t$ OR v_short <> $st$Healthcare$st$ THEN
    RAISE EXCEPTION 'CA_0814 verify: title/short title are "%" / "%"', v_title, v_short;
  END IF;
  IF v_q <> $q$What should government do about health insurance?$q$ THEN RAISE EXCEPTION 'CA_0814 verify: question text is "%"', v_q; END IF;
  IF v_g IS DISTINCT FROM $g$Medicare and Medicaid have their own question.$g$ THEN
    RAISE EXCEPTION 'CA_0814 verify: guidance is "%" (the previous line was inherited?)', v_g;
  END IF;
  IF v_rat NOT LIKE 'L1 poles: %' THEN RAISE EXCEPTION 'CA_0814 verify: rationale does not start with the L1 poles line'; END IF;
  IF v_map <> '{"1": 1, "2": "invalidated", "3": "invalidated", "4": "invalidated", "5": 5}'::jsonb THEN RAISE EXCEPTION 'CA_0814 verify: rung map is %', v_map; END IF;
  SELECT count(*) INTO v_n FROM inform.compass_stance_revisions WHERE topic_revision_id = v_new;
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0814 verify: new revision has % rungs (expected 5)', v_n; END IF;

  -- The previous revision is still the current published one (the open season is unaffected).
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                  WHERE id = v_prev AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0814 verify: 87719e15-58aa-4729-a73f-d47e64d5a954 is no longer current/published';
  END IF;

  -- The open season's pin is unchanged (afc91aa2-4d48-4db6-aebd-f4c9788e6ad7); the draft season pins the new one.
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_openS AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_openPin THEN RAISE EXCEPTION 'CA_0814 verify: open-season pin is % (expected afc91aa2-4d48-4db6-aebd-f4c9788e6ad7, unchanged)', v_pin; END IF;
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_draft AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_new THEN RAISE EXCEPTION 'CA_0814 verify: draft-season pin is % (expected %)', v_pin, v_new; END IF;

  -- Season sizes unchanged: a re-pin, not an add. RE-READ these counts before the dry run and before
  -- applying: another season migration may have run since 2026-12-28.
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_openS;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0814 verify: open season holds % questions (expected 60)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_draft;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0814 verify: draft season holds % questions (expected 60)', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons WHERE id = v_draft AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0814 verify: the target season is no longer a draft';
  END IF;

  -- No answers written into the draft season by this migration.
  SELECT count(*) INTO v_n FROM inform.politician_answers WHERE topic_id = v_topic AND season_id = v_draft;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0814 verify: % draft-season politician answers on this topic (expected 0)', v_n; END IF;

  -- What opening the draft season will do to voter answers (report only; the open season is not touched).
  -- Counts ANSWER ROWS of compass_responses (not deleted), not voters: take the expected figure from the
  -- 'voter_answer_rows' lines of templates/stage4-facts.sql, never from compass_answer_dispositions.
  SELECT string_agg(d || ' x' || c, ', ') INTO v_disp FROM (
    SELECT inform.compass_answer_disposition(r.answered_revision_id, v_new, r.value) AS d, count(*) AS c
      FROM inform.compass_responses r
     WHERE r.topic_id = v_topic AND r.deleted_at IS NULL
     GROUP BY 1) z;
  RAISE NOTICE 'CA_0814: voter answers against the new revision at season open: % (expected, as answer rows: 6 rows: 4 keep their rung and count as reworded (3 on old rung 1, 1 on old rung 5); 2 invalidated (1 on old rung 2, 1 on old rung 3))', coalesce(v_disp, 'none');

  RAISE NOTICE 'CA_0814 post-verify OK: revision % approved/parked (v2, is_current=false), draft season -> new, open season -> previous.', v_new;
END $$;

COMMIT;
