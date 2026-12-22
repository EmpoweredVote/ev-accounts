-- CA_0774_library_books_s3_rev3_revision.sql
-- Author: Chris Andrews (CA_ namespace).
-- APPLIED 2026-12-22 on production after Chris Andrews' yes ("approve"): revision 3 = 8fe4818a-297d-4ccd-8dea-b701f426566a. Trial run 2026-12-22 (body twice, rolled back): all checks passed.
--
-- =============================================================================
-- CA_0774: education-library-books: Season 3 revision 3, approved and pinned in the DRAFT season.
-- =============================================================================
-- WHAT THIS DOES
--   0b. Withdraws the 33 draft-season placements written on revision 2, with their explanations and evidence rows,
--       and rejects revision 2 (approved by CA_0310, never published). Voters never saw them. All 33 change rung
--       under revision 3 and quote the old rungs, so Stage 5 writes them again (Chris Andrews, 2026-12-22).
--   1.  Proposes, approves and PARKS revision 3 (not published) and pins it in the draft season.
--   2.  Checks the result. The open season is untouched.
-- @context-decision: deleted — each explanation quotes a rung that no longer exists; Stage 5 writes new ones.
-- Before the dry run and the apply, re-read: 60 and 60 season questions; 33 answers, 33 explanations, 82 evidence rows.
-- Re-run safe: a second run finds revision 2 rejected and revision 3 present, and withdraws nothing.
--
-- OLD VALUES (politician_id = rung on revision 2). Full copies of all 33 answers, 33 explanations and 82 evidence
-- rows: s3-prep-education-library-books/stage4/backup.json and backup-ev.json (local).
--   02ff3b3f-11e6-5b11-a0a0-f142a381522d = 3
--   06efded0-0b18-5fd9-a357-b973df8cd372 = 4
--   0d5fb0c4-9234-4cb8-8911-7e8de2467729 = 3
--   1989c671-5762-5ecc-bdc5-f7ffc866fa86 = 3
--   1d211d48-18bd-5691-a9fe-de211be1e44d = 3
--   1e2d6569-3bff-5e81-b7be-e362e2fd7012 = 3
--   27e003b0-543c-505d-b375-2e86119a61e3 = 3
--   2bec572f-1c59-42e0-b3c0-c39f0e804c6a = 3
--   2db78ab9-242e-46cd-ba95-5c504a2c8892 = 4
--   323d5c20-2135-5d88-a441-596ca1f3ee32 = 3
--   4001a833-a971-45ec-a625-cdb206d3c2ed = 4
--   46e0161a-6512-471a-8f75-945f78f721a0 = 4
--   4e0eefb1-6a4f-4004-be8d-432a7131b475 = 3
--   5c0ccd1c-f298-52db-9093-e2ff08ac1249 = 3
--   5c6d7649-d5ff-56a6-b197-7e408513725b = 4
--   5f76110b-eb6c-59b4-8c6a-c97e8722cc05 = 4
--   612392b2-ab46-4287-a2fd-c74ae0961198 = 4
--   643448b9-804f-58d5-9bc8-aa5c3576d3c1 = 4
--   860fd6b9-87fb-5dda-8471-065e3a5957f2 = 4
--   93216d36-4824-4817-823e-a3e0dcbd1f7f = 4
--   98f08e54-df08-43df-ba89-2cabd738d6bb = 4
--   9fb0b1b2-1c29-55cc-94e8-ab918eca2618 = 4
--   a352d492-ecaf-45bd-b352-8c9a2cc9cc18 = 4
--   a510247c-f50f-5a6f-8fd7-fa5c6bdb9d38 = 3
--   b254c419-7168-458e-8a74-8d7e0dfa650d = 3
--   c8a7d3e1-59bb-569d-bdbf-7e1a0f53e1ad = 4
--   d5daa5b6-b5f4-45ba-a471-99d14c779afd = 4
--   d701afd5-c15c-48c4-8f16-54aa142a6769 = 4
--   e389c14c-b83f-4933-a5e6-25b3429fbb62 = 3
--   eb7ef2a7-d0bb-475e-b2de-d96e6931932c = 4
--   f3c4cdf1-724e-43d6-ad59-70573badae75 = 4
--   f608a36d-a1c7-495d-8bc8-f0e011682e67 = 3
--   f920022b-4aa0-47ae-a5ae-c2edf3e17044 = 4
-- =============================================================================

