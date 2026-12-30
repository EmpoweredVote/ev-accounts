-- CA_0860_campaign_finance_s3_rev5_giving_revision.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-30.
--
-- =============================================================================
-- CA_0860: campaign-finance — Season 3 revision 5, approved
--           and pinned in the DRAFT season
-- =============================================================================
-- Template: .claude/skills/season-topic-prep/templates/stage4-revision.sql (structure of CA_0314,
-- education-equity-programs, applied 2026-10-20). Fill every placeholder (a name in double curly
-- braces); a grep of the filled file for two opening curly braces must print nothing before the dry
-- run. Recipe: .claude/skills/season-topic-prep/STAGE4-RECIPE.md.
--
-- Drafted 2026-12-30, offline, as the Stage 4 package of the Season 3 prep for this
-- topic. Actor 854fbc06-40fc-458d-b523-20ef8e5ad1b2 (Chris Andrews).
--
-- APPLIED: 2026-12-30, revision 0eb9a727-9c09-44c4-a2d5-c87115bb5a21 (approved/parked, pinned in draft Season 3); revision 4 rejected.
-- Dry run on prod 2026-12-30 (body twice inside BEGIN, forced RAISE): gate OK, second run skipped
-- propose/approve, 8 voter answers invalidated as expected, rolled back. Read back after the apply: Season 1 and 2
-- rows, voter answers and the open pin identical; only the draft pin and revisions 4 and 5 differ.
--
-- WHAT THIS DOES
--   0b. Moves the draft-season pin back to the published revision 3 and rejects revision 4 (e3dfddcf-15d3-4220-9f8a-41fdc4f91dcd),
--      approved and parked by CA_0843, never published. No draft-season row cites it, so nothing is carried.
--   1. Proposes revision 5 of campaign-finance: change_class substantive, version 3.
--      Rungs:
--        1  Let only individuals give to campaigns.
--        2  Ban only some donors from giving to campaigns, such as corporations.
--        3  Set or lower limits on how much donors can give to campaigns.
--        4  Raise or loosen limits on how much donors can give to campaigns.
--        5  Let anyone give any amount.
--      Rung map (key = the OLD rung of revision ae53ba29-79eb-420f-aac6-ec99f8031ec6; "invalidated" allowed): {"1": "invalidated", "2": "invalidated", "3": "invalidated", "4": "invalidated", "5": 5}
--   2. Sets the new guidance on the draft row. guidance is NOT a propose parameter; the trigger would
--      otherwise copy the previous revision's line. guidance is outside the immutable-content trigger.
--   3. Approves it and PARKS it (approved, NOT published; is_current stays on the previous revision).
--      The open season keeps serving the previous revision.
--   4. Pins it into the draft season. The pin is inert until that season opens.
--   Writes nothing to politician_answers, politician_context or compass_responses.
--
-- L1 POLES (stored internally as the first line of rationale, not shown to voters)
--   Only individuals can give to campaigns  <->  Anyone can give any amount
--
-- EVIDENCE: no Stage 3 run; reader exams, bill readings and research on votes and bills (s3-prep-campaign-finance/TRAIL.md (T29-T33), ladder/test-V3-17-1, test-V3-17-2, records-V3-17, records-V3-18, stage5/review26, stage5/place, stage4-r5/).
-- SEAT COST (T5): 6 Season 2 seats, all on old rung 2, are not carried; each person is researched again on the new rungs. The draft season holds none.
-- EXPERT REVIEW: owed, not done; 0 seated rows queued.
--
-- 🔴 Do not push `--season draft` research for this topic before this is applied: rows written earlier
--    pin the previous revision in the draft season, and the precondition below refuses to re-pin.
-- OLD VALUES (to reverse): the draft season pinned e3dfddcf-15d3-4220-9f8a-41fdc4f91dcd, status approved; its texts
-- are in CA_0843 and stay in the table under status rejected.
--
-- 🔴 Season question counts in the gate (60 open, 60 draft) were read on 2026-12-30.
--    RE-READ THEM just before the dry run and again before applying.
--
-- Idempotent: steps are guarded on revision number 5 with the five new rung texts (on any
-- revision other than the previous one, so a clarifying revision with unchanged rungs works); a re-run
-- is a no-op and the gate still asserts the full shape.
-- =============================================================================

