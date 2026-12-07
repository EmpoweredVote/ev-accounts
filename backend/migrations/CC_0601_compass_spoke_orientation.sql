-- CC_0601_compass_spoke_orientation.sql
-- Per-user, per-topic compass spoke orientation (flipped or not), stored apart from answers.
--
-- Orientation used to live on inform.compass_responses.inverted. That column is dead data:
-- compass_responses is unique on (user_id, topic_id, season_id), so anything stored on an
-- answer row belongs to one season and is re-randomised at the next rollover. A spoke a user
-- flipped by hand would silently un-flip itself. Orientation is a standing setting, not an
-- answer, so it gets its own table.
--
-- SHAPE NOTES:
--
-- 🔴 THERE IS NO SEASON COLUMN, AND THAT IS THE POINT. Keyed on (owner_id, topic_id) alone, a
-- row survives every season rollover untouched. Adding season_id here would rebuild the exact
-- bug this table exists to fix.
--
-- THERE IS NO FK ON topic_id, matching 1849_compass_user_lenses.sql. A retired topic's
-- orientation row is harmless — nothing reads it — and a cascade from the topics table would
-- delete rows for a reason that has nothing to do with orientation. owner_id does cascade
-- from public.users: that row IS the user's data and goes when the user goes.
--
-- PROTECTION IS TWO DIFFERENT THINGS AGAINST TWO DIFFERENT CALLERS, AND NEITHER COVERS
-- FOR THE OTHER.
--
--   Against the backend's own pool: the `WHERE owner_id = $1` predicate on every statement
--   in compassSpokeOrientationService.ts. ev_api carries rolbypassrls, so RLS is not in the
--   path at all there. Remove that predicate and nothing else stops a read reaching another
--   user's rows.
--
--   Against PostgREST (anon / authenticated): RLS, enabled here with no policies — default
--   deny. 🔴 DO NOT READ "ev_api bypasses RLS" AS LICENCE TO DROP IT, which is how an
--   earlier draft of this header read. CC_0511 measured the `essentials` schema on prod
--   (2026-11-20) and found ALTER DEFAULT PRIVILEGES there granting `anon` and
--   `authenticated` SELECT on every new table, before that file said a word — so in that
--   schema RLS is the only belt, and a table is anon-readable from the moment CREATE TABLE
--   returns.
--
--   `inform` measured differently, on prod, 2026-12-07, against
--   inform.compass_user_lens_history (CC_0468's table, created the same way — no hand-written
--   grant): `ev_api` holds SELECT,INSERT,UPDATE,DELETE; `anon` and `authenticated` hold
--   NOTHING. So on today's prod the missing grant and RLS agree, and either alone would do.
--   ⚠ THAT IS A MEASUREMENT, NOT A GUARANTEE: a default privilege is schema-wide state that
--   anyone can change, and nothing errors when it does. Keep both. The verification block at
--   the bottom re-measures at apply time and warns if a PostgREST role holds anything here —
--   read what it prints rather than trusting this paragraph's date.
--
-- 🔴 NO GRANT IS WRITTEN HERE, DELIBERATELY. `ev_api` gets arwd on this table WITHOUT ANY
-- GRANT STATEMENT, because ALTER DEFAULT PRIVILEGES IN SCHEMA inform already grants it on new
-- tables CREATED BY `postgres` — the same way it reaches every other inform.compass_* table
-- (CC_0468 §5). A hand-written GRANT would work AND would hide a broken default, so the next
-- table created in this schema would come out unreadable and nobody would know why
-- (CC_0468 §5, CC_0511 §3). The verification block checks the default actually fired.
--
-- 🔴 "CREATED BY `postgres`" IS A CONDITION, NOT A FOOTNOTE, AND IT IS THE ONE MOST LIKELY TO
-- BE UNMET ON THIS VERY APPLY. Measured on prod 2026-12-07:
--
--     pg_default_acl, defaclnamespace = 'inform', defaclobjtype = 'r'
--       → defaclrole = postgres, defaclacl = {ev_api=arwd/postgres}
--
-- That is the ONLY default-ACL entry for tables in this schema — there is none for `anon` or
-- `authenticated` at all, which is why they end up with nothing (see the measurement above).
-- It is keyed on the CREATING role: apply this file as anyone but `postgres` and the default
-- does not fire, the new table comes out with no grant for ev_api, check (e) below WARNS
-- rather than aborting, and the migration "succeeds" leaving GET and PUT
-- /api/compass/orientation to 500 on every call. ⚠ The one DATABASE_URL on the author's
-- machine could not even dry-run this file ("permission denied for schema inform"), so the
-- role question is live, not theoretical. If check (e) warns, THIS is what it means: re-apply
-- as postgres. Do not answer it with a GRANT.
--
-- 🔴 NO POLICIES, which is the house precedent — RLS on, default deny, matching
-- inform.compass_user_lenses, compass_lenses, compass_lens_topics and CC_0468. A policy
-- would admit a read this product never makes, and would imply an anon/authenticated grant
-- that deliberately does not exist.
--
-- The primary key on (owner_id, topic_id) is also the ON CONFLICT target for the upsert.
--
-- Additive + idempotent (safe to re-run).

