-- CC_0618: make the 8 PostGIS-calling functions survive PostGIS moving out of `public`
--
-- WHY
-- ---
-- Supabase Support replied to our ticket about `rls_disabled_in_public` on
-- `public.spatial_ref_sys` (see CC_0617). Their answer: they do not recommend changing grants on
-- PostGIS objects. The supported fix is to move the whole extension to the `extensions` schema,
-- which the Data API does not expose, so the advisory clears at the root. They offered to do the
-- move IN PLACE — no DROP, no re-CREATE, no restart — on written confirmation that we have
-- "checked and updated any functions with a pinned search_path".
--
-- This migration is what makes that sentence true. It changes NOTHING about what PostGIS is or
-- where it lives. It only removes our dependence on WHERE it lives.
--
-- 🔴 WHY THIS CANNOT WAIT UNTIL AFTER THE MOVE, AND CANNOT BE DONE AS `extensions.ST_*`
-- ------------------------------------------------------------------------------------
-- Qualify to `extensions.ST_Covers` now and the functions break immediately: that schema has no
-- PostGIS yet. Qualify after the move and address search is down for the gap. Neither is needed.
-- A BARE name plus a pinned path of `extensions, public` resolves through `public` today and
-- through `extensions` after the move. It is correct on BOTH sides, so there is no window and no
-- ordering dependency on Supabase's clock.
--
-- WHAT WAS MEASURED ON PRODUCTION, 2026-12-16 (read-only, project kxsdzaojfaibhuzmclfq)
-- ------------------------------------------------------------------------------------
--   postgis 3.3.7, installed in `public`, owner supabase_admin, extrelocatable = FALSE
--     -> `ALTER EXTENSION postgis SET SCHEMA extensions` CANNOT work. That is why the
--        self-service path is drop-and-recreate, and why their in-place offer is worth taking.
--   NO role here pins a search_path: not ev_api, anon, authenticated, service_role, postgres or
--     authenticator. The effective path is the built-in `"$user", public`. No database-level
--     default exists either (pg_db_role_setting rows with setrole = 0: 0).
--   anon, authenticated, ev_api and service_role ALREADY hold USAGE on `extensions`.
--   anon and authenticated hold NO CREATE on `public` or `extensions`.
--     -> widening a SECURITY DEFINER path to include `public` is not a hijack risk here. That
--        measurement, not an assumption, is what makes the interim path below acceptable.
--   cron: 19 jobs, 0 call PostGIS (control: 8 of 19 matched a known token, so the 0 is real).
--   Objects that bind to PostGIS BY OID and therefore need nothing: 6 geometry tables, 6 GiST
--     indexes, 1 view (essentials.geofence_child_county), the `geometry` type, and CC_0617's
--     `ev_refuse_api_writes` trigger. All follow the extension automatically.
--
-- THE PRE-IMAGE THIS FILE OVERWRITES
-- ----------------------------------
-- All 8 functions currently carry `SET search_path TO ''` and schema-qualify every PostGIS
-- reference as `public.…`. md5 of pg_get_functiondef(), production, 2026-12-16:
--
--   connect.local_districts_at_point              8694cfba6ef6db42d39d303de635e31f   1 ref
--   connect.resolve_congressional_2026_at_point   aa5c37feb897a676e706e05fae622422   4 refs
--   connect.resolve_jurisdiction_at_point         e2315397360f0195ec3f52abff4658a3   9 refs
--   connect.resolve_user_local_officials          059ffb89da59d98b0d2cc2e8482c9a24   4 refs
--   essentials.boundary_extent_4326               ac3374feeb4f928eb1add263c41b7700   4 refs
--   essentials.log_boundary_change                a2b476a0ba888ff088d3e98bc523d5b9   3 refs
--   essentials.resolve_user_districts             df864d67e01587efb0502f58bbe3f645   3 refs
--   inform.basic_location_needs_confirmation      41730a365244810ebfd951a77a4ee280   5 refs
--                                                                                   ------
--                                                                                   33 refs
--
-- Those 33 occurrences were classified exhaustively, with a scan that cannot skip adjacent
-- matches (string_to_array, not a regex with trailing context — the regex undercounted by 2):
--
--   27  `public.ST_*`            a PostGIS function call
--    4  `public.geometry`        a type in a DECLARE block
--    1  `OPERATOR(public.&&)`    the PostGIS bounding-box operator, in
--                                inform.basic_location_needs_confirmation
--    1  a COMMENT reading "public. prefix required; PostGIS installs into public schema in this
--                          Supabase project." in connect.resolve_user_local_officials
--   --
--   33  and 27+4+1+1 reconciles exactly with the raw count of the string `public.`
--
-- 🔴 THE OPERATOR IS WHY THE EXHAUSTIVE SCAN WAS WORTH RUNNING. A substitution targeting only
--    `public.ST_*` and `public.geometry` — the obvious rule, and the one the first measurement
--    suggested — would have left `OPERATOR(public.&&)` in place and shipped a live breakage into
--    inform.basic_location_needs_confirmation. It was found only by chasing a count that
--    disagreed by 2. A count of matching rows is not a claim about WHICH row.
--
-- 🔴 AND THE COMMENT IS WHY A BLANKET `replace(def,'public.','')` WAS REFUSED. It would have
--    turned a true sentence into " prefix required; PostGIS installs into  schema…". This file
--    replaces that comment with one that is true after the move.
--
-- NOT IN SCOPE, DELIBERATELY
-- --------------------------
-- 🔴 PostgREST does NOT inherit any of this. Its extra search path is a role setting on
--    `authenticator`, measured 2026-12-16 as:
--      public,connect,empower,inform,validation_quests,treasury
--    `extensions` is NOT in it. That setting is Supabase-managed and a change to it needs a
--    PostgREST config reload, so it belongs in the reply to Support, not in a migration of ours.
--    It does not block the move: the only database functions that use PostGIS are these 8, and
--    after this file each pins its own path, so no RPC depends on PostgREST's path for PostGIS.
-- 🔴 `btree_gist` is also installed in `public` and also owned by supabase_admin. It raises no
--    advisory. Ask Support to move it in the same pass; we cannot.
-- ⚠ `ALTER ROLE … SET` applies at SESSION START. The Render API holds a long-lived pool, so the
--    new ev_api path reaches it only after the pool reconnects. RESTART THE API AFTER APPLYING
--    AND BEFORE SUPABASE MOVES THE EXTENSION.
-- ⚠ Two script headers still describe the old world and are not touched here:
--    check-postgis-spatial-ref-guard.mjs and check-spatial-ref-baseline.mjs. The second reads
--    `public.spatial_ref_sys` BY NAME and will go red the moment the extension moves.
-- ⚠ ev-cto decision 0006 accepted this exposure because the repair was out of reach. It is no
--    longer out of reach. Re-opening 0006 is the founder's call; this file does not re-open it
--    and does not weaken the guard.
--
-- AFTERWARDS
-- ----------
-- Once the move is done, the interim path can be tightened from `extensions, public` to
-- `extensions` alone. `extensions` is owned by postgres and neither anon nor authenticated can
-- create in it, so that end state restores the full hardening that `search_path TO ''` gave.
-- That is a separate migration, after the move, with its own verification.
--
-- ROLLBACK
-- --------
-- Mechanical, and the inverse of what the DO block below does:
--   -- for each of the 8: re-prefix every bare ST_*, `geometry` declaration and OPERATOR(&&)
--   -- with `public.`, restore the comment, and set `SET search_path TO ''`.
--   ALTER ROLE ev_api   RESET search_path;
--   ALTER ROLE postgres RESET search_path;
-- The 8 pre-image md5 values above are the check: a correct rollback reproduces them exactly.

