-- CA_0855_school_vouchers_s3_who_qualifies_revision.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-29.
--
-- =============================================================================
-- CA_0855: school-vouchers — Season 3 revision 4, approved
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
-- APPLIED 2026-12-29, approved the same day: revision ab6e7e95-3ad9-43be-bd00-d9580564143a, read back word for word.
-- Dry run on prod 2026-12-29 (body twice inside BEGIN, forced RAISE): gate OK, second run skipped
-- propose/approve, voter answers 5 carried and 3 invalidated as expected, rollback confirmed.
--
-- WHAT THIS DOES
--   1. Proposes revision 4 of school-vouchers: change_class substantive, version 3.
--      Rungs:
--        1  No one. Public education money should stay in public schools.
--        2  Only students with special circumstances, such as a disability, foster care, or a low-performing local school.
--        3  Students with special circumstances, and students from low-income families.
--        4  Students with special circumstances, and students from low- and middle-income families.
--        5  Every student, whatever their family earns.
--      Rung map (key = the OLD rung of revision 88858826-90c0-41c9-a3a4-1d9f5b8c5307; "invalidated" allowed): {"1": 1, "2": "invalidated", "3": "invalidated", "4": "invalidated", "5": 5}
--   2. Sets the new guidance on the draft row. guidance is NOT a propose parameter; the trigger would
--      otherwise copy the previous revision's line. guidance is outside the immutable-content trigger.
--   3. Approves it and PARKS it (approved, NOT published; is_current stays on the previous revision).
--      The open season keeps serving the previous revision.
--   4. Pins it into the draft season. The pin is inert until that season opens.
--   Writes nothing to politician_answers, politician_context or compass_responses.
--
-- L1 POLES (stored internally as the first line of rationale, not shown to voters)
--   No one gets public money for private school  <->  Every student can get public money for private school
--
-- EVIDENCE: no Stage 3 run; reader exams and 16 short records (s3-prep-school-vouchers/TRAIL.md (T1-T2), ladder/, forecast/, stage4/).
-- SEAT COST (T5): 25 Season 2 seats (rung 1: 1, 2: 5, 3: 18, 5: 1) are not carried; each person is researched again on the new rungs. The draft season holds none.
-- EXPERT REVIEW: owed, not done; 0 seated rows queued.
--
-- 🔴 Do not push `--season draft` research for this topic before this is applied: rows written earlier
--    pin the previous revision in the draft season, and the precondition below refuses to re-pin.
-- 🔴 Season question counts in the gate (60 open, 60 draft) were read on 2026-12-29.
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
                 WHERE id = '00b95a6a-75db-4521-b523-3326bba938de' AND topic_key = 'school-vouchers') THEN
    RAISE EXCEPTION 'CA_0855 precondition: school-vouchers topic id/key mismatch';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0855 precondition: the target season is not a draft (its pins would be frozen)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND status = 'open') THEN
    RAISE EXCEPTION 'CA_0855 precondition: 86d893a1-c1a2-4bbf-b4e5-69ec43221194 is not the open season';
  END IF;
  -- The open season's pin for this topic. It is usually 88858826-90c0-41c9-a3a4-1d9f5b8c5307, but not when a clarifying
  -- revision was published after the open season locked its pins (the season keeps the older pin and
  -- is served the newer text by version). Fill 88858826-90c0-41c9-a3a4-1d9f5b8c5307 from the facts query's 'pin' row.
  IF NOT EXISTS (SELECT 1 FROM inform.season_questions
                 WHERE season_id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND topic_id = '00b95a6a-75db-4521-b523-3326bba938de'
                   AND topic_revision_id = '88858826-90c0-41c9-a3a4-1d9f5b8c5307') THEN
    RAISE EXCEPTION 'CA_0855 precondition: the open season does not pin 88858826-90c0-41c9-a3a4-1d9f5b8c5307 for this topic';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = '88858826-90c0-41c9-a3a4-1d9f5b8c5307' AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0855 precondition: 88858826-90c0-41c9-a3a4-1d9f5b8c5307 is not the current published revision';
  END IF;
  -- A draft-season answer on this topic carries the previous revision in its pin key; re-pinning
  -- under it would strand the row. There must be none.
  IF EXISTS (SELECT 1 FROM inform.politician_answers
              WHERE topic_id = '00b95a6a-75db-4521-b523-3326bba938de' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075') THEN
    RAISE EXCEPTION 'CA_0855 precondition: the draft season already holds politician answers for this topic';
  END IF;
END $$;

-- ── 1. Lifecycle: propose → set guidance → approve (park) → pin in the draft season ─────────────
DO $$
DECLARE
  v_actor    CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_key      CONSTANT text := 'school-vouchers';
  v_topic    CONSTANT uuid := '00b95a6a-75db-4521-b523-3326bba938de';
  v_draft    CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_guidance CONSTANT text := $g$This help is often called a school voucher. Some places use other names, such as education savings accounts or tax-credit scholarships.$g$;
  v_rungs    CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$No one. Public education money should stay in public schools.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Only students with special circumstances, such as a disability, foster care, or a low-performing local school.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Students with special circumstances, and students from low-income families.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Students with special circumstances, and students from low- and middle-income families.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Every student, whatever their family earns.$r5$)
  );
  v_open     uuid;
  v_new      uuid;