create table if not exists inform.compass_spoke_orientation (
  owner_id   uuid        not null references public.users(id) on delete cascade,
  topic_id   uuid        not null,
  inverted   boolean     not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, topic_id)
);
create index if not exists compass_spoke_orientation_owner_idx
  on inform.compass_spoke_orientation (owner_id);
alter table inform.compass_spoke_orientation enable row level security;

comment on table inform.compass_spoke_orientation is
  'Per-user spoke orientation, deliberately season-less so a hand flip survives every season rollover. '
  'Server-only: RLS on with no policies keeps PostgREST out, and the owner_id predicate on every '
  'statement in compassSpokeOrientationService.ts is what scopes the backend pool, which bypasses RLS. '
  'No GRANT is written by hand (ALTER DEFAULT PRIVILEGES in inform covers ev_api); topic_id is intentionally un-FKd.';


-- -----------------------------------------------------------------------------
-- Verification. Read-only. It ASSERTS what this file controls and WARNS about the
-- grants, which it deliberately does not write — the remedy for a missing or an
-- extra grant is a schema-level fix, not a line in this migration, and aborting
-- here would not make that fix any likelier to happen.
--
-- Each check answers one question and names it: a predicate of several conditions
-- fails for exactly one reason and prints none of them.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_pk   text;
  v_bad  text;
  v_n    int;