BEGIN;

-- ---------------------------------------------------------------------------------------------
-- Pre-image and behaviour sample, captured inside this transaction so gate B compares like
-- with like. A temp table, so nothing is created in public.
-- ---------------------------------------------------------------------------------------------
CREATE TEMP TABLE cc0618_pre ON COMMIT DROP AS
SELECT p.oid                                         AS fn_oid,
       n.nspname || '.' || p.proname                 AS fn,
       pg_get_functiondef(p.oid)                     AS def_before,
       md5(pg_get_functiondef(p.oid))                AS md5_before,
       p.proacl::text                                AS acl_before,
       (SELECT count(*) FROM regexp_matches(p.prosrc, 'public\.', 'g')) AS public_refs_before
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname || '.' || p.proname IN (
  'connect.local_districts_at_point',
  'connect.resolve_congressional_2026_at_point',
  'connect.resolve_jurisdiction_at_point',
  'connect.resolve_user_local_officials',
  'essentials.boundary_extent_4326',
  'essentials.log_boundary_change',
  'essentials.resolve_user_districts',
  'inform.basic_location_needs_confirmation'
);

CREATE TEMP TABLE cc0618_behaviour ON COMMIT DROP AS
SELECT connect.resolve_jurisdiction_at_point(34.0537, -118.2428) AS jurisdiction_before,
       public.ST_AsText(
         essentials.boundary_extent_4326(
           public.ST_SetSRID(public.ST_MakePoint(-118.2428, 34.0537), 4326))) AS extent_before;

