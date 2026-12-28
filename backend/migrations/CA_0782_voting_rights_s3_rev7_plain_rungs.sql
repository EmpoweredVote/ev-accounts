-- CA_0782_voting_rights_s3_rev7_plain_rungs.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-22.
--
-- APPLIED: 2026-12-22 on production by the voting-rights head, on Chris Andrews's approval of the wording (2026-12-22) and his
--   blanket yes the same day ("you have a blanket yes on decisions ... the only exception is when we are deciding on rung
--   wording changes"). Revision 7 = d430afe7-c289-44e3-a325-9320d46c11e0 (v3, approved, parked, pinned in draft Season 3);
--   revision 6 rejected; 1,534 answer and 1,534 context rows carried; voter answers reworded x8.
-- Dry run: 2026-12-22 on production, once alone and once with the body twice in one transaction (second run skipped every
--   step, 0 rows carried); both rolled back.
--
-- =============================================================================
-- CA_0782: voting-rights: Season 3 revision 7 (question and rungs in plain words), approved and pinned in the
--          DRAFT season; the 1,534 draft-season rows are carried from revision 6
-- =============================================================================
-- Built from CA_0412 (gun-policy, the same job). Wording approved by Chris Andrews 2026-12-22
-- (.planning/research/ladder-sheets-2026-12-21/voting-rights.md, local).
--
-- WHAT THIS DOES
--   0b. Drops the two pin keys, moves the draft pin back to the published revision 3, rejects revision 6 (1ed871b0-fceb-4f8c-ab02-92ea1d6d3e4c).
--   1.  Proposes revision 7: substantive, version 3, identity rung map from revision 3. Question:
--        What proof of identity or citizenship, if any, should people have to show to vote, or to register to vote?
--      Rungs:
--        1  Don't ask voters for proof of who they are. Checking them against the voter list, such as by signature, is enough.
--        2  Don't require photo ID. Accept other proof, such as a utility bill or bank statement.
--        3  Require photo ID to vote. People who have none may be allowed to sign a sworn statement instead.
--        4  Don't count a ballot until the voter shows photo ID or, if voting by mail, gives an ID number.
--        5  Require proof of citizenship to register or vote, such as a passport, birth certificate or government record that shows it.
--      Sets guidance, approves and PARKS it (not published; open Season 2 is untouched).
--   1b. Pins revision 7 in draft Season 3, re-points every draft answer and context row from revision 6 to 7
--       (no value, reasoning or evidence changes) and re-adds the pin keys, which re-checks every row.
--   2.  Post-verify gate.
--
-- VALUES THIS OVERWRITES (draft Season 3, this topic only)
--   season_questions.topic_revision_id, and topic_revision_id on 1,534 politician_answers and 1,534 politician_context
--   rows: was 1ed871b0-fceb-4f8c-ab02-92ea1d6d3e4c (revision 6). Revision 6 stays as a rejected row. Its text:
--        Question: What proof of identity or citizenship should a person have to show to cast a ballot or to register to vote?
--        1  Require no proof of identity to cast a ballot.
--        2  Do not require photo ID to cast a ballot. Accept other proof, such as a utility bill or a bank statement.
--        3  Require photo ID to cast a ballot, with a sworn statement for a voter who has none.
--        4  Require ID before a ballot counts: photo ID at the polls, or an ID number or a copy of an ID with each mail ballot.
--        5  Require a document that proves citizenship, such as a passport, birth certificate or naturalization papers, to register to vote or to cast a ballot.
--
-- 🔴 The carried seats were coded on revision 6. The rungs moved in meaning, so 713 people (rungs 1, 2 and 4) and
--    everyone with a citizenship records-match are re-coded after this, before Season 3 opens. Voters cannot see
--    draft rows (read 2026-12-22: 1 / 149 / 183 / 563 / 326 on rungs 1-5, 312 blank).
-- 🔴 Nobody may write voting-rights draft rows between the count read (1534) and the apply; a changed count stops it.
-- 2 pending review rows still cite revision 6 and must be re-coded before they are approved.
-- Season question counts expected: 60 open, 60 draft (read 2026-12-22).
-- =============================================================================

BEGIN;

-- ── 0. Preconditions ─────────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topics
                 WHERE id = 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2' AND topic_key = 'voting-rights') THEN
    RAISE EXCEPTION 'CA_0782 precondition: voting-rights topic id/key mismatch';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0782 precondition: the target season is not a draft (its pins would be frozen)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND status = 'open') THEN
    RAISE EXCEPTION 'CA_0782 precondition: 86d893a1-c1a2-4bbf-b4e5-69ec43221194 is not the open season';
  END IF;
  -- The open season's pin for this topic. It is usually 2a18c152-67a0-4380-a381-cb8795110a7c, but not when a clarifying
  -- revision was published after the open season locked its pins (the season keeps the older pin and
  -- is served the newer text by version). Fill 2a18c152-67a0-4380-a381-cb8795110a7c from the facts query's 'pin' row.
  IF NOT EXISTS (SELECT 1 FROM inform.season_questions
                 WHERE season_id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND topic_id = 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2'
                   AND topic_revision_id = '2a18c152-67a0-4380-a381-cb8795110a7c') THEN
    RAISE EXCEPTION 'CA_0782 precondition: the open season does not pin 2a18c152-67a0-4380-a381-cb8795110a7c for this topic';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = '2a18c152-67a0-4380-a381-cb8795110a7c' AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0782 precondition: 2a18c152-67a0-4380-a381-cb8795110a7c is not the current published revision';
  END IF;
  -- Revision 7 replaces revision 6 (1ed871b0-fceb-4f8c-ab02-92ea1d6d3e4c, approved and parked by CA_0336, pinned in the draft
  -- season). On a first run it must still be approved and pinned there; on a re-run it is rejected.
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = '1ed871b0-fceb-4f8c-ab02-92ea1d6d3e4c' AND topic_id = 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2'
                   AND status IN ('approved','rejected')) THEN
    RAISE EXCEPTION 'CA_0782 precondition: revision 6 1ed871b0-fceb-4f8c-ab02-92ea1d6d3e4c is missing or not approved/rejected';
  END IF;
  IF EXISTS (SELECT 1 FROM inform.compass_topic_revisions WHERE id = '1ed871b0-fceb-4f8c-ab02-92ea1d6d3e4c' AND status = 'approved')
     AND NOT EXISTS (SELECT 1 FROM inform.season_questions
                      WHERE season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND topic_id = 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2'
                        AND topic_revision_id = '1ed871b0-fceb-4f8c-ab02-92ea1d6d3e4c') THEN
    RAISE EXCEPTION 'CA_0782 precondition: revision 6 is approved but the draft season does not pin it';
  END IF;
  -- The draft-season rows on this topic are CARRIED to the new revision, not refused (RULINGS.md, Stage 4:
  -- "a draft that replaces an approved, unpublished revision"; runner 2026-11-22). The count was read just
  -- before the dry run; other sessions write rows on this topic, so RE-READ it before every run.
  IF (SELECT count(*) FROM inform.politician_answers
       WHERE topic_id = 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075') <> 1534 THEN
    RAISE EXCEPTION 'CA_0782 precondition: expected 1534 draft-season answers on this topic (re-measure; another session may have written rows)';
  END IF;
  IF EXISTS (SELECT 1 FROM inform.politician_answers
              WHERE topic_id = 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075'
                AND topic_revision_id NOT IN ('1ed871b0-fceb-4f8c-ab02-92ea1d6d3e4c')
                AND topic_revision_id NOT IN (SELECT id FROM inform.compass_topic_revisions WHERE topic_id = 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2' AND revision = 7)) THEN
    RAISE EXCEPTION 'CA_0782 precondition: a draft-season answer cites a revision other than 6 or 7';
  END IF;
END $$;

CREATE TEMP TABLE IF NOT EXISTS slot_pre_answers ON COMMIT DROP AS
  SELECT politician_id, value FROM inform.politician_answers
   WHERE topic_id = 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075';

-- Everything this file must not change (added to the CA_0412 pattern): other pins, other seasons' rows, reasoning text.
CREATE TEMP TABLE IF NOT EXISTS vr_before ON COMMIT DROP AS
SELECT
  (SELECT md5(coalesce(string_agg(a::text, '|' ORDER BY a.season_id, a.politician_id), '')) FROM inform.politician_answers a
    WHERE a.topic_id = 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2' AND a.season_id <> '7b3a066c-815d-43b2-a6a0-6a3029778075') AS old_answers,
  (SELECT md5(coalesce(string_agg(c.politician_id::text || coalesce(c.reasoning, ''), '|' ORDER BY c.season_id, c.politician_id), ''))
     FROM inform.politician_context c WHERE c.topic_id = 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2') AS reasoning,
  (SELECT md5(string_agg(q::text, '|' ORDER BY q.season_id, q.topic_id)) FROM inform.season_questions q
    WHERE NOT (q.season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND q.topic_id = 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2')) AS other_pins;

-- ── 0b. Reject revision 6 (approved, pinned, never published) ───────────────────────────────────
-- The pin keys are dropped first: the draft-season rows cite revision 6 until step 1b re-points them.
ALTER TABLE inform.politician_answers DROP CONSTRAINT IF EXISTS politician_answers_pin_fkey;
ALTER TABLE inform.politician_context DROP CONSTRAINT IF EXISTS politician_context_pin_fkey;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM inform.compass_topic_revisions WHERE id = '1ed871b0-fceb-4f8c-ab02-92ea1d6d3e4c' AND status = 'approved') THEN
    PERFORM inform.admin_season_pin_revision('7b3a066c-815d-43b2-a6a0-6a3029778075', 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2', '2a18c152-67a0-4380-a381-cb8795110a7c', '854fbc06-40fc-458d-b523-20ef8e5ad1b2');
    PERFORM inform.admin_reject_topic_revision('1ed871b0-fceb-4f8c-ab02-92ea1d6d3e4c', '854fbc06-40fc-458d-b523-20ef8e5ad1b2',
      $why$Replaced before Season 3 opened by revision 7: question and all five rungs reworded in plain language, approved by Chris Andrews 2026-12-22. Sheet: research/ladder-sheets-2026-12-21/voting-rights.md.$why$);
    RAISE NOTICE 'CA_0782: draft season re-pinned to revision 3 and revision 6 rejected (replaced)';
  ELSE
    RAISE NOTICE 'CA_0782: revision 6 already rejected — skipping';
  END IF;
END $$;

-- ── 1. Lifecycle: propose → set guidance → approve (park) → pin in the draft season ─────────────
DO $$
DECLARE
  v_actor    CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_key      CONSTANT text := 'voting-rights';
  v_topic    CONSTANT uuid := 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2';
  v_draft    CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_guidance CONSTANT text := $g$Options 1 to 4 are about showing who you are when you vote, in person or by mail. Option 5 is about proving you are a citizen, usually when you register: choose it if you want that, whatever you want at the ballot. People registering already swear they are citizens, and give a driver's license or Social Security number if they have one. The trade-off: ineligible votes cast, or eligible voters turned away.$g$;
  v_rungs    CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Don't ask voters for proof of who they are. Checking them against the voter list, such as by signature, is enough.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Don't require photo ID. Accept other proof, such as a utility bill or bank statement.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Require photo ID to vote. People who have none may be allowed to sign a sworn statement instead.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Don't count a ballot until the voter shows photo ID or, if voting by mail, gives an ID number.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Require proof of citizenship to register or vote, such as a passport, birth certificate or government record that shows it.$r5$)
  );
  v_open     uuid;
  v_new      uuid;
BEGIN
  -- The new revision is the approved/published revision 7 whose five rungs match these texts
  -- exactly. Requiring the number stops an older revision that happens to share the rung texts from
  -- being taken for it.
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.id <> '2a18c152-67a0-4380-a381-cb8795110a7c' AND r.revision = 7
     AND r.status IN ('approved','published')
     AND (SELECT count(*) FROM inform.compass_stance_revisions s
           JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
          WHERE s.topic_revision_id = r.id) = 5
   ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NOT NULL THEN
    RAISE NOTICE 'CA_0782: approved revision already present (%) — skipping propose/approve.', v_new;
  ELSE
    SELECT id INTO v_open FROM inform.compass_topic_revisions
     WHERE topic_id = v_topic AND status IN ('draft','approved');
    IF v_open IS NOT NULL THEN
      RAISE EXCEPTION 'CA_0782: topic already has an open revision % — resolve it first', v_open;
    END IF;

    v_new := inform.admin_propose_topic_revision(
      v_key, v_actor, 'substantive',
      $t$Voting Rights and Electoral Integrity$t$, $st$Voting Rights$st$,
      $q$What proof of identity or citizenship, if any, should people have to show to vote, or to register to vote?$q$,
      v_rungs,
      $rat$L1 poles: 1 = "No proof of identity is asked of a voter; a check against the voter list is enough"; 5 = "Proof of citizenship is required to register or vote".
Axis: how much proof a person must give before their vote counts: proof of who they are when voting, then proof of citizenship.
Season 3 rewrite of revision 3 (Season 2). It replaces revision 6 (approved 2026-10-29 by CA_0336, pinned in the draft season, never published). Question and rungs approved by Chris Andrews on 2026-12-22.
What changed in meaning against revision 6. Rung 1 names a check against the voter list. Rung 3 now also holds a plain "require photo ID" that says nothing about a voter who has none. Rung 4 needs a stated hold: the ballot does not count until ID is shown or, by mail, an ID number is given; silence is no longer read as a hold (this retires the 2026-10-27 reading H-P1 / W3-R9). Rung 5 now also counts a government record that shows citizenship, when it is required of every registrant or voter.
Written exception to rule L2 (one question per ladder), approved 2026-12-22 for Season 3: rungs 1 to 4 ask who the voter is and rung 5 asks whether the voter is a citizen. A person can want both 1 and 5; such a voter must pick 5. Reason: the two agreed for 400 of 403 federal members with both records and for all 23 state legislators with both.
Rung map from revision 3: identity.
Change class: substantive. All five rungs are material changes against revision 6.
Seats (T5), read 2026-12-22: draft Season 3 holds 1,534 people: 1 / 149 / 183 / 563 / 326 on rungs 1 to 5, and 312 blank. This migration carries them unchanged; it is not a claim that they fit the new words. Owed before Season 3 opens: recheck everyone on rungs 1, 2 and 4 (713 people), and anyone on rungs 1 to 4, or blank, with a record that checks citizenship against government records.
Checks: two independent checks of the sheet and six written citizen opinions. NOT run on this wording: the frozen test set (T1, T3), the adversarial check and the three-voter placement test (T7).
Expert review is owed, as for revision 6.$rat$,
      $pub$This question still asks what proof people should have to show to vote or to register. The options are now in plainer words. Option 1 says that checking a voter against the voter list is enough. Option 3 is for anyone who wants photo ID required. Option 4 goes one step further: a ballot does not count until the voter shows photo ID or, by mail, gives an ID number. Option 5 now also counts a government record that shows citizenship, not only papers the voter brings. If you answered before, your answer is kept; please check that it still describes your view.$pub$,
      $ref$~/Documents/GitHub/.planning/research/ (local): ladder-sheets-2026-12-21/voting-rights.md (approved text, checks), s3-prep-voting-rights/TRAIL.md, s3-prep-voting-rights/stage4-2026-12-22/$ref$,
      '{"1": 1, "2": 2, "3": 3, "4": 4, "5": 5}'::jsonb
    );

    -- guidance is not a propose parameter: set it on the draft row BEFORE approving.
    UPDATE inform.compass_topic_revisions SET guidance = v_guidance
     WHERE id = v_new AND status = 'draft';
    IF NOT FOUND THEN RAISE EXCEPTION 'CA_0782: could not set guidance on draft revision %', v_new; END IF;

    PERFORM inform.admin_approve_topic_revision(v_new, v_actor);  -- approve, NOT publish (park)
    RAISE NOTICE 'CA_0782: proposed + approved (parked) substantive revision %', v_new;
  END IF;

END $$;

-- ── 1b. Pin the new revision and carry the draft-season rows to it ───────────────────────────────
DO $$
DECLARE
  v_actor CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_topic CONSTANT uuid := 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_rev6  CONSTANT uuid := '1ed871b0-fceb-4f8c-ab02-92ea1d6d3e4c';
  v_new   uuid;
  v_a     int;
  v_c     int;
BEGIN
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.revision = 7 AND r.status = 'approved';
  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0782 carry: approved revision 7 not found'; END IF;
  PERFORM inform.admin_season_pin_revision(v_draft, v_topic, v_new, v_actor);
  UPDATE inform.politician_answers SET topic_revision_id = v_new
   WHERE topic_id = v_topic AND season_id = v_draft AND topic_revision_id = v_rev6;
  GET DIAGNOSTICS v_a = ROW_COUNT;
  UPDATE inform.politician_context SET topic_revision_id = v_new
   WHERE topic_id = v_topic AND season_id = v_draft AND topic_revision_id = v_rev6;
  GET DIAGNOSTICS v_c = ROW_COUNT;
  RAISE NOTICE 'CA_0782: draft season pinned to revision %; carried % answer and % context row(s)', v_new, v_a, v_c;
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
  v_topic CONSTANT uuid := 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2';
  v_openS CONSTANT uuid := '86d893a1-c1a2-4bbf-b4e5-69ec43221194';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_prev  CONSTANT uuid := '2a18c152-67a0-4380-a381-cb8795110a7c';
  v_openPin CONSTANT uuid := '2a18c152-67a0-4380-a381-cb8795110a7c';
  v_rungs CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Don't ask voters for proof of who they are. Checking them against the voter list, such as by signature, is enough.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Don't require photo ID. Accept other proof, such as a utility bill or bank statement.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Require photo ID to vote. People who have none may be allowed to sign a sworn statement instead.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Don't count a ballot until the voter shows photo ID or, if voting by mail, gives an ID number.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Require proof of citizenship to register or vote, such as a passport, birth certificate or government record that shows it.$r5$)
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
  WHERE r.topic_id = v_topic AND r.id <> '2a18c152-67a0-4380-a381-cb8795110a7c' AND r.revision = 7
    AND (SELECT count(*) FROM inform.compass_stance_revisions s
          JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
         WHERE s.topic_revision_id = r.id) = 5
  ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0782 verify: new revision not found (rung text mismatch?)'; END IF;
  IF v_num <> 7 THEN RAISE EXCEPTION 'CA_0782 verify: revision number is % (expected 7)', v_num; END IF;
  IF v_ver <> 3 THEN RAISE EXCEPTION 'CA_0782 verify: version is % (expected 3)', v_ver; END IF;
  IF v_stat <> 'approved' THEN RAISE EXCEPTION 'CA_0782 verify: status is % (expected approved — must NOT be published)', v_stat; END IF;
  IF v_curr THEN RAISE EXCEPTION 'CA_0782 verify: new revision is is_current (the open season would drift)'; END IF;
  IF v_title <> $t$Voting Rights and Electoral Integrity$t$ OR v_short <> $st$Voting Rights$st$ THEN
    RAISE EXCEPTION 'CA_0782 verify: title/short title are "%" / "%"', v_title, v_short;
  END IF;
  IF v_q <> $q$What proof of identity or citizenship, if any, should people have to show to vote, or to register to vote?$q$ THEN RAISE EXCEPTION 'CA_0782 verify: question text is "%"', v_q; END IF;
  IF v_g IS DISTINCT FROM $g$Options 1 to 4 are about showing who you are when you vote, in person or by mail. Option 5 is about proving you are a citizen, usually when you register: choose it if you want that, whatever you want at the ballot. People registering already swear they are citizens, and give a driver's license or Social Security number if they have one. The trade-off: ineligible votes cast, or eligible voters turned away.$g$ THEN
    RAISE EXCEPTION 'CA_0782 verify: guidance is "%" (the previous line was inherited?)', v_g;
  END IF;
  IF v_rat NOT LIKE 'L1 poles: %' THEN RAISE EXCEPTION 'CA_0782 verify: rationale does not start with the L1 poles line'; END IF;
  IF v_map <> '{"1": 1, "2": 2, "3": 3, "4": 4, "5": 5}'::jsonb THEN RAISE EXCEPTION 'CA_0782 verify: rung map is %', v_map; END IF;
  SELECT count(*) INTO v_n FROM inform.compass_stance_revisions WHERE topic_revision_id = v_new;
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0782 verify: new revision has % rungs (expected 5)', v_n; END IF;

  -- The previous revision is still the current published one (the open season is unaffected).
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                  WHERE id = v_prev AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0782 verify: 2a18c152-67a0-4380-a381-cb8795110a7c is no longer current/published';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions WHERE id = '1ed871b0-fceb-4f8c-ab02-92ea1d6d3e4c' AND status = 'rejected') THEN
    RAISE EXCEPTION 'CA_0782 verify: revision 6 1ed871b0-fceb-4f8c-ab02-92ea1d6d3e4c is not rejected';
  END IF;
  -- The open season's pin is unchanged (2a18c152-67a0-4380-a381-cb8795110a7c); the draft season pins the new one.
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_openS AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_openPin THEN RAISE EXCEPTION 'CA_0782 verify: open-season pin is % (expected 2a18c152-67a0-4380-a381-cb8795110a7c, unchanged)', v_pin; END IF;
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_draft AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_new THEN RAISE EXCEPTION 'CA_0782 verify: draft-season pin is % (expected %)', v_pin, v_new; END IF;

  -- Season sizes unchanged: a re-pin, not an add. RE-READ these counts before the dry run and before
  -- applying: another season migration may have run since 2026-12-22.
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_openS;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0782 verify: open season holds % questions (expected 60)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_draft;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0782 verify: draft season holds % questions (expected 60)', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons WHERE id = v_draft AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0782 verify: the target season is no longer a draft';
  END IF;

  -- The draft-season rows were carried, unchanged, to the new revision.
  SELECT count(*) INTO v_n FROM inform.politician_answers
   WHERE topic_id = v_topic AND season_id = v_draft AND topic_revision_id = v_new;
  IF v_n <> 1534 THEN RAISE EXCEPTION 'CA_0782 verify: % draft-season answers cite the new revision (expected 1534)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.politician_context
   WHERE topic_id = v_topic AND season_id = v_draft AND topic_revision_id <> v_new;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0782 verify: % draft-season context rows do not cite the new revision', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.politician_answers a
   WHERE a.topic_id = v_topic AND a.season_id = v_draft
     AND NOT EXISTS (SELECT 1 FROM slot_pre_answers p WHERE p.politician_id = a.politician_id AND p.value = a.value);
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0782 verify: % carried answer(s) changed value or person', v_n; END IF;
  IF (SELECT count(*) FROM pg_constraint
       WHERE conname IN ('politician_answers_pin_fkey','politician_context_pin_fkey')) <> 2 THEN
    RAISE EXCEPTION 'CA_0782 verify: a pin key is missing after the carry';
  END IF;

  IF EXISTS (SELECT 1 FROM vr_before b WHERE
       b.old_answers IS DISTINCT FROM (SELECT md5(coalesce(string_agg(a::text, '|' ORDER BY a.season_id, a.politician_id), ''))
            FROM inform.politician_answers a WHERE a.topic_id = v_topic AND a.season_id <> v_draft)
    OR b.reasoning IS DISTINCT FROM (SELECT md5(coalesce(string_agg(c.politician_id::text || coalesce(c.reasoning, ''), '|' ORDER BY c.season_id, c.politician_id), ''))
            FROM inform.politician_context c WHERE c.topic_id = v_topic)
    OR b.other_pins IS DISTINCT FROM (SELECT md5(string_agg(q::text, '|' ORDER BY q.season_id, q.topic_id)) FROM inform.season_questions q
            WHERE NOT (q.season_id = v_draft AND q.topic_id = v_topic))) THEN
    RAISE EXCEPTION 'CA_0782 verify: another season''s answer, an explanation or another pin changed';
  END IF;

  -- What opening the draft season will do to voter answers (report only; the open season is not touched).
  -- Counts ANSWER ROWS of compass_responses (not deleted), not voters: take the expected figure from the
  -- 'voter_answer_rows' lines of templates/stage4-facts.sql, never from compass_answer_dispositions.
  SELECT string_agg(d || ' x' || c, ', ') INTO v_disp FROM (
    SELECT inform.compass_answer_disposition(r.answered_revision_id, v_new, r.value) AS d, count(*) AS c
      FROM inform.compass_responses r
     WHERE r.topic_id = v_topic AND r.deleted_at IS NULL
     GROUP BY 1) z;
  RAISE NOTICE 'CA_0782: voter answers against the new revision at season open: % (expected, as answer rows: 8 rows: 4 given on revision 1, 4 on revision 3; exact labels read from the dry run)', coalesce(v_disp, 'none');

  RAISE NOTICE 'CA_0782 post-verify OK: revision % approved/parked (v3, is_current=false), draft season -> new, open season -> previous.', v_new;
END $$;

COMMIT;
