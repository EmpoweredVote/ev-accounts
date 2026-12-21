-- CA_0757_ranked_choice_voting_s3_revision.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-21.
-- Drafted 2026-12-21.
--
-- =============================================================================
-- CA_0757: ranked-choice-voting — Season 3 revision 2, approved and pinned in the DRAFT season
-- =============================================================================
-- Filled from .claude/skills/season-topic-prep/templates/stage4-revision.sql, plus three additions marked
-- "RCV addition": the before-picture (0b), the seat check and the untouched-seasons check (both in 2).
-- Text approved by Chris Andrews on 2026-12-21 (.planning/research/ladder-sheets-2026-12-21/_work/
-- ranked-choice-voting-v3.md, local). Actor 854fbc06-40fc-458d-b523-20ef8e5ad1b2 (Chris Andrews).
--
-- APPLIED: 2026-12-21 on production, on Chris Andrews's go-ahead. Revision 2 = ec87f030-e90b-4466-bc5b-448ddf2d3db5
--   (v2, approved, parked, pinned in the draft Season 3). Season 2 still pins revision 1.
-- Dry run: 2026-12-21, passed on production and rolled back, repeated after the slot was filled in.
-- Apply route: scripts/apply-migration-file.mjs by hand, after Chris's yes. db:apply-public should refuse this file,
-- because its report on voter answers names inform.compass_responses (member data, read only here).
--
-- WHAT THIS DOES
--   1. Proposes revision 2 (change_class substantive, version 1 -> 2). Question:
--        Where, if anywhere, should ranked-choice voting be used? (You rank the candidates. If your top choice can't win, your vote moves to your next choice.)
--      Rungs:
--        1  Use ranked-choice voting in all elections.
--        2  Use ranked-choice voting in some elections, such as primaries or city races.
--        3  Let each community decide for itself whether to use ranked-choice voting.
--        4  Don't use ranked-choice voting, or end it if it's already in use.
--        5  Ban ranked-choice voting by law.
--      Rung map (key = the OLD rung of revision 1): {"1": "invalidated", "2": "invalidated", "3": 3, "4": 4, "5": 5}
--      Title, short title and guidance are unchanged.
--   2. Approves it and PARKS it (approved, NOT published; is_current stays on revision 1).
--   3. Pins it in the draft Season 3. The pin is inert until that season opens; admin_open_season publishes it.
--   Writes nothing to politician_answers, politician_context or compass_responses.
--
-- VALUES THIS OVERWRITES
--   inform.season_questions, Season 3 (draft), this topic: topic_revision_id was
--   100cdf38-0794-4267-b711-934438f05853 (revision 1). Nothing else is overwritten: revision 1 stays as a row.
--   Revision 1, for the record. Question: How should votes be cast and counted in elections?
--        1  Replace winner-take-all elections with proportional ranked-choice voting — ranked ballots fill several
--           seats at once, so seats reflect how everyone voted.
--        2  Adopt ranked-choice voting for single-winner offices: voters rank candidates, and if a top choice can't
--           win, the vote shifts to the next choice until someone has a majority.
--        3  Allow ranked-choice voting where communities choose it, while keeping single-choice voting as the standard.
--        4  Keep single-choice voting and oppose adopting ranked-choice voting, but stop short of banning it.
--        5  Ban ranked-choice voting by law.
--   To undo before Season 3 opens (and before Season 3 rows exist): admin_season_pin_revision back to revision 1,
--   then admin_reject_topic_revision on the new one.
--
-- SEATS (read 2026-12-21): Season 2 holds 75 people, 74 on rung 5 and 1 on rung 2; Season 3 holds none.
--   This file moves nobody. At the LAST step before Season 3 opens,
--     SELECT inform.repoint_season_answers('7b3a066c-815d-43b2-a6a0-6a3029778075', '81ff12e2-0e4f-44b3-a936-2f154f7d9ab5');
--   writes one Season 3 row per person from the rung map: 74 on rung 5 (with their old explanation copied), and 1
--   blank (value 0, no explanation). A Season 3 row that already exists is left alone. The season CANNOT open
--   without those rows: admin_publish_topic_revision raises REPOINTING_INCOMPLETE and the whole open rolls back.
--   🔴 The 74 copied explanations quote the OLD rung 4 ("stops short of banning it"). Write the Season 3
--   explanations BEFORE that step, or they are shown beside a ladder that no longer says it.
-- VOTER ANSWERS (rows, read 2026-12-21): 2 on rung 1, 1 on rung 2, 1 on rung 3, 1 on rung 5. When Season 3 opens:
--   invalidated x3, reworded x2. "invalidated" is hidden and asked again; "reworded" is kept, with a prompt to check.
--
-- 🔴 Do not push `--season draft` research for this topic before this is applied: the precondition refuses.
-- The rungs can still change while Season 3 is a draft: a later file rejects this revision, pins the new one and carries any
--    Season 3 rows (as CA_0336 and CA_0412 did). The system holds one open revision per topic at a time.
-- 🔴 RE-READ before the dry run and before applying: season question counts (60 open, 60 draft)
--    and the seat counts (74 and 1). A stale number fails the gate; it does not write anything wrong.
--
-- Idempotent: a re-run finds revision 2 by number and rung text, skips step 1 and still runs every check.
-- =============================================================================

BEGIN;

-- ── 0. Preconditions ─────────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topics
                 WHERE id = '81ff12e2-0e4f-44b3-a936-2f154f7d9ab5' AND topic_key = 'ranked-choice-voting') THEN
    RAISE EXCEPTION 'CA_0757 precondition: ranked-choice-voting topic id/key mismatch';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0757 precondition: the target season is not a draft (its pins would be frozen)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND status = 'open') THEN
    RAISE EXCEPTION 'CA_0757 precondition: 86d893a1-c1a2-4bbf-b4e5-69ec43221194 is not the open season';
  END IF;
  -- The open season must still pin revision 1 for this topic.
  IF NOT EXISTS (SELECT 1 FROM inform.season_questions
                 WHERE season_id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND topic_id = '81ff12e2-0e4f-44b3-a936-2f154f7d9ab5'
                   AND topic_revision_id = '100cdf38-0794-4267-b711-934438f05853') THEN
    RAISE EXCEPTION 'CA_0757 precondition: the open season does not pin 100cdf38-0794-4267-b711-934438f05853 for this topic';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = '100cdf38-0794-4267-b711-934438f05853' AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0757 precondition: 100cdf38-0794-4267-b711-934438f05853 is not the current published revision';
  END IF;
  -- A draft-season answer on this topic carries the previous revision in its pin key; re-pinning
  -- under it would strand the row. There must be none.
  IF EXISTS (SELECT 1 FROM inform.politician_answers
              WHERE topic_id = '81ff12e2-0e4f-44b3-a936-2f154f7d9ab5' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075') THEN
    RAISE EXCEPTION 'CA_0757 precondition: the draft season already holds politician answers for this topic';
  END IF;
END $$;

-- ── 0b. RCV addition: a before-picture of everything this file must not change ──────────────────
CREATE TEMP TABLE IF NOT EXISTS rcv_before ON COMMIT DROP AS
SELECT
  (SELECT md5(coalesce(string_agg(a::text, '|' ORDER BY a.season_id, a.politician_id), ''))
     FROM inform.politician_answers a WHERE a.topic_id = '81ff12e2-0e4f-44b3-a936-2f154f7d9ab5') AS answers,
  (SELECT md5(coalesce(string_agg(c::text, '|' ORDER BY c.season_id, c.politician_id), ''))
     FROM inform.politician_context c WHERE c.topic_id = '81ff12e2-0e4f-44b3-a936-2f154f7d9ab5') AS context,
  (SELECT md5(coalesce(string_agg(r::text, '|' ORDER BY r::text), ''))
     FROM inform.compass_responses r WHERE r.topic_id = '81ff12e2-0e4f-44b3-a936-2f154f7d9ab5') AS voters,
  (SELECT md5(tr::text) FROM inform.compass_topic_revisions tr WHERE tr.id = '100cdf38-0794-4267-b711-934438f05853') AS old_revision,
  (SELECT md5(string_agg(s::text, '|' ORDER BY s.value))
     FROM inform.compass_stance_revisions s WHERE s.topic_revision_id = '100cdf38-0794-4267-b711-934438f05853') AS old_rungs,
  (SELECT md5(string_agg(q::text, '|' ORDER BY q.season_id, q.topic_id))
     FROM inform.season_questions q
    WHERE NOT (q.season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND q.topic_id = '81ff12e2-0e4f-44b3-a936-2f154f7d9ab5')) AS other_pins;

-- ── 1. Lifecycle: propose → set guidance → approve (park) → pin in the draft season ─────────────
DO $$
DECLARE
  v_actor    CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_key      CONSTANT text := 'ranked-choice-voting';
  v_topic    CONSTANT uuid := '81ff12e2-0e4f-44b3-a936-2f154f7d9ab5';
  v_draft    CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_guidance CONSTANT text := $g$Whether changing how votes are counted improves representation, or complicates it.$g$;
  v_rungs    CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Use ranked-choice voting in all elections.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Use ranked-choice voting in some elections, such as primaries or city races.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Let each community decide for itself whether to use ranked-choice voting.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Don't use ranked-choice voting, or end it if it's already in use.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Ban ranked-choice voting by law.$r5$)
  );
  v_open     uuid;
  v_new      uuid;
