-- CA_0780_four_rung_ladder_for_2020_election.sql
-- Author: Chris Andrews (CA_ namespace).
--
-- inform.admin_propose_topic_revision refused any ladder that does not have exactly five rungs. Chris Andrews ruled
-- a written exception to ladder.l10-five-rungs for 2020-election on 2026-12-22: four rungs, stored 1 to 4. The
-- function now takes four for that topic and five for every other. Nothing else in it changes.
--
-- Old value: the function body of CA_0016 (and what production held on 2026-12-22, read before writing this file).
-- To reverse: re-run the CREATE OR REPLACE in CA_0016.
-- CREATE OR REPLACE keeps the owner and the grants (postgres and service_role only).
-- APPLIED: 2026-12-22 on production, Chris Andrews said yes. Trial run first, rolled back.

BEGIN;

CREATE OR REPLACE FUNCTION inform.admin_propose_topic_revision(p_topic_key text, p_actor_id uuid, p_change_class text, p_title text, p_short_title text, p_question_text text, p_stances jsonb, p_rationale text, p_public_note text, p_review_ref text DEFAULT NULL::text, p_rung_map jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_topic_id     UUID;
  v_cur          inform.compass_topic_revisions%ROWTYPE;
  v_new_id       UUID;
  v_next_rev     INT;
  v_next_ver     INT;
  v_stance       JSONB;
  v_count        INT;
  v_size         INT;
  v_old_ladder   JSONB;
  v_new_ladder   JSONB;
BEGIN
  SELECT id INTO v_topic_id FROM inform.compass_topics WHERE topic_key = p_topic_key;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NO_SUCH_TOPIC: %', p_topic_key;
  END IF;

  SELECT * INTO v_cur FROM inform.compass_topic_revisions
  WHERE topic_id = v_topic_id AND is_current;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NO_CURRENT_REVISION: topic % has no current revision', p_topic_key;
  END IF;

  IF p_change_class NOT IN ('editorial', 'clarifying', 'substantive') THEN
    RAISE EXCEPTION 'BAD_CHANGE_CLASS: % (expected editorial|clarifying|substantive)', p_change_class;
  END IF;

  -- Five rungs, except the topics Chris Andrews ruled a written exception for (2020-election, 2026-12-22).
  -- backend/scripts/lib/ladderSize.ts holds the same list.
  v_size := CASE WHEN p_topic_key IN ('2020-election') THEN 4 ELSE 5 END;

  SELECT count(*) INTO v_count FROM jsonb_array_elements(p_stances);
  IF v_count <> v_size THEN
    RAISE EXCEPTION 'BAD_LADDER: % rungs supplied, expected exactly %', v_count, v_size;
  END IF;
  SELECT count(DISTINCT (e->>'value')::int) INTO v_count FROM jsonb_array_elements(p_stances) e;
  IF v_count <> v_size THEN
    RAISE EXCEPTION 'BAD_LADDER: rung values must be 1..% with no duplicates', v_size;
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_stances) e
    WHERE (e->>'value')::int NOT BETWEEN 1 AND v_size
       OR btrim(COALESCE(e->>'text', '')) = ''
  ) THEN
    RAISE EXCEPTION 'BAD_LADDER: each rung needs value 1..% and non-empty text', v_size;
  END IF;

  -- 🔴 THE FIX. Was `v_cur.revision + 1`, which collided with any retained
  -- rejected or superseded row. UNIQUE (topic_id, revision) covers all statuses.
  SELECT COALESCE(max(revision), 0) + 1 INTO v_next_rev
  FROM inform.compass_topic_revisions
  WHERE topic_id = v_topic_id;

  -- Unchanged and deliberately different: the public milestone follows the
  -- PUBLISHED lineage, so a refused proposal must not advance it.
  v_next_ver := CASE WHEN p_change_class = 'substantive'
                     THEN v_cur.version + 1
                     ELSE v_cur.version END;

  INSERT INTO inform.compass_topic_revisions (
    topic_id, revision, version, change_class,
    title, short_title, question_text,
    rationale, public_note, review_ref, rung_map,
    status, is_current, proposed_by
  ) VALUES (
    v_topic_id, v_next_rev, v_next_ver, p_change_class::inform.change_class,
    p_title, p_short_title, p_question_text,
    p_rationale, p_public_note, p_review_ref, p_rung_map,
    'draft', false, p_actor_id
  )
  RETURNING id INTO v_new_id;

  FOR v_stance IN SELECT * FROM jsonb_array_elements(p_stances)
  LOOP
    INSERT INTO inform.compass_stance_revisions (
      topic_revision_id, value, text, description, supporting_points, example_perspectives
    ) VALUES (
      v_new_id,
      (v_stance->>'value')::int,
      v_stance->>'text',
      v_stance->>'description',
      COALESCE(
        (SELECT array_agg(x) FROM jsonb_array_elements_text(
           COALESCE(v_stance->'supporting_points', '[]'::jsonb)) x), '{}'),
      COALESCE(
        (SELECT array_agg(x) FROM jsonb_array_elements_text(
           COALESCE(v_stance->'example_perspectives', '[]'::jsonb)) x), '{}')
    );
  END LOOP;

  v_old_ladder := inform.ladder_fingerprint(v_cur.id);
  v_new_ladder := inform.ladder_fingerprint(v_new_id);

  IF v_old_ladder = v_new_ladder AND p_rung_map IS NOT NULL THEN
    RAISE EXCEPTION 'RUNG_MAP_NOT_NEEDED: the ladder is byte-identical to revision %, so a rung map would be noise', v_cur.revision;
  END IF;
  IF v_old_ladder <> v_new_ladder AND p_rung_map IS NULL THEN
    RAISE EXCEPTION 'RUNG_MAP_REQUIRED: the ladder changed, so every rung needs a disposition (identity, a new rung, or invalidated). See ADR 0004 sec 4.';
  END IF;

  RETURN v_new_id;
