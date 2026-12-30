-- CA_0789_abortion_s3_plain_limits_revision.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-23.
--
-- =============================================================================
-- CA_0789: abortion — Season 3 revision 6, approved
--           and pinned in the DRAFT season
-- =============================================================================
-- Template: .claude/skills/season-topic-prep/templates/stage4-revision.sql (structure of CA_0314,
-- education-equity-programs, applied 2026-10-20). Fill every placeholder (a name in double curly
-- braces); a grep of the filled file for two opening curly braces must print nothing before the dry
-- run. Recipe: .claude/skills/season-topic-prep/STAGE4-RECIPE.md.
--
-- Drafted 2026-12-23, offline, as the Stage 4 package of the Season 3 prep for this
-- topic. Actor 854fbc06-40fc-458d-b523-20ef8e5ad1b2 (Chris Andrews).
--
-- APPLIED: (fill in on apply — date, who said yes, revision id)
-- Dry run on prod 2026-12-23 (body twice inside BEGIN, forced RAISE): (fill in — gate OK,
-- second run skipped propose/approve, voter-answer dispositions, rollback confirmed)
--
-- APPLIED 2026-12-23 on production: revision 6 = a69774ed-0e9d-4f8d-b1a1-99f794147aa3.
-- Chris Andrews approved the wording for the hidden Season 3 draft the same day ("yes, lets start the steps"); the apply
-- and merge are covered by the standing permission for everything except rung wording.
-- Dry run on prod 2026-12-23 (body twice inside BEGIN, forced RAISE): gate OK twice, second run skipped propose/approve,
-- voter answers: reworded x10, none asked again; rollback confirmed.
--
-- WHAT THIS DOES
--   1. Proposes revision 6 of abortion: change_class substantive, version 2.
--      Rungs:
--        1  Allow abortion at any point in pregnancy.
--        2  Allow abortion until a fetus could survive outside the womb, at around 24 weeks.
--        3  Allow abortion up to an earlier limit, somewhere from about 8 to 20 weeks.
--        4  Ban abortion entirely, or after about six weeks, except for rape, incest, or the mother's life or health.
--        5  Ban abortion entirely, or after about six weeks, even for rape or incest, with at most an exception for the mother's life or health.
--      Rung map (key = the OLD rung of revision 085feb9c-f157-4dae-bfd0-7b2736c5d87c; "invalidated" allowed): {"1": 1, "2": 2, "3": 3, "4": 4, "5": 5}
--   2. Sets the new guidance on the draft row. guidance is NOT a propose parameter; the trigger would
--      otherwise copy the previous revision's line. guidance is outside the immutable-content trigger.
--   3. Approves it and PARKS it (approved, NOT published; is_current stays on the previous revision).
--      The open season keeps serving the previous revision.
--   4. Pins it into the draft season. The pin is inert until that season opens.
--   Writes nothing to politician_answers, politician_context or compass_responses.
--
-- L1 POLES (stored internally as the first line of rationale, not shown to voters)
--   Abortion is legal at any point in pregnancy  <->  Abortion is banned from the start of pregnancy, or from about six weeks on, even in cases of rape or incest
--
-- EVIDENCE: Stage 3 results (s3-prep-abortion/TRAIL.md (T1-T4), ladder/test-1a to 8b, stage4/).
-- SEAT COST (T5): 41 Season 2 seats (8 / 25 / 2 / 4 / 2) are not carried; each is researched again on the new rungs. The draft season holds none.
-- EXPERT REVIEW: owed, not done; 0 seated rows queued in stage3/expert-queue.json.
--
-- 🔴 Do not push `--season draft` research for this topic before this is applied: rows written earlier
--    pin the previous revision in the draft season, and the precondition below refuses to re-pin.
-- 🔴 Season question counts in the gate (60 open, 60 draft) were read on 2026-12-23.
--    RE-READ THEM just before the dry run and again before applying.
--
-- Idempotent: steps are guarded on revision number 6 with the five new rung texts (on any
-- revision other than the previous one, so a clarifying revision with unchanged rungs works); a re-run
-- is a no-op and the gate still asserts the full shape.
-- =============================================================================

BEGIN;