BEGIN
  -- The new revision is the approved/published revision 2 whose five rungs match these texts
  -- exactly. Requiring the number stops an older revision that happens to share the rung texts from
  -- being taken for it.
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.id <> '100cdf38-0794-4267-b711-934438f05853' AND r.revision = 2
     AND r.status IN ('approved','published')
     AND (SELECT count(*) FROM inform.compass_stance_revisions s
           JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
          WHERE s.topic_revision_id = r.id) = 5
   ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NOT NULL THEN
    RAISE NOTICE 'CA_0757: approved revision already present (%) — skipping propose/approve.', v_new;
  ELSE
    SELECT id INTO v_open FROM inform.compass_topic_revisions
     WHERE topic_id = v_topic AND status IN ('draft','approved');
    IF v_open IS NOT NULL THEN
      RAISE EXCEPTION 'CA_0757: topic already has an open revision % — resolve it first', v_open;
    END IF;

    v_new := inform.admin_propose_topic_revision(
      v_key, v_actor, 'substantive',
      $t$Ranked-Choice Voting and Electoral Method$t$, $st$Ranked-Choice Voting$st$,
      $q$Where, if anywhere, should ranked-choice voting be used? (You rank the candidates. If your top choice can't win, your vote moves to your next choice.)$q$,
      v_rungs,
      $rat$L1 poles: use it everywhere = "Ranked-choice voting in every election"; forbid it = "Ranked-choice voting forbidden by law".
Axis: how far ranked-choice voting may reach. Rungs: all elections (1), some elections (2), each community decides (3), not used or ended (4), banned by law (5).
Season 3 rewrite of revision 1 (Season 2). Question, rungs and coder notes approved by Chris Andrews on 2026-12-21 (version 3 of the text).
Why: revision 1 split rungs 1 and 2 by voting system (proportional, several winners; or single-winner), which a citizen could not tell apart and which the question did not explain. Its rung 4 said "stop short of banning it": an absence no record states (rules L5 and T6; cross-cutting ruling C1). Its rung 3 joined two clauses with "while" (L6). The question's word "cast" invited answers about mail ballots and voter ID.
Rung map from revision 1. 1 and 2 are invalidated: the old rungs name a voting system and the new ones name which elections, so an old answer does not say which new rung it means. 3 to 3: letting communities choose. 4 to 4: opposing its use; the new rung also takes a repeal and no longer needs a statement about bans. 5 to 5: the same sentence, word for word.
Change class: substantive. Rungs 1, 2 and 4 are material changes.
Seats (T5), read 2026-12-21: Season 2 holds 75 people, 74 on rung 5 and 1 on rung 2. The 74 stay on rung 5. All 74 rest on a Yes vote on one single-subject state law that bans it, and the check of 2026-12-21 read every row against the new wording. The 1 on rung 2 becomes unplaced: the only quote is general support that does not say which elections. This revision writes no politician row; inform.repoint_season_answers writes the Season 3 rows before the season opens. Voter answers: 5 rows; 3 (rungs 1 and 2) are asked again, 2 (rungs 3 and 5) are kept and the voter is asked to check them.
Checks: independent check of version 2 (28 real records, all 75 seated rows, 8 written voter opinions); its fixes are in this text. NOT run for this topic: the Stage 1 to 3 test set (T1, T3), the adversarial check and the three-voter placement test (T7).
Expert review is owed: the 74 seated rows that rest on a bill are not yet queued; disputes ruled: 0.$rat$,
      $pub$This question now asks where, if anywhere, ranked-choice voting should be used. The old question asked how votes should be cast and counted, and its first two options described two kinds of ranked-choice voting that were hard to tell apart. The options now run from using it in all elections, to using it in some elections, to letting each community decide, to not using it, to banning it by law. If you chose option 1 or 2 before, we will ask you again, because your old answer did not say which elections you meant. If you chose option 3, 4 or 5, your answer is kept; please check that it still describes your view.$pub$,
      $ref$~/Documents/GitHub/.planning/research/ladder-sheets-2026-12-21/ (local): _work/ranked-choice-voting-v3.md (approved text), _work/checks/ranked-choice-voting-v2.md (independent check), 00-cross-cutting.md (C1-C6)$ref$,
      '{"1": "invalidated", "2": "invalidated", "3": 3, "4": 4, "5": 5}'::jsonb
    );

    -- guidance is not a propose parameter: set it on the draft row BEFORE approving.
    UPDATE inform.compass_topic_revisions SET guidance = v_guidance
     WHERE id = v_new AND status = 'draft';
    IF NOT FOUND THEN RAISE EXCEPTION 'CA_0757: could not set guidance on draft revision %', v_new; END IF;

    PERFORM inform.admin_approve_topic_revision(v_new, v_actor);  -- approve, NOT publish (park)
    RAISE NOTICE 'CA_0757: proposed + approved (parked) substantive revision %', v_new;
  END IF;

  PERFORM inform.admin_season_pin_revision(v_draft, v_topic, v_new, v_actor);
  RAISE NOTICE 'CA_0757: draft season pinned to revision %', v_new;
END $$;

-- ── 2. Post-verify gate ──────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_topic CONSTANT uuid := '81ff12e2-0e4f-44b3-a936-2f154f7d9ab5';
  v_openS CONSTANT uuid := '86d893a1-c1a2-4bbf-b4e5-69ec43221194';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_prev  CONSTANT uuid := '100cdf38-0794-4267-b711-934438f05853';
  v_openPin CONSTANT uuid := '100cdf38-0794-4267-b711-934438f05853';
  v_rungs CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Use ranked-choice voting in all elections.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Use ranked-choice voting in some elections, such as primaries or city races.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Let each community decide for itself whether to use ranked-choice voting.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Don't use ranked-choice voting, or end it if it's already in use.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Ban ranked-choice voting by law.$r5$)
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
  v_keep  int;
  v_unplaced int;
