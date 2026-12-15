-- CA_0740_season_readiness.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-12 (stance-skills project 2,
-- Task 10: "inform.season_readiness table (project 2 Task 10)").
-- NOT APPLIED. Dry-run only (scripts/dry-run-migration.mjs). The apply waits for Chris's yes, and must land before the
-- route change deploys: from that deploy, POST /admin/seasons/draft/:id/open refuses every open until this table exists.
-- Controls watched failing in the dry run (one change each): REVOKE removed (ev_api UPDATE), ev_api granted DELETE,
-- RLS not enabled, anon granted SELECT, a SELECT policy also naming authenticated, ev_api granted SELECT without INSERT.
--
-- =============================================================================
-- CA_0740: inform.season_readiness — the readiness record the open-season guard checks
-- =============================================================================
-- WHY: spec docs/superpowers/specs/2026-12-12-stance-skills-running-without-chris-design.md §9.3. When every topic of
-- the draft season is ready, `npm run season:ready -- --write-record` (backend/scripts/season-ready/) stores a record:
-- the season id, the sha256 of the SEASON.md page Chris read, the checks, and a snapshot of the season (per topic the
-- pinned revision id and the draft-season counts of outcomes and review rows by status). The open-season route
-- (src/routes/seasonsAdmin.ts, src/lib/seasonReadiness.ts) re-reads the same snapshot at the press and refuses, with
-- every difference named, unless the newest record for the season still matches the database.
--
-- WHAT:
--   inform.season_readiness — append-only. RLS on, no policy for anon or authenticated (they hold no privilege at all).
--
-- GRANTS: every grant here is explicit: REVOKE ALL from PUBLIC, anon, authenticated and ev_api first, then GRANT ev_api
-- SELECT (the route's read) and INSERT (season:ready's write) only. Measured in the dry run on prod 2026-12-12, with the
-- REVOKE removed: anon and authenticated held nothing on a new `inform` table, but ev_api held UPDATE (the gate fired on
-- it), so `inform`'s default privileges give ev_api write access and the REVOKE is what removes it.
--   🔴 ev_api is denied UPDATE and DELETE on purpose: the record is evidence of what Chris approved. An UPDATE could
--   make a stale record match a changed database, and a DELETE could remove the record a refusal pointed at. A new
--   season:ready run writes a new record; the guard reads the newest (created_at DESC, id DESC).
-- ev_api is BYPASSRLS (1386_ev_api_role.sql); its SELECT and INSERT policies are still written so the table does not
-- depend on that attribute. Which role writes: season:ready connects with backend/.env's DATABASE_URL (postgres
-- locally, the owner; or ev_api, which holds INSERT). The route reads through src/lib/db.ts's pool (ev_api on Render).
--
-- OVERWRITES: nothing (new objects only).
-- IO: creates an empty table and its index; the gate reads pg_class, pg_policies and privilege functions only.
-- DRY RUN: node scripts/dry-run-migration.mjs migrations/CA_0740_season_readiness.sql   (from backend/)
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS inform.season_readiness (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id        uuid        NOT NULL REFERENCES inform.seasons(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  created_by       text        NOT NULL,
  season_md_sha256 text        NOT NULL,
  snapshot         jsonb       NOT NULL,
  checks           jsonb       NOT NULL
);

-- The guard's read: the newest record for one season.
CREATE INDEX IF NOT EXISTS season_readiness_season_created_idx
  ON inform.season_readiness (season_id, created_at DESC, id DESC);

COMMENT ON TABLE inform.season_readiness IS
  'Readiness records written by season:ready (CA_0740, spec 2026-12-12 §9.3). POST /admin/seasons/draft/:id/open '
  'refuses unless the newest record for the season still matches the database (src/lib/seasonReadiness.ts). '
  'Append-only: ev_api holds SELECT and INSERT only.';

REVOKE ALL ON inform.season_readiness FROM PUBLIC, anon, authenticated, ev_api;
GRANT SELECT, INSERT ON inform.season_readiness TO ev_api;

ALTER TABLE inform.season_readiness ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS season_readiness_ev_api_select ON inform.season_readiness;
CREATE POLICY season_readiness_ev_api_select ON inform.season_readiness
  FOR SELECT TO ev_api USING (true);
DROP POLICY IF EXISTS season_readiness_ev_api_insert ON inform.season_readiness;
CREATE POLICY season_readiness_ev_api_insert ON inform.season_readiness
  FOR INSERT TO ev_api WITH CHECK (true);

DO $$
DECLARE
  v_role text;
  v_priv text;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'inform.season_readiness'::regclass) THEN
    RAISE EXCEPTION 'CA_0740: RLS is not enabled on inform.season_readiness';
  END IF;

  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    FOREACH v_priv IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] LOOP
      IF has_table_privilege(v_role, 'inform.season_readiness', v_priv) THEN
        RAISE EXCEPTION 'CA_0740: % holds % on inform.season_readiness', v_role, v_priv;
      END IF;
    END LOOP;
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_policies
              WHERE schemaname = 'inform' AND tablename = 'season_readiness'
                AND roles && ARRAY['anon', 'authenticated', 'public']::name[]) THEN
    RAISE EXCEPTION 'CA_0740: a policy on inform.season_readiness names anon, authenticated or public';
  END IF;

  IF NOT (has_table_privilege('ev_api', 'inform.season_readiness', 'SELECT')
          AND has_table_privilege('ev_api', 'inform.season_readiness', 'INSERT')) THEN
    RAISE EXCEPTION 'CA_0740: ev_api lacks SELECT or INSERT on inform.season_readiness';
  END IF;
  FOREACH v_priv IN ARRAY ARRAY['UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] LOOP
    IF has_table_privilege('ev_api', 'inform.season_readiness', v_priv) THEN
      RAISE EXCEPTION 'CA_0740: ev_api holds % on inform.season_readiness (the record is append-only)', v_priv;
    END IF;
  END LOOP;

  RAISE NOTICE 'CA_0740: inform.season_readiness ready — RLS on; anon/authenticated nothing; ev_api SELECT, INSERT only';
END $$;

COMMIT;