-- ── 0. Preconditions ─────────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topics
                 WHERE id = 'af2fdfd6-02c4-49df-b09c-cf8536f4773f' AND topic_key = 'abortion') THEN
    RAISE EXCEPTION 'CA_0789 precondition: abortion topic id/key mismatch';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0789 precondition: the target season is not a draft (its pins would be frozen)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons
                 WHERE id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND status = 'open') THEN
    RAISE EXCEPTION 'CA_0789 precondition: 86d893a1-c1a2-4bbf-b4e5-69ec43221194 is not the open season';
  END IF;
  -- The open season's pin for this topic. It is usually 085feb9c-f157-4dae-bfd0-7b2736c5d87c, but not when a clarifying
  -- revision was published after the open season locked its pins (the season keeps the older pin and
  -- is served the newer text by version). Fill dab46e5c-628a-4360-ad1d-3aaba61768f0 from the facts query's 'pin' row.
  IF NOT EXISTS (SELECT 1 FROM inform.season_questions
                 WHERE season_id = '86d893a1-c1a2-4bbf-b4e5-69ec43221194' AND topic_id = 'af2fdfd6-02c4-49df-b09c-cf8536f4773f'
                   AND topic_revision_id = 'dab46e5c-628a-4360-ad1d-3aaba61768f0') THEN
    RAISE EXCEPTION 'CA_0789 precondition: the open season does not pin dab46e5c-628a-4360-ad1d-3aaba61768f0 for this topic';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                 WHERE id = '085feb9c-f157-4dae-bfd0-7b2736c5d87c' AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0789 precondition: 085feb9c-f157-4dae-bfd0-7b2736c5d87c is not the current published revision';
  END IF;
  -- A draft-season answer on this topic carries the previous revision in its pin key; re-pinning
  -- under it would strand the row. There must be none.
  IF EXISTS (SELECT 1 FROM inform.politician_answers
              WHERE topic_id = 'af2fdfd6-02c4-49df-b09c-cf8536f4773f' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075') THEN
    RAISE EXCEPTION 'CA_0789 precondition: the draft season already holds politician answers for this topic';
  END IF;
END $$;

-- ── 1. Lifecycle: propose → set guidance → approve (park) → pin in the draft season ─────────────
DO $$
DECLARE
  v_actor    CONSTANT uuid := '854fbc06-40fc-458d-b523-20ef8e5ad1b2';
  v_key      CONSTANT text := 'abortion';
  v_topic    CONSTANT uuid := 'af2fdfd6-02c4-49df-b09c-cf8536f4773f';
  v_draft    CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_guidance CONSTANT text := '';
  v_rungs    CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Allow abortion at any point in pregnancy.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Allow abortion until a fetus could survive outside the womb, at around 24 weeks.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Allow abortion up to an earlier limit, somewhere from about 8 to 20 weeks.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Ban abortion entirely, or after about six weeks, except for rape, incest, or the mother's life or health.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Ban abortion entirely, or after about six weeks, even for rape or incest, with at most an exception for the mother's life or health.$r5$)
  );
  v_open     uuid;
  v_new      uuid;