BEGIN;

-- ── 0. Preconditions ─────────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topics
                 WHERE id = '92730f69-ae57-401c-8ad1-2d07834a895d' AND topic_key = 'campaign-finance') THEN
    RAISE EXCEPTION 'CA_0860 precondition: campaign-finance topic id/key mismatch';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0860 precondition: the target season is not a draft (its pins would be frozen)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND status = 'open') THEN
    RAISE EXCEPTION 'CA_0860 precondition: 86d893a1-c1a2-4bbf-b4e5-69ec43221194 is not the open season';
  END IF;
  -- The open season's pin for this topic. It is usually ae53ba29-79eb-420f-aac6-ec99f8031ec6, but not when a clarifying
  -- revision was published after the open season locked its pins (the season keeps the older pin and
  -- is served the newer text by version). Fill ae53ba29-79eb-420f-aac6-ec99f8031ec6 from the facts query's 'pin' row.
  IF NOT EXISTS (SELECT 1 FROM inform.season_questions
                 WHERE season_id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND topic_id = '92730f69-ae57-401c-8ad1-2d07834a895d'
                   AND topic_revision_id = 'ae53ba29-79eb-420f-aac6-ec99f8031ec6') THEN
    RAISE EXCEPTION 'CA_0860 precondition: the open season does not pin ae53ba29-79eb-420f-aac6-ec99f8031ec6 for this topic';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = 'ae53ba29-79eb-420f-aac6-ec99f8031ec6' AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0860 precondition: ae53ba29-79eb-420f-aac6-ec99f8031ec6 is not the current published revision';
  END IF;
  -- A draft-season answer on this topic carries the previous revision in its pin key; re-pinning
  -- under it would strand the row. There must be none.
  IF EXISTS (SELECT 1 FROM inform.politician_answers
              WHERE topic_id = '92730f69-ae57-401c-8ad1-2d07834a895d' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075') THEN
    RAISE EXCEPTION 'CA_0860 precondition: the draft season already holds politician answers for this topic';
  END IF;
END $$;

-- ── 0b. Reject revision 4 (approved, pinned in the draft season, never published) ───────────────
DO $$
DECLARE
  v_actor CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_topic CONSTANT uuid := '92730f69-ae57-401c-8ad1-2d07834a895d';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_old   CONSTANT uuid := 'e3dfddcf-15d3-4220-9f8a-41fdc4f91dcd';
  v_stat  text;
BEGIN
  SELECT status::text INTO v_stat FROM inform.compass_topic_revisions WHERE id = v_old AND topic_id = v_topic AND revision = 4;
  IF v_stat IS NULL OR v_stat NOT IN ('approved','rejected') THEN
    RAISE EXCEPTION 'CA_0860 precondition: revision 4 % is % (expected approved, or rejected on a re-run)', v_old, coalesce(v_stat, 'missing');
  END IF;
  IF EXISTS (SELECT 1 FROM inform.politician_context WHERE topic_id = v_topic AND season_id = v_draft) THEN
    RAISE EXCEPTION 'CA_0860 precondition: the draft season holds context rows for this topic';
  END IF;
  IF v_stat = 'approved' THEN
    IF NOT EXISTS (SELECT 1 FROM inform.season_questions WHERE season_id = v_draft AND topic_id = v_topic AND topic_revision_id = v_old) THEN
      RAISE EXCEPTION 'CA_0860 precondition: revision 4 is approved but the draft season does not pin it';
    END IF;
    PERFORM inform.admin_season_pin_revision(v_draft, v_topic, 'ae53ba29-79eb-420f-aac6-ec99f8031ec6', v_actor);
    PERFORM inform.admin_reject_topic_revision(v_old, v_actor,
      $why$Replaced before Season 3 opened by revision 5: the question is now about gifts to campaigns only (approved 2026-12-30). Research folder TRAIL.md T29 to T33.$why$);
    RAISE NOTICE 'CA_0860: draft season re-pinned to revision 3 and revision 4 rejected (replaced)';
  ELSE
    RAISE NOTICE 'CA_0860: revision 4 already rejected — skipping';
  END IF;
END $$;

-- ── 1. Lifecycle: propose → set guidance → approve (park) → pin in the draft season ─────────────
DO $$
DECLARE
  v_actor    CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_key      CONSTANT text := 'campaign-finance';
  v_topic    CONSTANT uuid := '92730f69-ae57-401c-8ad1-2d07834a895d';
  v_draft    CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_guidance CONSTANT text := $g$This is about money given to a campaign. It is not about what super PACs and other outside groups spend on their own.$g$;
  v_rungs    CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Let only individuals give to campaigns.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Ban only some donors from giving to campaigns, such as corporations.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Set or lower limits on how much donors can give to campaigns.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Raise or loosen limits on how much donors can give to campaigns.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Let anyone give any amount.$r5$)
  );
  v_open     uuid;
  v_new      uuid;