BEGIN
  -- The new revision is the approved/published revision 4 whose five rungs match these texts
  -- exactly. Requiring the number stops an older revision that happens to share the rung texts from
  -- being taken for it.
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.id <> '88858826-90c0-41c9-a3a4-1d9f5b8c5307' AND r.revision = 4
     AND r.status IN ('approved','published')
     AND (SELECT count(*) FROM inform.compass_stance_revisions s
           JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
          WHERE s.topic_revision_id = r.id) = 5
   ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NOT NULL THEN
    RAISE NOTICE 'CA_0855: approved revision already present (%) — skipping propose/approve.', v_new;
  ELSE
    SELECT id INTO v_open FROM inform.compass_topic_revisions
     WHERE topic_id = v_topic AND status IN ('draft','approved');
    IF v_open IS NOT NULL THEN
      RAISE EXCEPTION 'CA_0855: topic already has an open revision % — resolve it first', v_open;
    END IF;

    v_new := inform.admin_propose_topic_revision(
      v_key, v_actor, 'substantive',
      $t$School Vouchers$t$, $st$School Vouchers$st$,
      $q$Who, if anyone, should get public money to help pay for private school?$q$,
      v_rungs,
      $rat$L1 poles: 1 = "No one gets public money for private school"; 5 = "Every student can get public money for private school".
Rungs, by who may get the money: 1 no one; 2 only students in a named situation; 3 also students from low-income families; 4 also students from middle-income families, with an income limit; 5 every student. Each rung from 2 to 4 keeps the group before it.
Why the earlier ladder changed: old rung 2 (oppose and block growth, without ending programs) leaned on the present. Old rung 3 joined an income limit with "a wider range of families". No old rung held programs for students in special situations, such as a disability, which many bills are about.
Rung map: old 1 (end voucher programs) carries to 1, and old 5 (every family) carries to 5, the same positions. Old 2 names no end state. Old 3 could be the new 3 or 4. Old 4 (most families) does not say that income decides. These three are invalidated.
Title: "School Vouchers & Public Education Funding" becomes "School Vouchers", because the question does not cover public education funding (approved 2026-12-29).
Not covered on purpose: rules for private schools (tests, admissions), religious schools, help only for children leaving a public school, charter schools, transfers between public schools, and public school funding.
Reader tests, 2026-12-29: this wording MISSED the mark for telling neighbours apart. Two exams with six clean readers each found 21 and 20 of 24 neighbour comparisons easy; the mark is 22 in each. The weak pair is 3 and 4, because no income limit is named. Opinions were placed as expected in 24 of 24 cases. 16 of 16 short descriptions of real records landed on the expected rung with no reading rules. Some readers noted that rung 1 is the only one that gives a reason. The wording was approved with the weak pair known.
Not run: no Stage 3 seatability run and no adversarial check exist for this topic, and nobody has been placed on this wording. The reader exams and the 16 records stand in their place. The records were short descriptions, not full texts.
Rungs 3 and 4 are looked at again after the first states, before any result about a person is written.
Ruling (Chris Andrews, 2026-12-29): wording approved for the hidden draft, on condition that it tested at least as well as the version before it. It did.
Seats and answers that move (T5): 25 Season 2 seats are not carried. Of 8 stored voter answers, 5 carry over and 3 are asked again.
Expert review is owed: 0 seated rows that rest on a bill or ordinance are queued (no Stage 3 queue exists); disputes ruled: 0.$rat$,
      $pub$The question now asks who, if anyone, should get public money to help pay for private school. Each new answer names who would qualify, from no one to every student. The old answers mixed who qualifies with whether programs should grow or stay as they were. If you picked the first or the last answer before, it carries over, and you can change it at any time. If you picked any other answer, we will ask you again, because none of the new answers says the same thing.$pub$,
      $ref$s3-prep-school-vouchers/TRAIL.md (T1-T2), ladder/, forecast/, stage4/$ref$,
      '{"1": 1, "2": "invalidated", "3": "invalidated", "4": "invalidated", "5": 5}'::jsonb
    );

    -- guidance is not a propose parameter: set it on the draft row BEFORE approving.
    UPDATE inform.compass_topic_revisions SET guidance = v_guidance
     WHERE id = v_new AND status = 'draft';
    IF NOT FOUND THEN RAISE EXCEPTION 'CA_0855: could not set guidance on draft revision %', v_new; END IF;

    PERFORM inform.admin_approve_topic_revision(v_new, v_actor);  -- approve, NOT publish (park)
    RAISE NOTICE 'CA_0855: proposed + approved (parked) substantive revision %', v_new;
  END IF;

  PERFORM inform.admin_season_pin_revision(v_draft, v_topic, v_new, v_actor);
  RAISE NOTICE 'CA_0855: draft season pinned to revision %', v_new;