BEGIN
  SELECT r.id, r.version, r.revision, r.status::text, r.is_current, r.title, r.short_title,
         r.question_text, r.guidance, r.rationale, r.rung_map
    INTO v_new, v_ver, v_num, v_stat, v_curr, v_title, v_short, v_q, v_g, v_rat, v_map
  FROM inform.compass_topic_revisions r
  WHERE r.topic_id = v_topic AND r.id <> '100cdf38-0794-4267-b711-934438f05853' AND r.revision = 2
    AND (SELECT count(*) FROM inform.compass_stance_revisions s
          JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
         WHERE s.topic_revision_id = r.id) = 5
  ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0757 verify: new revision not found (rung text mismatch?)'; END IF;
  IF v_num <> 2 THEN RAISE EXCEPTION 'CA_0757 verify: revision number is % (expected 2)', v_num; END IF;
  IF v_ver <> 2 THEN RAISE EXCEPTION 'CA_0757 verify: version is % (expected 2)', v_ver; END IF;
  IF v_stat <> 'approved' THEN RAISE EXCEPTION 'CA_0757 verify: status is % (expected approved — must NOT be published)', v_stat; END IF;
  IF v_curr THEN RAISE EXCEPTION 'CA_0757 verify: new revision is is_current (the open season would drift)'; END IF;
  IF v_title <> $t$Ranked-Choice Voting and Electoral Method$t$ OR v_short <> $st$Ranked-Choice Voting$st$ THEN
    RAISE EXCEPTION 'CA_0757 verify: title/short title are "%" / "%"', v_title, v_short;
  END IF;
  IF v_q <> $q$Where, if anywhere, should ranked-choice voting be used? (You rank the candidates. If your top choice can't win, your vote moves to your next choice.)$q$ THEN RAISE EXCEPTION 'CA_0757 verify: question text is "%"', v_q; END IF;
  IF v_g IS DISTINCT FROM $g$Whether changing how votes are counted improves representation, or complicates it.$g$ THEN
    RAISE EXCEPTION 'CA_0757 verify: guidance is "%" (the previous line was inherited?)', v_g;
  END IF;
  IF v_rat NOT LIKE 'L1 poles: %' THEN RAISE EXCEPTION 'CA_0757 verify: rationale does not start with the L1 poles line'; END IF;
  IF v_map <> '{"1": "invalidated", "2": "invalidated", "3": 3, "4": 4, "5": 5}'::jsonb THEN RAISE EXCEPTION 'CA_0757 verify: rung map is %', v_map; END IF;
  SELECT count(*) INTO v_n FROM inform.compass_stance_revisions WHERE topic_revision_id = v_new;
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0757 verify: new revision has % rungs (expected 5)', v_n; END IF;

  -- The previous revision is still the current published one (the open season is unaffected).
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                  WHERE id = v_prev AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0757 verify: 100cdf38-0794-4267-b711-934438f05853 is no longer current/published';
  END IF;

  -- The open season's pin is unchanged (100cdf38-0794-4267-b711-934438f05853); the draft season pins the new one.
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_openS AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_openPin THEN RAISE EXCEPTION 'CA_0757 verify: open-season pin is % (expected 100cdf38-0794-4267-b711-934438f05853, unchanged)', v_pin; END IF;
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_draft AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_new THEN RAISE EXCEPTION 'CA_0757 verify: draft-season pin is % (expected %)', v_pin, v_new; END IF;

  -- Season sizes unchanged: a re-pin, not an add. RE-READ these counts before the dry run and before
  -- applying: another season migration may have run since 2026-12-21.
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_openS;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0757 verify: open season holds % questions (expected 60)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_draft;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0757 verify: draft season holds % questions (expected 60)', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons WHERE id = v_draft AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0757 verify: the target season is no longer a draft';
  END IF;

  -- No answers written into the draft season by this migration.
  SELECT count(*) INTO v_n FROM inform.politician_answers WHERE topic_id = v_topic AND season_id = v_draft;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0757 verify: % draft-season politician answers on this topic (expected 0)', v_n; END IF;

  -- RCV addition: the seat outcome the rung map gives, worked out from the live rows (nothing is written here).
  -- This is what inform.repoint_season_answers will do before Season 3 opens.
  SELECT count(*) FILTER (WHERE a.value = 5 AND v_map ->> '5' = '5'),
         count(*) FILTER (WHERE a.value <> 0 AND v_map ->> (a.value::int::text) = 'invalidated'),
         count(*)
    INTO v_keep, v_unplaced, v_n
    FROM inform.politician_answers a JOIN inform.seasons s ON s.id = a.season_id
   WHERE a.topic_id = v_topic AND s.status <> 'draft';
  IF v_keep <> 74 OR v_unplaced <> 1 OR v_n <> 75 THEN
    RAISE EXCEPTION 'CA_0757 verify: the rung map keeps % on rung 5 and unplaces %, of % (expected 74, 1, 75)', v_keep, v_unplaced, v_n;
  END IF;

  -- RCV addition: nothing outside the new revision and this topic's draft pin moved.
  IF EXISTS (SELECT 1 FROM rcv_before b WHERE
       b.answers IS DISTINCT FROM (SELECT md5(coalesce(string_agg(a::text, '|' ORDER BY a.season_id, a.politician_id), ''))
                                     FROM inform.politician_answers a WHERE a.topic_id = v_topic)
    OR b.context IS DISTINCT FROM (SELECT md5(coalesce(string_agg(c::text, '|' ORDER BY c.season_id, c.politician_id), ''))
                                     FROM inform.politician_context c WHERE c.topic_id = v_topic)
    OR b.voters IS DISTINCT FROM (SELECT md5(coalesce(string_agg(r::text, '|' ORDER BY r::text), ''))
                                    FROM inform.compass_responses r WHERE r.topic_id = v_topic)
    OR b.old_revision IS DISTINCT FROM (SELECT md5(tr::text) FROM inform.compass_topic_revisions tr WHERE tr.id = v_prev)
    OR b.old_rungs IS DISTINCT FROM (SELECT md5(string_agg(s::text, '|' ORDER BY s.value))
                                       FROM inform.compass_stance_revisions s WHERE s.topic_revision_id = v_prev)
    OR b.other_pins IS DISTINCT FROM (SELECT md5(string_agg(q::text, '|' ORDER BY q.season_id, q.topic_id))
                                        FROM inform.season_questions q
                                       WHERE NOT (q.season_id = v_draft AND q.topic_id = v_topic))) THEN
    RAISE EXCEPTION 'CA_0757 verify: an answer, explanation, voter row, revision 1 or another pin changed';
  END IF;

  -- What opening the draft season will do to voter answers (report only; the open season is not touched).
  -- Counts ANSWER ROWS of compass_responses (not deleted), not voters: take the expected figure from the
  -- 'voter_answer_rows' lines of templates/stage4-facts.sql, never from compass_answer_dispositions.
  SELECT string_agg(d || ' x' || c, ', ') INTO v_disp FROM (
    SELECT inform.compass_answer_disposition(r.answered_revision_id, v_new, r.value) AS d, count(*) AS c
      FROM inform.compass_responses r
     WHERE r.topic_id = v_topic AND r.deleted_at IS NULL
     GROUP BY 1) z;
  RAISE NOTICE 'CA_0757: voter answers against the new revision at season open: % (expected, as answer rows: invalidated x3, reworded x2)', coalesce(v_disp, 'none');

  RAISE NOTICE 'CA_0757 post-verify OK: revision % approved/parked (v2, is_current=false), draft season -> new, open season -> previous.', v_new;
END $$;

COMMIT;