BEGIN
  -- (a) The table exists. Every check below reads it by regclass and would raise an
  --     unhelpful "relation does not exist" instead of saying what went wrong.
  IF to_regclass('inform.compass_spoke_orientation') IS NULL THEN
    RAISE EXCEPTION 'CC_0601: inform.compass_spoke_orientation was not created';
  END IF;

  -- (b) The primary key is (owner_id, topic_id), in that order. It is not decoration:
  --     it is the ON CONFLICT target of the service's upsert, so a different key — or
  --     one with season_id added back — makes every flip write throw 42P10, on a path
  --     the client swallows. The order matters too: the owner leads, so the key also
  --     serves the owner-scoped read.
  SELECT string_agg(a.attname, ', ' ORDER BY k.ord) INTO v_pk
    FROM pg_constraint c
    JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord) ON true
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
   WHERE c.conrelid = 'inform.compass_spoke_orientation'::regclass
     AND c.contype = 'p';
  IF v_pk IS DISTINCT FROM 'owner_id, topic_id' THEN
    RAISE EXCEPTION
      'CC_0601: the primary key is (%), expected (owner_id, topic_id) — the upsert''s '
      'ON CONFLICT target would not resolve and every spoke flip would fail to save',
      coalesce(v_pk, 'none');
  END IF;

  -- (c) The owner index exists. GET /compass/orientation reads WHERE owner_id = $1 on
  --     every compass load.
  SELECT count(*) INTO v_n
    FROM pg_class i
    JOIN pg_namespace n ON n.oid = i.relnamespace
   WHERE n.nspname = 'inform' AND i.relname = 'compass_spoke_orientation_owner_idx';
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'CC_0601: compass_spoke_orientation_owner_idx is missing';
  END IF;

  -- (d) RLS is on, and there are NO policies. Default deny, the house precedent. The
  --     two are opposite postures and look identical in relrowsecurity, so each is
  --     asserted on its own.
  IF NOT EXISTS (SELECT 1 FROM pg_class
                  WHERE oid = 'inform.compass_spoke_orientation'::regclass
                    AND relrowsecurity) THEN
    RAISE EXCEPTION
      'CC_0601: row-level security is NOT enabled — if inform''s default privileges grant '
      'anon/authenticated SELECT the way essentials'' do, this table is world-readable';
  END IF;

  SELECT count(*), string_agg(policyname, ', ') INTO v_n, v_bad
    FROM pg_policies
   WHERE schemaname = 'inform' AND tablename = 'compass_spoke_orientation';
  IF v_n <> 0 THEN
    RAISE EXCEPTION
      'CC_0601: expected 0 policies and found % (%). RLS here is default deny: ev_api '
      'bypasses RLS and is the only reader, so a policy admits a read this product never '
      'makes. If one is wanted, record the decision in this file''s header first', v_n, v_bad;
  END IF;

  -- (e) ev_api reached the table through ALTER DEFAULT PRIVILEGES, with no GRANT written
  --     here. 🔴 A WARNING, NOT AN EXCEPTION, AND THAT IS THE POINT: this check is what
  --     REPLACES the hand-written grant this file used to carry. The remedy for a miss is
  --     to repair the schema default, not to paper over it, and aborting the migration
  --     would not make that any likelier.
  --
  -- 🔴 IF THIS WARNS, STOP AND SAY SO BEFORE SHIPPING. It means GET and PUT
  --    /api/compass/orientation will 500 and every hand flip is lost on reload.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ev_api') THEN
    IF NOT (has_table_privilege('ev_api', 'inform.compass_spoke_orientation', 'SELECT')
        AND has_table_privilege('ev_api', 'inform.compass_spoke_orientation', 'INSERT')
        AND has_table_privilege('ev_api', 'inform.compass_spoke_orientation', 'UPDATE')
        AND has_table_privilege('ev_api', 'inform.compass_spoke_orientation', 'DELETE')) THEN
      RAISE WARNING
        'CC_0601: ev_api does NOT have arwd on inform.compass_spoke_orientation — '
        'ALTER DEFAULT PRIVILEGES IN SCHEMA inform did not apply. The orientation routes '
        'will 500. Fix the default privileges; do NOT paper over it with a hand-written GRANT.';
    END IF;
  ELSE
    RAISE WARNING 'CC_0601: no ev_api role here, so the default-privileges check did not run.';
  END IF;

  -- (f) And the measurement this file's header points at: whether inform's defaults handed
  --     anon or authenticated anything on this table. CC_0511 found exactly that in the
  --     essentials schema on prod (2026-11-20). A WARNING rather than an EXCEPTION, because
  --     a REVOKE here would fix one table and leave the schema default still firing on the
  --     next one — and because with RLS on and no policies the table is not exposed either
  --     way. Record what this prints: it is the evidence for which world this database is in.
  SELECT string_agg(g.r || ': ' || g.privs, '; ') INTO v_bad
    FROM (
      SELECT r,
             (SELECT string_agg(p, ',')
                FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE']) AS p
               WHERE has_table_privilege(r, 'inform.compass_spoke_orientation', p)) AS privs
        FROM unnest(ARRAY['anon','authenticated']) AS r
       WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r)
    ) g
   WHERE g.privs IS NOT NULL;
  IF v_bad IS NOT NULL THEN
    RAISE WARNING
      'CC_0601: a PostgREST role holds a grant on inform.compass_spoke_orientation (%). '
      'RLS with no policies is then the ONLY thing keeping this table out of the public API — '
      'exactly what CC_0511 measured in essentials. Do not drop RLS here, and treat the '
      'schema default as the thing to fix.', v_bad;
  ELSE
    RAISE NOTICE 'CC_0601: neither anon nor authenticated holds any grant on this table.';
  END IF;

  RAISE NOTICE 'CC_0601 OK: inform.compass_spoke_orientation created, primary key '
               '(owner_id, topic_id), owner index present, RLS on with no policies, '
               'no hand-written grant.';
END $$;