END $$;

-- ── 2. Post-verify gate ──────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_topic CONSTANT uuid := '00b95a6a-75db-4521-b523-3326bba938de';
  v_openS CONSTANT uuid := '86d893a1-c1a2-4bbf-b4e5-69ec43221194';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_prev  CONSTANT uuid := '88858826-90c0-41c9-a3a4-1d9f5b8c5307';
  v_openPin CONSTANT uuid := '88858826-90c0-41c9-a3a4-1d9f5b8c5307';
  v_rungs CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$No one. Public education money should stay in public schools.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Only students with special circumstances, such as a disability, foster care, or a low-performing local school.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Students with special circumstances, and students from low-income families.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Students with special circumstances, and students from low- and middle-income families.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Every student, whatever their family earns.$r5$)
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
  WHERE r.topic_id = v_topic AND r.id <> '88858826-90c0-41c9-a3a4-1d9f5b8c5307' AND r.revision = 4
    AND (SELECT count(*) FROM inform.compass_stance_revisions s
          JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
         WHERE s.topic_revision_id = r.id) = 5
  ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0855 verify: new revision not found (rung text mismatch?)'; END IF;
  IF v_num <> 4 THEN RAISE EXCEPTION 'CA_0855 verify: revision number is % (expected 4)', v_num; END IF;
  IF v_ver <> 3 THEN RAISE EXCEPTION 'CA_0855 verify: version is % (expected 3)', v_ver; END IF;
  IF v_stat <> 'approved' THEN RAISE EXCEPTION 'CA_0855 verify: status is % (expected approved — must NOT be published)', v_stat; END IF;
  IF v_curr THEN RAISE EXCEPTION 'CA_0855 verify: new revision is is_current (the open season would drift)'; END IF;
  IF v_title <> $t$School Vouchers$t$ OR v_short <> $st$School Vouchers$st$ THEN
    RAISE EXCEPTION 'CA_0855 verify: title/short title are "%" / "%"', v_title, v_short;
  END IF;
  IF v_q <> $q$Who, if anyone, should get public money to help pay for private school?$q$ THEN RAISE EXCEPTION 'CA_0855 verify: question text is "%"', v_q; END IF;
  IF v_g IS DISTINCT FROM $g$This help is often called a school voucher. Some places use other names, such as education savings accounts or tax-credit scholarships.$g$ THEN
    RAISE EXCEPTION 'CA_0855 verify: guidance is "%" (the previous line was inherited?)', v_g;
  END IF;
  IF v_rat NOT LIKE 'L1 poles: %' THEN RAISE EXCEPTION 'CA_0855 verify: rationale does not start with the L1 poles line'; END IF;
  IF v_map <> '{"1": 1, "2": "invalidated", "3": "invalidated", "4": "invalidated", "5": 5}'::jsonb THEN RAISE EXCEPTION 'CA_0855 verify: rung map is %', v_map; END IF;
  SELECT count(*) INTO v_n FROM inform.compass_stance_revisions WHERE topic_revision_id = v_new;
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0855 verify: new revision has % rungs (expected 5)', v_n; END IF;

  -- The previous revision is still the current published one (the open season is unaffected).
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                  WHERE id = v_prev AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0855 verify: 88858826-90c0-41c9-a3a4-1d9f5b8c5307 is no longer current/published';
  END IF;

  -- The open season's pin is unchanged (88858826-90c0-41c9-a3a4-1d9f5b8c5307); the draft season pins the new one.
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_openS AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_openPin THEN RAISE EXCEPTION 'CA_0855 verify: open-season pin is % (expected 88858826-90c0-41c9-a3a4-1d9f5b8c5307, unchanged)', v_pin; END IF;
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_draft AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_new THEN RAISE EXCEPTION 'CA_0855 verify: draft-season pin is % (expected %)', v_pin, v_new; END IF;

  -- Season sizes unchanged: a re-pin, not an add. RE-READ these counts before the dry run and before
  -- applying: another season migration may have run since 2026-12-29.
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_openS;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0855 verify: open season holds % questions (expected 60)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_draft;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0855 verify: draft season holds % questions (expected 60)', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons WHERE id = v_draft AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0855 verify: the target season is no longer a draft';
  END IF;

  -- No answers written into the draft season by this migration.
  SELECT count(*) INTO v_n FROM inform.politician_answers WHERE topic_id = v_topic AND season_id = v_draft;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0855 verify: % draft-season politician answers on this topic (expected 0)', v_n; END IF;

  -- What opening the draft season will do to voter answers (report only; the open season is not touched).
  -- Counts ANSWER ROWS of compass_responses (not deleted), not voters: take the expected figure from the
  -- 'voter_answer_rows' lines of templates/stage4-facts.sql, never from compass_answer_dispositions.
  SELECT string_agg(d || ' x' || c, ', ') INTO v_disp FROM (
    SELECT inform.compass_answer_disposition(r.answered_revision_id, v_new, r.value) AS d, count(*) AS c
      FROM inform.compass_responses r
     WHERE r.topic_id = v_topic AND r.deleted_at IS NULL
     GROUP BY 1) z;
  RAISE NOTICE 'CA_0855: voter answers against the new revision at season open: % (expected, as answer rows: 8 rows: 5 carried as reworded (four on 1, one on 5), 3 invalidated (values 2 and 4 given on revision 1, value 3 on revision 3))', coalesce(v_disp, 'none');

  RAISE NOTICE 'CA_0855 post-verify OK: revision % approved/parked (v3, is_current=false), draft season -> new, open season -> previous.', v_new;
END $$;

COMMIT;