END;
$function$;

-- Post-verify. Each probe runs in a block that is always undone, so no revision is left behind.
DO $$
DECLARE
  v_before bigint;
  v_after  bigint;
  v_five   jsonb := (SELECT jsonb_agg(jsonb_build_object('value', g, 'text', 'probe ' || g)) FROM generate_series(1, 5) g);
  v_four   jsonb := (SELECT jsonb_agg(jsonb_build_object('value', g, 'text', 'probe ' || g)) FROM generate_series(1, 4) g);
  v_map    jsonb := '{"1":1,"2":2,"3":2,"4":3,"5":4}';
  v_case   record;
  v_got    text;
BEGIN
  SELECT count(*) INTO v_before FROM inform.compass_topic_revisions;
  FOR v_case IN
    SELECT * FROM (VALUES
      ('2020-election', v_four, 'ACCEPTED'),
      ('2020-election', v_five, 'BAD_LADDER%'),
      ('gun-policy',    v_five, 'ACCEPTED'),
      ('gun-policy',    v_four, 'BAD_LADDER%')) x(topic, ladder, want)
  LOOP
    BEGIN
      PERFORM inform.admin_propose_topic_revision(v_case.topic, NULL, 'substantive', 'probe', 'probe', 'probe?',
                                                  v_case.ladder, 'probe', 'probe', NULL, v_map);
      RAISE EXCEPTION 'ACCEPTED';
    EXCEPTION WHEN raise_exception THEN
      v_got := SQLERRM;
    WHEN unique_violation THEN
      -- The topic already has an open revision. That is refused at the INSERT, after the ladder checks passed.
      v_got := 'ACCEPTED';
    END;
    IF v_got NOT LIKE v_case.want THEN
      RAISE EXCEPTION 'CA_0780: % with % rungs gave "%", wanted %',
        v_case.topic, jsonb_array_length(v_case.ladder), v_got, v_case.want;
    END IF;
  END LOOP;
  SELECT count(*) INTO v_after FROM inform.compass_topic_revisions;
  IF v_after <> v_before THEN RAISE EXCEPTION 'CA_0780: a probe left a revision behind'; END IF;
  RAISE NOTICE 'CA_0780 OK: four rungs for 2020-election only; five for the rest';
END $$;

COMMIT;