BEGIN
  -- The new revision is the approved/published revision 5 whose five rungs match these texts
  -- exactly. Requiring the number stops an older revision that happens to share the rung texts from
  -- being taken for it.
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.id <> 'ae53ba29-79eb-420f-aac6-ec99f8031ec6' AND r.revision = 5
     AND r.status IN ('approved','published')
     AND (SELECT count(*) FROM inform.compass_stance_revisions s
           JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
          WHERE s.topic_revision_id = r.id) = 5
   ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NOT NULL THEN
    RAISE NOTICE 'CA_0860: approved revision already present (%) — skipping propose/approve.', v_new;
  ELSE
    SELECT id INTO v_open FROM inform.compass_topic_revisions
     WHERE topic_id = v_topic AND status IN ('draft','approved');
    IF v_open IS NOT NULL THEN
      RAISE EXCEPTION 'CA_0860: topic already has an open revision % — resolve it first', v_open;
    END IF;

    v_new := inform.admin_propose_topic_revision(
      v_key, v_actor, 'substantive',
      $t$Campaign Finance Reform$t$, $st$Campaign Finance$st$,
      $q$What should the rules be for giving money to political campaigns?$q$,
      v_rungs,
      $rat$L1 poles: 1 = "Only individuals can give to campaigns"; 5 = "Anyone can give any amount".
Rungs: 1 only individuals may give; 2 a ban on giving by some kinds of donors, while other groups may still give; 3 a first or lower limit on gifts; 4 higher or looser limits; 5 no limit on amounts.
It replaces revision 4 (approved 2026-12-29 by CA_0843, pinned in the draft season, never published). Revision 4 asked about all political money, with outside spending on rung 1.
Why: on revision 4, 92% of the people placed in Congress stood on rung 1, most of them only through constitutional amendments that would allow limits, and readers mixed up rungs 1 and 2 most. The question now covers gifts to campaigns only.
Accepted: rungs 1 and 2 say who may give, rungs 3 to 5 say how much. A nearly empty rung 1 or 5 is accepted. Outside spending, public money for campaigns and donors' names are outside this ladder. No rung says "keep things as they are".
Reader tests, 2026-12-30: this wording MISSED BOTH EXAMS. Six clean readers each found 17 and 19 of 24 neighbour comparisons easy; the mark is 22. Rungs 1 and 2 were easy to tell apart for 3 of 12 readers and 10 of 12 named an overlap, because "only individuals" is itself a ban on corporations. 11 of 12 named an overlap of 4 and 5. It was approved with that known.
What went right: every marked opinion landed on the expected rung (22 of 22). Three clean readers without rules put 27 of 27 bans on rung 2 and 8 of 8 control bills on their rung.
Four other versions were tested that day, two on revision 4's question with a new rung 1 and two on this question. None passed both exams.
Research so far, files only: votes, sponsorships and signatures in Congress and 33 states. 1,724 of the 3,738 people with an act fit a rung (46%, mark 40%): 23 / 523 / 868 / 306 / 4. 75 people acted on both sides. The largest rung holds 50% overall and 68% in Congress (mark 60%). Own words of 70 people from two random samples: 27 fit a rung, 0 / 13 / 11 / 3 / 0.
How texts are counted: an amendment, or a call on others to act, counts only for a person with nothing more concrete, and only if its text speaks of giving. A text that bars some donors and also sets limits counts on the rung most clean readers give. Of a person's separate acts the furthest counts.
Rung map from revision 3: old 5 (eliminate all campaign finance laws and limits) carries to 5, the same position on a narrower subject. Old 1 (ban all private money) goes further than any new rung: individuals' gifts are private money. Old 2 (limits on corporate and dark-money spending) is about spending. Old 3 kept limits where they were; the new 3 sets or lowers them. Old 4 also covered spending. All four are invalidated. The same map as revision 4.
Not run: no Stage 3 seatability run and no adversarial check exist for this topic. The reader exams, the bill readings and the research above stand in their place.
Approved 2026-12-30, with slight changes possible after the search for own words; the wording is reviewed again then.
Seats and answers that move (T5): 6 Season 2 seats are not carried. All 8 stored voter answers are asked again. The draft season holds no row on this topic.
Expert review is owed: 0 seated rows that rest on a bill or ordinance are queued (no Stage 3 queue exists); disputes ruled: 0.$rat$,
      $pub$The question now asks what the rules should be for giving money to political campaigns. It leaves out what super PACs and other outside groups spend on their own, because that is a separate question. Each new answer names one approach: let only individuals give, ban only some donors, set or lower limits on gifts, raise or loosen those limits, or let anyone give any amount. The old answers mixed gifts to campaigns with other spending. If you picked the last answer before, it carries over, and you can change it at any time. If you picked any other answer, we will ask you again, because none of the new answers says the same thing.$pub$,
      $ref$s3-prep-campaign-finance/TRAIL.md (T29-T33), ladder/test-V3-17-1, test-V3-17-2, records-V3-17, records-V3-18, stage5/review26, stage5/place, stage4-r5/$ref$,
      '{"1": "invalidated", "2": "invalidated", "3": "invalidated", "4": "invalidated", "5": 5}'::jsonb
    );

    -- guidance is not a propose parameter: set it on the draft row BEFORE approving.
    UPDATE inform.compass_topic_revisions SET guidance = v_guidance
     WHERE id = v_new AND status = 'draft';
    IF NOT FOUND THEN RAISE EXCEPTION 'CA_0860: could not set guidance on draft revision %', v_new; END IF;

    PERFORM inform.admin_approve_topic_revision(v_new, v_actor);  -- approve, NOT publish (park)
    RAISE NOTICE 'CA_0860: proposed + approved (parked) substantive revision %', v_new;
  END IF;

  PERFORM inform.admin_season_pin_revision(v_draft, v_topic, v_new, v_actor);
  RAISE NOTICE 'CA_0860: draft season pinned to revision %', v_new;