-- ---------------------------------------------------------------------------------------------
-- The rewrite. The new body is DERIVED from what is deployed, never transcribed by hand: 17 KB
-- of plpgsql retyped into a migration is a worse risk than the one this file is closing.
-- ---------------------------------------------------------------------------------------------
DO $rewrite$
DECLARE
  k_old_comment CONSTANT text :=
    '-- public. prefix required; PostGIS installs into public schema in this Supabase project.';
  k_new_comment CONSTANT text :=
    '-- No schema prefix on purpose: this function pins search_path, so PostGIS resolves wherever'
    || E'\n  -- the extension lives. See CC_0618.';
  r        RECORD;
  v_new    text;
  v_left   int;
  v_done   int := 0;
BEGIN
  FOR r IN SELECT * FROM cc0618_pre ORDER BY fn LOOP

    IF position('SET search_path TO ''''' IN r.def_before) = 0 THEN
      RAISE EXCEPTION 'CC_0618: % does not carry the expected empty pinned search_path. Pre-image moved; re-measure before applying.', r.fn;
    END IF;

    v_new := r.def_before;
    v_new := replace(v_new, k_old_comment, k_new_comment);          -- 1 site, 1 function
    v_new := replace(v_new, 'OPERATOR(public.&&)', 'OPERATOR(&&)'); -- 1 site, 1 function
    v_new := regexp_replace(v_new, 'public\.(ST_[A-Za-z0-9_]+)', '\1', 'g');
    v_new := regexp_replace(v_new, 'public\.(geometry)\M',        '\1', 'g');
    v_new := replace(v_new, 'SET search_path TO ''''',
                            'SET search_path TO extensions, public');

    SELECT count(*) INTO v_left FROM regexp_matches(v_new, 'public\.', 'g');
    IF v_left <> 0 THEN
      RAISE EXCEPTION 'CC_0618: % still carries % reference(s) to public. after rewrite. Refusing.', r.fn, v_left;
    END IF;

    EXECUTE v_new;
    v_done := v_done + 1;
  END LOOP;

  IF v_done <> 8 THEN
    RAISE EXCEPTION 'CC_0618: rewrote % functions, expected exactly 8.', v_done;
  END IF;
  RAISE NOTICE 'CC_0618: 8 function bodies rewritten from their deployed definitions.';
END;
$rewrite$;