BEGIN;

-- ── 0. Preconditions ─────────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topics
                 WHERE id = '1fcff1e8-c913-4d97-91da-1145952d7c65' AND topic_key = 'education-library-books') THEN
    RAISE EXCEPTION 'CA_0774 precondition: education-library-books topic id/key mismatch';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0774 precondition: the target season is not a draft (its pins would be frozen)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND status = 'open') THEN
    RAISE EXCEPTION 'CA_0774 precondition: 86d893a1-c1a2-4bbf-b4e5-69ec43221194 is not the open season';
  END IF;
  -- The open season's pin for this topic. It is usually f480f827-cb1f-4a2e-83cd-bef8763948b8, but not when a clarifying
  -- revision was published after the open season locked its pins (the season keeps the older pin and
  -- is served the newer text by version). Fill f480f827-cb1f-4a2e-83cd-bef8763948b8 from the facts query's 'pin' row.
  IF NOT EXISTS (SELECT 1 FROM inform.season_questions
                 WHERE season_id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND topic_id = '1fcff1e8-c913-4d97-91da-1145952d7c65'
                   AND topic_revision_id = 'f480f827-cb1f-4a2e-83cd-bef8763948b8') THEN
    RAISE EXCEPTION 'CA_0774 precondition: the open season does not pin f480f827-cb1f-4a2e-83cd-bef8763948b8 for this topic';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = 'f480f827-cb1f-4a2e-83cd-bef8763948b8' AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0774 precondition: f480f827-cb1f-4a2e-83cd-bef8763948b8 is not the current published revision';
  END IF;
  -- First run: revision 2 is approved and pinned, and exactly 33 answers cite it. Re-run: it is rejected.
  IF EXISTS (SELECT 1 FROM inform.compass_topic_revisions WHERE id = '7bb64029-0103-4df8-a4d8-3dcb2938f27f' AND topic_id = '1fcff1e8-c913-4d97-91da-1145952d7c65' AND status = 'approved') THEN
    IF NOT EXISTS (SELECT 1 FROM inform.season_questions WHERE season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND topic_id = '1fcff1e8-c913-4d97-91da-1145952d7c65' AND topic_revision_id = '7bb64029-0103-4df8-a4d8-3dcb2938f27f') THEN
      RAISE EXCEPTION 'CA_0774 precondition: revision 2 is approved but the draft season does not pin it';
    END IF;
    IF (SELECT count(*) FROM inform.politician_answers WHERE topic_id = '1fcff1e8-c913-4d97-91da-1145952d7c65' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075') <> 33
       OR (SELECT count(*) FROM inform.politician_context WHERE topic_id = '1fcff1e8-c913-4d97-91da-1145952d7c65' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075') <> 33
       OR (SELECT count(*) FROM inform.politician_context_evidence WHERE topic_id = '1fcff1e8-c913-4d97-91da-1145952d7c65' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075') <> 82 THEN
      RAISE EXCEPTION 'CA_0774 precondition: the draft season does not hold 33 answers, 33 explanations and 82 evidence rows (another session wrote rows; save them first)';
    END IF;
  ELSIF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions WHERE id = '7bb64029-0103-4df8-a4d8-3dcb2938f27f' AND status = 'rejected') THEN
    RAISE EXCEPTION 'CA_0774 precondition: revision 2 is neither approved nor rejected';
  END IF;
END $$;

-- ── 0b. Withdraw the 33 draft-season placements, then reject revision 2 ─────────────────────────
-- Only rows that cite revision 2 in the draft season go, so a re-run never touches later rows.
CREATE TEMP TABLE IF NOT EXISTS lib_withdrawn (politician_id uuid, topic_id uuid, season_id uuid) ON COMMIT DROP;
CREATE TEMP TABLE IF NOT EXISTS lib_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM inform.politician_answers WHERE topic_id = '1fcff1e8-c913-4d97-91da-1145952d7c65' AND season_id <> '7b3a066c-815d-43b2-a6a0-6a3029778075') AS other_answers,
       (SELECT count(*) FROM inform.politician_answers WHERE season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND topic_id <> '1fcff1e8-c913-4d97-91da-1145952d7c65') AS draft_other_topics,
       (SELECT md5(string_agg(q::text, '|' ORDER BY q.season_id, q.topic_id)) FROM inform.season_questions q
         WHERE NOT (q.season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND q.topic_id = '1fcff1e8-c913-4d97-91da-1145952d7c65')) AS other_pins;
DO $$
DECLARE v_a int; v_c int;
BEGIN
  IF EXISTS (SELECT 1 FROM inform.compass_topic_revisions WHERE id = '7bb64029-0103-4df8-a4d8-3dcb2938f27f' AND status = 'approved') THEN
    INSERT INTO lib_withdrawn SELECT politician_id, topic_id, season_id FROM inform.politician_answers
     WHERE topic_id = '1fcff1e8-c913-4d97-91da-1145952d7c65' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND topic_revision_id = '7bb64029-0103-4df8-a4d8-3dcb2938f27f';
    DELETE FROM inform.politician_answers WHERE topic_id = '1fcff1e8-c913-4d97-91da-1145952d7c65' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND topic_revision_id = '7bb64029-0103-4df8-a4d8-3dcb2938f27f';
    GET DIAGNOSTICS v_a = ROW_COUNT;
    DELETE FROM inform.politician_context WHERE topic_id = '1fcff1e8-c913-4d97-91da-1145952d7c65' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND topic_revision_id = '7bb64029-0103-4df8-a4d8-3dcb2938f27f';
    GET DIAGNOSTICS v_c = ROW_COUNT;
    IF v_a <> 33 OR v_c <> 33 THEN RAISE EXCEPTION 'CA_0774: withdrew % answers and % explanations (expected 33 and 33)', v_a, v_c; END IF;
    PERFORM inform.admin_season_pin_revision('7b3a066c-815d-43b2-a6a0-6a3029778075', '1fcff1e8-c913-4d97-91da-1145952d7c65', 'f480f827-cb1f-4a2e-83cd-bef8763948b8', '854fbc06-40fc-458d-b523-20ef8e5ad1b2');
    PERFORM inform.admin_reject_topic_revision('7bb64029-0103-4df8-a4d8-3dcb2938f27f', '854fbc06-40fc-458d-b523-20ef8e5ad1b2',
      $why$Replaced before Season 3 opened by revision 3: the rungs now say what happens to the book, not which step of a challenge comes next (Chris Andrews, 2026-12-22).$why$);
    RAISE NOTICE 'CA_0774: withdrew % answers and % explanations; revision 2 rejected', v_a, v_c;
  ELSE
    RAISE NOTICE 'CA_0774: revision 2 already rejected, nothing withdrawn';
  END IF;
END $$;

-- Orphan check: no withdrawn person keeps an explanation without an answer, unless it is a documented blank.
DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM lib_withdrawn w
    JOIN inform.politician_context c ON c.politician_id = w.politician_id AND c.topic_id = w.topic_id AND c.season_id = w.season_id
   WHERE NOT EXISTS (SELECT 1 FROM inform.politician_answers a WHERE a.politician_id = w.politician_id AND a.topic_id = w.topic_id AND a.season_id = w.season_id)
     AND c.reasoning !~* 'no (scorable |substantive |specific |detailed )?public record';
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0774: % withdrawn people keep an orphan explanation', v_n; END IF;
END $$;

-- ── 1. Lifecycle: propose → set guidance → approve (park) → pin in the draft season ─────────────
DO $$
DECLARE
  v_actor    CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_key      CONSTANT text := 'education-library-books';
  v_topic    CONSTANT uuid := '1fcff1e8-c913-4d97-91da-1145952d7c65';
  v_draft    CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_guidance CONSTANT text := $g$What happens to a school library book when some parents object to it.$g$;
  v_rungs    CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Keep them available. Books shouldn't be removed because of their ideas.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Keep them available to all students, except a student whose own parent says no.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Limit them to older students, or to students whose parents give permission.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Review each book that gets a complaint, and remove it for all students if it's found unsuitable.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Ban all books with certain content, such as sex or swearing, from every school library.$r5$)
  );
  v_open     uuid;
  v_new      uuid;