BEGIN
  -- The new revision is the approved/published revision 6 whose five rungs match these texts
  -- exactly. Requiring the number stops an older revision that happens to share the rung texts from
  -- being taken for it.
  SELECT r.id INTO v_new FROM inform.compass_topic_revisions r
   WHERE r.topic_id = v_topic AND r.id <> '085feb9c-f157-4dae-bfd0-7b2736c5d87c' AND r.revision = 6
     AND r.status IN ('approved','published')
     AND (SELECT count(*) FROM inform.compass_stance_revisions s
           JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
          WHERE s.topic_revision_id = r.id) = 5
   ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NOT NULL THEN
    RAISE NOTICE 'CA_0789: approved revision already present (%) — skipping propose/approve.', v_new;
  ELSE
    SELECT id INTO v_open FROM inform.compass_topic_revisions
     WHERE topic_id = v_topic AND status IN ('draft','approved');
    IF v_open IS NOT NULL THEN
      RAISE EXCEPTION 'CA_0789: topic already has an open revision % — resolve it first', v_open;
    END IF;

    v_new := inform.admin_propose_topic_revision(
      v_key, v_actor, 'substantive',
      $t$Reproductive Rights and Abortion Access$t$, $st$Abortion$st$,
      $q$How should the law handle abortion?$q$,
      v_rungs,
      $rat$L1 poles: 1 = "Abortion is legal at any point in pregnancy"; 5 = "Abortion is banned from the start of pregnancy, or from about six weeks on, even in cases of rape or incest".
Rungs: 1 no time limit; 2 a limit at viability or about 24 weeks; 3 an earlier limit; 4 a total or about six-week ban with an exception for rape or incest; 5 the same ban without one.
Why the earlier ladder changed: its rungs missed common laws. A 15- or 20-week limit, a six-week ban, and a ban that allows abortion only for the mother's life or health fitted no rung, or fitted one only in part.
Rung map: identity. Each old position's closest new rung has the same number. Old 2 (through the second trimester) moves its line from about 27 weeks to about 24; old 5 (no exceptions) is now inside a rung that also holds bans with a life or health exception.
Wording tests, 2026-12-23: eight versions, two exams each. This is version 8: 12 of 12 opinions placed as expected in both exams; neighbour comparisons 21 and 22 of 24 easy. The mark is 22, so it misses in one exam. All five doubts are on rungs 3 and 4, where the time limit and the rape or incest exception change together, because laws set both together. Approved with that known.
Rule T6 (no silence-only boundary): rungs 4 and 5 differ by the printed list of exceptions. A list that leaves out rape and incest is read as the whole list. The approved wording rests on this reading.
Rulings (Chris Andrews, 2026-12-23): this wording for the hidden Season 3 draft; people whose record names no limit may stay blank with a written explanation. A sixth answer (a ban with no exception even for the mother's life) stays possible: coders tag it on rung 5.
Forecast, 2026-12-23: about 53% of legislators with an abortion record fit no rung, because their bills name no point in pregnancy. The Stage 3 seatability test was not run on this wording; the count is checked at the Stage 5 early check.
Expert review is owed: 0 seated rows that rest on a bill or ordinance are queued; disputes ruled: 0.$rat$,
      $pub$The question is the same, but the answers now match the limits that laws set today. The old answers counted in trimesters and left out many laws, such as limits at 15 weeks, bans after about six weeks, and bans that allow an abortion only to protect the mother's life or health. The second answer now ends when a fetus could survive outside the womb. The third covers any limit from about 8 to 20 weeks. The last two are both bans, and they differ on whether rape and incest are exceptions. If you answered before, your answer carries over to the closest new one. You can change it at any time.$pub$,
      $ref$s3-prep-abortion/TRAIL.md (T1-T4), ladder/test-1a to 8b, stage4/$ref$,
      '{"1": 1, "2": 2, "3": 3, "4": 4, "5": 5}'::jsonb
    );

    -- guidance is not a propose parameter: set it on the draft row BEFORE approving.
    UPDATE inform.compass_topic_revisions SET guidance = v_guidance
     WHERE id = v_new AND status = 'draft';
    IF NOT FOUND THEN RAISE EXCEPTION 'CA_0789: could not set guidance on draft revision %', v_new; END IF;

    PERFORM inform.admin_approve_topic_revision(v_new, v_actor);  -- approve, NOT publish (park)
    RAISE NOTICE 'CA_0789: proposed + approved (parked) substantive revision %', v_new;
  END IF;

  PERFORM inform.admin_season_pin_revision(v_draft, v_topic, v_new, v_actor);
  RAISE NOTICE 'CA_0789: draft season pinned to revision %', v_new;
END $$;

-- ── 2. Post-verify gate ──────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_topic CONSTANT uuid := 'af2fdfd6-02c4-49df-b09c-cf8536f4773f';
  v_openS CONSTANT uuid := '86d893a1-c1a2-4bbf-b4e5-69ec43221194';
  v_draft CONSTANT uuid := '7b3a066c-815d-43b2-a6a0-6a3029778075';
  v_prev  CONSTANT uuid := '085feb9c-f157-4dae-bfd0-7b2736c5d87c';
  v_openPin CONSTANT uuid := 'dab46e5c-628a-4360-ad1d-3aaba61768f0';
  v_rungs CONSTANT jsonb := jsonb_build_array(
    jsonb_build_object('value', 1, 'text', $r1$Allow abortion at any point in pregnancy.$r1$),
    jsonb_build_object('value', 2, 'text', $r2$Allow abortion until a fetus could survive outside the womb, at around 24 weeks.$r2$),
    jsonb_build_object('value', 3, 'text', $r3$Allow abortion up to an earlier limit, somewhere from about 8 to 20 weeks.$r3$),
    jsonb_build_object('value', 4, 'text', $r4$Ban abortion entirely, or after about six weeks, except for rape, incest, or the mother's life or health.$r4$),
    jsonb_build_object('value', 5, 'text', $r5$Ban abortion entirely, or after about six weeks, even for rape or incest, with at most an exception for the mother's life or health.$r5$)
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
  WHERE r.topic_id = v_topic AND r.id <> '085feb9c-f157-4dae-bfd0-7b2736c5d87c' AND r.revision = 6
    AND (SELECT count(*) FROM inform.compass_stance_revisions s
          JOIN jsonb_array_elements(v_rungs) AS x(elem) ON (x.elem->>'value')::int = s.value AND x.elem->>'text' = s.text
         WHERE s.topic_revision_id = r.id) = 5
  ORDER BY r.revision DESC LIMIT 1;

  IF v_new IS NULL THEN RAISE EXCEPTION 'CA_0789 verify: new revision not found (rung text mismatch?)'; END IF;
  IF v_num <> 6 THEN RAISE EXCEPTION 'CA_0789 verify: revision number is % (expected 6)', v_num; END IF;
  IF v_ver <> 2 THEN RAISE EXCEPTION 'CA_0789 verify: version is % (expected 2)', v_ver; END IF;
  IF v_stat <> 'approved' THEN RAISE EXCEPTION 'CA_0789 verify: status is % (expected approved — must NOT be published)', v_stat; END IF;
  IF v_curr THEN RAISE EXCEPTION 'CA_0789 verify: new revision is is_current (the open season would drift)'; END IF;
  IF v_title <> $t$Reproductive Rights and Abortion Access$t$ OR v_short <> $st$Abortion$st$ THEN
    RAISE EXCEPTION 'CA_0789 verify: title/short title are "%" / "%"', v_title, v_short;
  END IF;
  IF v_q <> $q$How should the law handle abortion?$q$ THEN RAISE EXCEPTION 'CA_0789 verify: question text is "%"', v_q; END IF;
  IF v_g IS DISTINCT FROM '' THEN
    RAISE EXCEPTION 'CA_0789 verify: guidance is "%" (the previous line was inherited?)', v_g;
  END IF;
  IF v_rat NOT LIKE 'L1 poles: %' THEN RAISE EXCEPTION 'CA_0789 verify: rationale does not start with the L1 poles line'; END IF;
  IF v_map <> '{"1": 1, "2": 2, "3": 3, "4": 4, "5": 5}'::jsonb THEN RAISE EXCEPTION 'CA_0789 verify: rung map is %', v_map; END IF;
  SELECT count(*) INTO v_n FROM inform.compass_stance_revisions WHERE topic_revision_id = v_new;
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0789 verify: new revision has % rungs (expected 5)', v_n; END IF;

  -- The previous revision is still the current published one (the open season is unaffected).
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topic_revisions
                  WHERE id = v_prev AND is_current AND status = 'published') THEN
    RAISE EXCEPTION 'CA_0789 verify: 085feb9c-f157-4dae-bfd0-7b2736c5d87c is no longer current/published';
  END IF;

  -- The open season's pin is unchanged (dab46e5c-628a-4360-ad1d-3aaba61768f0); the draft season pins the new one.
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_openS AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_openPin THEN RAISE EXCEPTION 'CA_0789 verify: open-season pin is % (expected dab46e5c-628a-4360-ad1d-3aaba61768f0, unchanged)', v_pin; END IF;
  SELECT topic_revision_id INTO v_pin FROM inform.season_questions WHERE season_id = v_draft AND topic_id = v_topic;
  IF v_pin IS DISTINCT FROM v_new THEN RAISE EXCEPTION 'CA_0789 verify: draft-season pin is % (expected %)', v_pin, v_new; END IF;

  -- Season sizes unchanged: a re-pin, not an add. RE-READ these counts before the dry run and before
  -- applying: another season migration may have run since 2026-12-23.
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_openS;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0789 verify: open season holds % questions (expected 60)', v_n; END IF;
  SELECT count(*) INTO v_n FROM inform.season_questions WHERE season_id = v_draft;
  IF v_n <> 60 THEN RAISE EXCEPTION 'CA_0789 verify: draft season holds % questions (expected 60)', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.seasons WHERE id = v_draft AND status = 'draft') THEN
    RAISE EXCEPTION 'CA_0789 verify: the target season is no longer a draft';
  END IF;

  -- No answers written into the draft season by this migration.
  SELECT count(*) INTO v_n FROM inform.politician_answers WHERE topic_id = v_topic AND season_id = v_draft;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0789 verify: % draft-season politician answers on this topic (expected 0)', v_n; END IF;

  -- What opening the draft season will do to voter answers (report only; the open season is not touched).
  -- Counts ANSWER ROWS of compass_responses (not deleted), not voters: take the expected figure from the
  -- 'voter_answer_rows' lines of templates/stage4-facts.sql, never from compass_answer_dispositions.
  SELECT string_agg(d || ' x' || c, ', ') INTO v_disp FROM (
    SELECT inform.compass_answer_disposition(r.answered_revision_id, v_new, r.value) AS d, count(*) AS c
      FROM inform.compass_responses r
     WHERE r.topic_id = v_topic AND r.deleted_at IS NULL
     GROUP BY 1) z;
  RAISE NOTICE 'CA_0789: voter answers against the new revision at season open: % (expected, as answer rows: 10 rows, all keep their rung: 3 on old rung 1, 2 on old rung 2, 1 on old rung 3, 4 on old rung 4)', coalesce(v_disp, 'none');

  RAISE NOTICE 'CA_0789 post-verify OK: revision % approved/parked (v2, is_current=false), draft season -> new, open season -> previous.', v_new;
END $$;

COMMIT;