END $$;

-- ── 2. Post-verify gate ──────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_topic CONSTANT uuid := '92730f69-ae57-401c-8ad1-2d07834a895d';
  v_openS CONSTANT uuid := '86d893a1-c1a2-4bbf-b4e5-69ec43221194';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_prev  CONSTANT uuid := 'ae53ba29-79eb-420f-aac6-ec99f8031ec6';
  v_openPin CONSTANT uuid := 'ae53ba29-79eb-420f-aac6-ec99f8031ec6';
  v_rungs CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Let only individuals give to campaigns.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Ban only some donors from giving to campaigns, such as corporations.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Set or lower limits on how much donors can give to campaigns.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Raise or loosen limits on how much donors can give to campaigns.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Let anyone give any amount.$r5$)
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
  WHERE r.topic_id = v_topic AND r.id <> 'ae53ba29-79eb-420f-aac6-ec99f8031ec6' AND r.revision = 5
    AND (SELECT count(*) FROM inform.compass_stance_revisions s
          JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
         WHERE s.topic_revision_id = r.id) = 5
  ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0860 verify: new revision not found (rung text mismatch?)'; END IF;
  IF v_num <> 5 THEN RAISE EXCEPTION 'CA_0860 verify: revision number is % (expected 5)', v_num; END IF;
  IF v_ver <> 3 THEN RAISE EXCEPTION 'CA_0860 verify: version is % (expected 3)', v_ver; END IF;
  IF v_stat <> 'approved' THEN RAISE EXCEPTION 'CA_0860 verify: status is % (expected approved — must NOT be published)', v_stat; END IF;
  IF v_curr THEN RAISE EXCEPTION 'CA_0860 verify: new revision is is_current (the open season would drift)'; END IF;
  IF v_title <> $t$Campaign Finance Reform$t$ OR v_short <> $st$Campaign Finance$st$ THEN
    RAISE EXCEPTION 'CA_0860 verify: title/short title are "%" / "%"', v_title, v_short;
  END IF;
  IF v_q <> $q$What should the rules be for giving money to political campaigns?$q$ THEN RAISE EXCEPTION 'CA_0860 verify: question text is "%"', v_q; END IF;
  IF v_g IS DISTINCT FROM $g$This is about money given to a campaign. It is not about what super PACs and other outside groups spend on their own.$g$ THEN
    RAISE EXCEPTION 'CA_0860 verify: guidance is "%" (the previous line was inherited?)', v_g;
  END IF;
  IF v_rat NOT LIKE 'L1 poles: %' THEN RAISE EXCEPTION 'CA_0860 verify: rationale does not start with the L1 poles line'; END IF;
  IF v_map <> '{"1": "invalidated", "2": "invalidated", "3": "invalidated", "4": "invalidated", "5": 5}'::jsonb THEN RAISE EXCEPTION 'CA_0860 verify: rung map is %', v_map; END IF;
  SELECT count(*) INTO v_n FROM inform.compass_stance_revisions WHERE topic_revision_id = v_new;
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0860 verify: new revision has % rungs (expected 5)', v_n; END IF;

  -- The previous revision is still the current published one (the open season is unaffected).
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                  WHERE id = v_prev AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0860 verify: ae53ba29-79eb-420f-aac6-ec99f8031ec6 is no longer current/published';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions WHERE id = 'e3dfddcf-15d3-4220-9f8a-41fdc4f91dcd' AND status = 'rejected') THEN
    RAISE EXCEPTION 'CA_0860 verify: revision 4 is not rejected';
  END IF;
  -- The open season's pin is unchanged (ae53ba29-79eb-420f-aac6-ec99f8031ec6); the draft season pins the new one.
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_openS AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_openPin THEN RAISE EXCEPTION 'CA_0860 verify: open-season pin is % (expected ae53ba29-79eb-420f-aac6-ec99f8031ec6, unchanged)', v_pin; END IF;
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_draft AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_new THEN RAISE EXCEPTION 'CA_0860 verify: draft-season pin is % (expected %)', v_pin, v_new; END IF;

  -- Season sizes unchanged: a re-pin, not an add. RE-READ these counts before the dry run and before
  -- applying: another season migration may have run since 2026-12-30.
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_openS;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0860 verify: open season holds % questions (expected 60)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_draft;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0860 verify: draft season holds % questions (expected 60)', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons WHERE id = v_draft AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0860 verify: the target season is no longer a draft';
  END IF;

  -- No answers written into the draft season by this migration.
  SELECT count(*) INTO v_n FROM inform.politician_answers WHERE topic_id = v_topic AND season_id = v_draft;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0860 verify: % draft-season politician answers on this topic (expected 0)', v_n; END IF;

  -- What opening the draft season will do to voter answers (report only; the open season is not touched).
  -- Counts ANSWER ROWS of compass_responses (not deleted), not voters: take the expected figure from the
  -- 'voter_answer_rows' lines of templates/stage4-facts.sql, never from compass_answer_dispositions.
  SELECT string_agg(d || ' x' || c, ', ') INTO v_disp FROM (
    SELECT inform.compass_answer_disposition(r.answered_revision_id, v_new, r.value) AS d, count(*) AS c
      FROM inform.compass_responses r
     WHERE r.topic_id = v_topic AND r.deleted_at IS NULL
     GROUP BY 1) z;
  RAISE NOTICE 'CA_0860: voter answers against the new revision at season open: % (expected, as answer rows: 8 rows, all invalidated: 4 given on revision 1 (values 1, 2, 2, 3) and 4 on revision 3 (values 1, 1, 2, 3.5))', coalesce(v_disp, 'none');

  RAISE NOTICE 'CA_0860 post-verify OK: revision % approved/parked (v3, is_current=false), draft season -> new, open season -> previous.', v_new;
END $$;

COMMIT;