BEGIN
  -- The new revision is the approved/published revision 3 whose five rungs match these texts
  -- exactly. Requiring the number stops an older revision that happens to share the rung texts from
  -- being taken for it.
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.id <> 'f480f827-cb1f-4a2e-83cd-bef8763948b8' AND r.revision = 3
     AND r.status IN ('approved','published')
     AND (SELECT count(*) FROM inform.compass_stance_revisions s
           JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
          WHERE s.topic_revision_id = r.id) = 5
   ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NOT NULL THEN
    RAISE NOTICE 'CA_0774: approved revision already present (%) — skipping propose/approve.', v_new;
  ELSE
    SELECT id INTO v_open FROM inform.compass_topic_revisions
     WHERE topic_id = v_topic AND status IN ('draft','approved');
    IF v_open IS NOT NULL THEN
      RAISE EXCEPTION 'CA_0774: topic already has an open revision % — resolve it first', v_open;
    END IF;

    v_new := inform.admin_propose_topic_revision(
      v_key, v_actor, 'substantive',
      $t$School Library Books$t$, $st$School Library Books$st$,
      $q$What should schools do about library books that some parents think are wrong for students?$q$,
      v_rungs,
      $rat$L1 poles: keep = "Keep them available. Books shouldn't be removed because of their ideas."; ban = "Ban all books with certain content, such as sex or swearing, from every school library.".
Axis: how far a school goes in taking a disputed library book away from students. Rungs: kept (1), kept except from one's own child (2), limited by age or permission (3), removed after a review (4), banned by content in advance (5).
Season 3 rewrite of revision 1 (Season 2). It replaces revision 2 (approved 2026-10-15 by CA_0310, pinned in the draft season, never published). Rungs approved by Chris Andrews on 2026-12-22.
Why: the rungs of revisions 1 and 2 described steps of a challenge process, and citizens could not tell them apart. Revision 2 also left out content rules, the kind of book rule school boards and legislatures pass most often after a review rule. The question now covers library books only, not classroom texts.
Rung map from revision 1: 1 to 1 and 2 to 2, same position. 3 to 4: removal after a review finds a book unsuitable. 4 is invalidated: pulling a book during a review is no longer its own rung. 5 is invalidated: removing any reported book with no review is not the same as a content rule.
Checks: six clean readers placed 12 of 12 everyday opinions alike in each of the last four wording rounds; neighbouring rungs were easy to tell apart in 21 of 24 readings (bar 22), and Chris Andrews accepted the remaining closeness of 1 and 2 on 2026-12-22. Eight wordings were tried. Three clean readers placed 45 held-back school board records: 45 of 45 agreed, but 37 were blank and 8 reached a rung. NOT run on this wording: blind drafts, the Stage 3 test set (T1, T3) and the adversarial check.
T5: Season 2 holds no politician answer. The 33 draft Season 3 answers written on revision 2 all change rung, so they are withdrawn here and written again in Stage 5. Voter answers, as rows: 4 (two on 1, one on 2, one on 3); the one on 3 moves to 4 and is asked again.
Expert review is owed: 0 seated rows are queued now, because none is seated; disputes ruled: 0.$rat$,
      $pub$This question now asks what schools should do about library books that some parents think are wrong for students. The old options described steps in a complaint process, and they were hard to tell apart. The new options say what happens to the book: keep it, let parents block it for their own child, limit it by age or permission, remove it after a review, or ban certain content from every school library. If you chose option 1 or 2 before, your answer is kept; please check that it still fits. If you chose option 3, 4 or 5, we will ask you again.$pub$,
      $ref$~/Documents/GitHub/.planning/research/s3-prep-education-library-books/ (local): TRAIL.md T1-T14, wording-test-3-clean to wording-test-7, seat-test, school-evidence, stage4$ref$,
      '{"1": 1, "2": 2, "3": 4, "4": "invalidated", "5": "invalidated"}'::jsonb
    );

    -- guidance is not a propose parameter: set it on the draft row BEFORE approving.
    UPDATE inform.compass_topic_revisions SET guidance = v_guidance
     WHERE id = v_new AND status = 'draft';
    IF NOT FOUND THEN RAISE EXCEPTION 'CA_0774: could not set guidance on draft revision %', v_new; END IF;

    PERFORM inform.admin_approve_topic_revision(v_new, v_actor);  -- approve, NOT publish (park)
    RAISE NOTICE 'CA_0774: proposed + approved (parked) substantive revision %', v_new;
  END IF;

  PERFORM inform.admin_season_pin_revision(v_draft, v_topic, v_new, v_actor);
  RAISE NOTICE 'CA_0774: draft season pinned to revision %', v_new;