-- ---------------------------------------------------------------------------------------------
-- The two login roles we own. This is what covers the 81 bare ST_* call sites in backend/src,
-- which the backend sends as ev_api over its own pool. anon / authenticated / authenticator are
-- deliberately NOT touched: a role-level setting does not survive SET ROLE, and PostgREST
-- overrides search_path per request anyway.
-- ---------------------------------------------------------------------------------------------
ALTER ROLE ev_api   SET search_path = "$user", public, extensions;
ALTER ROLE postgres SET search_path = "$user", public, extensions;

-- ---------------------------------------------------------------------------------------------
DO $gate_a$
DECLARE
  v_pinned int;
  v_dirty  int;
BEGIN
  SELECT count(*) INTO v_pinned
  FROM cc0618_pre c
  JOIN pg_proc p ON p.oid = c.fn_oid
  WHERE EXISTS (SELECT 1 FROM unnest(p.proconfig) cfg
                 WHERE cfg = 'search_path=extensions, public');

  SELECT count(*) INTO v_dirty
  FROM cc0618_pre c
  JOIN pg_proc p ON p.oid = c.fn_oid
  WHERE p.prosrc LIKE '%public.%';

  IF v_pinned <> 8 THEN
    RAISE EXCEPTION 'CC_0618 gate A: % of 8 functions carry the new pinned path.', v_pinned;
  END IF;
  IF v_dirty <> 0 THEN
    RAISE EXCEPTION 'CC_0618 gate A: % function(s) still reference public.', v_dirty;
  END IF;
  RAISE NOTICE 'CC_0618 gate A ok: 8 of 8 pinned to "extensions, public", 0 references to public. remain.';
END;
$gate_a$;

DO $gate_b$
DECLARE
  r            RECORD;
  v_norm_old   text;
  v_norm_new   text;
  v_jur_after  jsonb;
  v_ext_after  text;
  v_jur_before jsonb;
  v_ext_before text;
  k_new_comment CONSTANT text :=
    '-- No schema prefix on purpose: this function pins search_path, so PostGIS resolves wherever'
    || E'\n  -- the extension lives. See CC_0618.';
  k_old_comment CONSTANT text :=
    '-- public. prefix required; PostGIS installs into public schema in this Supabase project.';
