-- Migration CA_PENDING_evidence_unique_per_season: one stored quote per page, number AND SEASON
--
-- NOT NUMBERED AND NOT APPLIED. Take a slot, rename to migrations/CA_NNNN_evidence_unique_per_season.sql, replace CA_PENDING
--   in this file, dry-run, apply.
-- WHY (DE-326, 2026-12-28): uq_pce_pol_topic_url_idx is unique on (politician_id, topic_id, source_url, snippet_index), without
--   the season. When Season 1 or 2 already stored a page, the Season 3 quote from that page was dropped by ON CONFLICT DO NOTHING.
--   17 people on one topic had a position and no quote; they were repaired by hand.
-- WHAT: adds uq_pce_pol_topic_season_url_idx with season_id, drops the old index. No row changes.
--   NULLS NOT DISTINCT: season_id is nullable, and two rows without a season must still count as the same row.
-- 🔴 ORDER: the code of the same PR must be merged AND deployed first. Older code names the old column list in ON CONFLICT and
--   fails with 42P10 after this runs (it fails loudly and rolls back; merge origin/master into that worktree).
-- OLD INDEX, for a rollback (possible only while no page is stored in two seasons under one number):
--   CREATE UNIQUE INDEX uq_pce_pol_topic_url_idx
--     ON inform.politician_context_evidence USING btree (politician_id, topic_id, source_url, snippet_index);
-- Idempotent.

BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_pce_pol_topic_season_url_idx
  ON inform.politician_context_evidence (politician_id, topic_id, season_id, source_url, snippet_index) NULLS NOT DISTINCT;
DROP INDEX IF EXISTS inform.uq_pce_pol_topic_url_idx;

DO $$
DECLARE
  v_before bigint;
  v_after  bigint;
  v_n      int;
  v_refused boolean := false;
  r record;
BEGIN
  SELECT count(*) INTO v_before FROM inform.politician_context_evidence;

  -- Control 1: a page stored for one season can be stored for another season of the same person and topic.
  SELECT e.politician_id, e.topic_id, e.source_url, e.snippet_index, c.season_id AS other_season INTO r
    FROM inform.politician_context_evidence e
    JOIN inform.politician_context c ON c.politician_id = e.politician_id AND c.topic_id = e.topic_id AND c.season_id <> e.season_id
   WHERE NOT EXISTS (SELECT 1 FROM inform.politician_context_evidence x
                      WHERE x.politician_id = e.politician_id AND x.topic_id = e.topic_id AND x.season_id = c.season_id
                        AND x.source_url = e.source_url AND x.snippet_index = e.snippet_index)
   LIMIT 1;
  IF r.politician_id IS NULL THEN RAISE EXCEPTION 'CA_PENDING: no pair with two seasons, so the control tested nothing'; END IF;
  INSERT INTO inform.politician_context_evidence (politician_id, topic_id, season_id, source_url, snippet, snippet_index, batch_id)
  VALUES (r.politician_id, r.topic_id, r.other_season, r.source_url, 'control', r.snippet_index, 'evidence-season-control')
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_PENDING: a quote for another season was still dropped'; END IF;

  -- Control 2: the same page and number a second time in ONE season is still refused.
  BEGIN
    INSERT INTO inform.politician_context_evidence (politician_id, topic_id, season_id, source_url, snippet, snippet_index, batch_id)
    VALUES (r.politician_id, r.topic_id, r.other_season, r.source_url, 'control', r.snippet_index, 'evidence-season-control');
  EXCEPTION WHEN unique_violation THEN v_refused := true;
  END;
  IF NOT v_refused THEN RAISE EXCEPTION 'CA_PENDING: a repeat inside one season was accepted'; END IF;

  DELETE FROM inform.politician_context_evidence WHERE batch_id = 'evidence-season-control' AND snippet = 'control'
     AND politician_id = r.politician_id AND topic_id = r.topic_id;
  SELECT count(*) INTO v_after FROM inform.politician_context_evidence;
  IF v_after <> v_before THEN RAISE EXCEPTION 'CA_PENDING: % rows before, % after', v_before, v_after; END IF;
  IF to_regclass('inform.uq_pce_pol_topic_url_idx') IS NOT NULL THEN RAISE EXCEPTION 'CA_PENDING: the old index is still there'; END IF;
  RAISE NOTICE 'CA_PENDING: % rows, unchanged; one quote per page, number and season', v_after;
END $$;

COMMIT;