END $$;

-- ── 2. Post-verify gate ──────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_topic CONSTANT uuid := '1fcff1e8-c913-4d97-91da-1145952d7c65';
  v_openS CONSTANT uuid := '86d893a1-c1a2-4bbf-b4e5-69ec43221194';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_prev  CONSTANT uuid := 'f480f827-cb1f-4a2e-83cd-bef8763948b8';
  v_openPin CONSTANT uuid := 'f480f827-cb1f-4a2e-83cd-bef8763948b8';
  v_rungs CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Keep them available. Books shouldn't be removed because of their ideas.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Keep them available to all students, except a student whose own parent says no.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Limit them to older students, or to students whose parents give permission.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Review each book that gets a complaint, and remove it for all students if it's found unsuitable.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Ban all books with certain content, such as sex or swearing, from every school library.$r5$)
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
  WHERE r.topic_id = v_topic AND r.id <> 'f480f827-cb1f-4a2e-83cd-bef8763948b8' AND r.revision = 3
    AND (SELECT count(*) FROM inform.compass_stance_revisions s
          JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
         WHERE s.topic_revision_id = r.id) = 5
  ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0774 verify: new revision not found (rung text mismatch?)'; END IF;
  IF v_num <> 3 THEN RAISE EXCEPTION 'CA_0774 verify: revision number is % (expected 3)', v_num; END IF;
  IF v_ver <> 2 THEN RAISE EXCEPTION 'CA_0774 verify: version is % (expected 2)', v_ver; END IF;
  IF v_stat <> 'approved' THEN RAISE EXCEPTION 'CA_0774 verify: status is % (expected approved — must NOT be published)', v_stat; END IF;
  IF v_curr THEN RAISE EXCEPTION 'CA_0774 verify: new revision is is_current (the open season would drift)'; END IF;
  IF v_title <> $t$School Library Books$t$ OR v_short <> $st$School Library Books$st$ THEN
    RAISE EXCEPTION 'CA_0774 verify: title/short title are "%" / "%"', v_title, v_short;
  END IF;
  IF v_q <> $q$What should schools do about library books that some parents think are wrong for students?$q$ THEN RAISE EXCEPTION 'CA_0774 verify: question text is "%"', v_q; END IF;
  IF v_g IS DISTINCT FROM $g$What happens to a school library book when some parents object to it.$g$ THEN
    RAISE EXCEPTION 'CA_0774 verify: guidance is "%" (the previous line was inherited?)', v_g;
  END IF;
  IF v_rat NOT LIKE 'L1 poles: %' THEN RAISE EXCEPTION 'CA_0774 verify: rationale does not start with the L1 poles line'; END IF;
  IF v_map <> '{"1": 1, "2": 2, "3": 4, "4": "invalidated", "5": "invalidated"}'::jsonb THEN RAISE EXCEPTION 'CA_0774 verify: rung map is %', v_map; END IF;
  SELECT count(*) INTO v_n FROM inform.compass_stance_revisions WHERE topic_revision_id = v_new;
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0774 verify: new revision has % rungs (expected 5)', v_n; END IF;

  -- The previous revision is still the current published one (the open season is unaffected).
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                  WHERE id = v_prev AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0774 verify: f480f827-cb1f-4a2e-83cd-bef8763948b8 is no longer current/published';
  END IF;

  -- The open season's pin is unchanged (f480f827-cb1f-4a2e-83cd-bef8763948b8); the draft season pins the new one.
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_openS AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_openPin THEN RAISE EXCEPTION 'CA_0774 verify: open-season pin is % (expected f480f827-cb1f-4a2e-83cd-bef8763948b8, unchanged)', v_pin; END IF;
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_draft AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_new THEN RAISE EXCEPTION 'CA_0774 verify: draft-season pin is % (expected %)', v_pin, v_new; END IF;

  -- Season sizes unchanged: a re-pin, not an add. RE-READ these counts before the dry run and before
  -- applying: another season migration may have run since 2026-12-22.
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_openS;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0774 verify: open season holds % questions (expected 60)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_draft;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0774 verify: draft season holds % questions (expected 60)', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons WHERE id = v_draft AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0774 verify: the target season is no longer a draft';
  END IF;

  -- The withdrawn rows are gone, and nothing outside this topic's draft season moved.
  SELECT count(*) INTO v_n FROM inform.politician_answers WHERE topic_id = v_topic AND season_id = v_draft AND topic_revision_id <> v_new;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0774 verify: % draft-season answers cite an older revision', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.politician_context_evidence e WHERE e.topic_id = v_topic AND e.season_id = v_draft
     AND NOT EXISTS (SELECT 1 FROM inform.politician_context c WHERE c.politician_id = e.politician_id AND c.topic_id = e.topic_id AND c.season_id = e.season_id);
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0774 verify: % evidence rows have no explanation', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions WHERE id = '7bb64029-0103-4df8-a4d8-3dcb2938f27f' AND status = 'rejected') THEN
    RAISE EXCEPTION 'CA_0774 verify: revision 2 is not rejected'; END IF;
  IF EXISTS (SELECT 1 FROM lib_before b WHERE
       b.other_answers <> (SELECT count(*) FROM inform.politician_answers WHERE topic_id = v_topic AND season_id <> v_draft)
    OR b.draft_other_topics <> (SELECT count(*) FROM inform.politician_answers WHERE season_id = v_draft AND topic_id <> v_topic)
    OR b.other_pins IS DISTINCT FROM (SELECT md5(string_agg(q::text, '|' ORDER BY q.season_id, q.topic_id)) FROM inform.season_questions q
         WHERE NOT (q.season_id = v_draft AND q.topic_id = v_topic))) THEN
    RAISE EXCEPTION 'CA_0774 verify: an answer of another season or topic, or another pin, changed'; END IF;

  -- What opening the draft season will do to voter answers (report only; the open season is not touched).
  -- Counts ANSWER ROWS of compass_responses (not deleted), not voters: take the expected figure from the
  -- 'voter_answer_rows' lines of templates/stage4-facts.sql, never from compass_answer_dispositions.
  SELECT string_agg(d || ' x' || c, ', ') INTO v_disp FROM (
    SELECT inform.compass_answer_disposition(r.answered_revision_id, v_new, r.value) AS d, count(*) AS c
      FROM inform.compass_responses r
     WHERE r.topic_id = v_topic AND r.deleted_at IS NULL
     GROUP BY 1) z;
  RAISE NOTICE 'CA_0774: voter answers against the new revision at season open: % (expected, as answer rows: reworded x3, moved x1)', coalesce(v_disp, 'none');

  RAISE NOTICE 'CA_0774 post-verify OK: revision % approved/parked (v2, is_current=false), draft season -> new, open season -> previous.', v_new;
END $$;

COMMIT;