BEGIN
  -- B1. Nothing changed except the intended sites. Normalise BOTH definitions by erasing the
  -- things this file is allowed to touch; what remains must be byte-identical. An accidental
  -- edit anywhere else in 17 KB of plpgsql fails here.
  FOR r IN SELECT c.fn, c.def_before, pg_get_functiondef(c.fn_oid) AS def_after
             FROM cc0618_pre c ORDER BY c.fn LOOP
    -- The SET line is matched by SHAPE, not by value: Postgres re-renders a pinned path when it
    -- stores it (`TO extensions, public` comes back as `TO 'extensions', 'public'`), so a
    -- literal match here would fail for a reason that is not a defect. Gate A pins the exact
    -- value; this gate pins everything else. The two are complementary, not redundant.
    v_norm_old := replace(r.def_before, k_old_comment, '<<COMMENT>>');
    v_norm_old := regexp_replace(v_norm_old, 'SET search_path TO [^\n]*', '<<PATH>>');
    v_norm_old := replace(v_norm_old, 'OPERATOR(public.&&)', '<<OP>>');
    v_norm_old := replace(v_norm_old, 'public.', '');

    v_norm_new := replace(r.def_after, k_new_comment, '<<COMMENT>>');
    v_norm_new := regexp_replace(v_norm_new, 'SET search_path TO [^\n]*', '<<PATH>>');
    v_norm_new := replace(v_norm_new, 'OPERATOR(&&)', '<<OP>>');

    IF v_norm_old IS DISTINCT FROM v_norm_new THEN
      RAISE EXCEPTION 'CC_0618 gate B1: % changed somewhere this migration did not intend. Rolled back.', r.fn;
    END IF;
  END LOOP;

  -- B2. Bare names actually resolve when the PostGIS schema is on the path. CREATE OR REPLACE
  -- does NOT prove this: plpgsql parses its SQL expressions lazily, so a body that compiles can
  -- still fail to resolve a name at first execution. The operator is the one that matters.
  PERFORM 1 WHERE ST_SetSRID(ST_MakePoint(-118.2428, 34.0537), 4326)
                  OPERATOR(&&)
                  ST_SetSRID(ST_MakePoint(-118.2428, 34.0537), 4326);

  -- B3. Behaviour is unchanged, with a positive control first: if the BEFORE value were null or
  -- empty, comparing it with the AFTER value would pass vacuously and prove nothing.
  SELECT jurisdiction_before, extent_before INTO v_jur_before, v_ext_before FROM cc0618_behaviour;

  IF v_jur_before IS NULL OR v_jur_before->>'state' IS NULL THEN
    RAISE EXCEPTION 'CC_0618 gate B3 CONTROL FAILED: the sample point resolved to nothing before the rewrite, so an equality test on it would prove nothing. Pick a point inside a boundary.';
  END IF;
  IF v_ext_before IS NULL THEN
    RAISE EXCEPTION 'CC_0618 gate B3 CONTROL FAILED: boundary_extent_4326 returned NULL before the rewrite.';
  END IF;

  v_jur_after := connect.resolve_jurisdiction_at_point(34.0537, -118.2428);
  v_ext_after := ST_AsText(essentials.boundary_extent_4326(
                   ST_SetSRID(ST_MakePoint(-118.2428, 34.0537), 4326)));

  IF v_jur_after IS DISTINCT FROM v_jur_before THEN
    RAISE EXCEPTION 'CC_0618 gate B3: resolve_jurisdiction_at_point changed its answer. before=% after=%', v_jur_before, v_jur_after;
  END IF;
  IF v_ext_after IS DISTINCT FROM v_ext_before THEN
    RAISE EXCEPTION 'CC_0618 gate B3: boundary_extent_4326 changed its answer.';
  END IF;

  RAISE NOTICE 'CC_0618 gate B ok (controls passed): only the intended sites changed in all 8; bare ST_* and bare OPERATOR(&&) resolve; both sampled functions return the same answer as before, and the before-values were non-empty.';
END;
$gate_b$;

DO $gate_c$
DECLARE
  v_acl_moved int;
  v_roles     int;
BEGIN
  SELECT count(*) INTO v_acl_moved
  FROM cc0618_pre c JOIN pg_proc p ON p.oid = c.fn_oid
  WHERE p.proacl::text IS DISTINCT FROM c.acl_before;

  IF v_acl_moved <> 0 THEN
    RAISE EXCEPTION 'CC_0618 gate C: CREATE OR REPLACE changed the ACL on % function(s).', v_acl_moved;
  END IF;

  SELECT count(*) INTO v_roles
  FROM pg_db_role_setting s
  JOIN pg_roles r ON r.oid = s.setrole
  CROSS JOIN LATERAL unnest(s.setconfig) cfg
  WHERE r.rolname IN ('ev_api','postgres')
    AND cfg LIKE 'search_path=%extensions%';

  IF v_roles <> 2 THEN
    RAISE EXCEPTION 'CC_0618 gate C: % of 2 roles carry extensions on their search_path.', v_roles;
  END IF;

  RAISE NOTICE 'CC_0618 gate C ok: 0 ACLs moved, 2 of 2 role search paths updated.';
  RAISE NOTICE 'CC_0618 REMAINING, NOT FIXED HERE: PostgREST db_extra_search_path has no "extensions" (Supabase-managed, needs a config reload); btree_gist is still in public; check-spatial-ref-baseline.mjs reads public.spatial_ref_sys by name and goes red when the extension moves. RESTART THE API so its pool picks up the new ev_api path BEFORE Supabase moves PostGIS.';
END;
$gate_c$;

COMMIT;
