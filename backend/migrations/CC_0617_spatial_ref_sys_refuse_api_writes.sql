-- CC_0617: refuse every API-role write to public.spatial_ref_sys with a statement trigger
--
-- WHY
-- ---
-- Supabase emailed a CRITICAL security advisory for project kxsdzaojfaibhuzmclfq ("E.V Backend"),
-- issues as of 2026-12-12, lint `rls_disabled_in_public`:
--
--   "Anyone with your project URL can read, edit, and delete all data in this table because
--    Row-Level Security is not enabled."
--
-- It is the ONLY ERROR-level lint on the project. The other 181 are 147 INFO
-- `rls_enabled_no_policy` (deny-by-default, correct as-is) and 34 WARN.
--
-- The wording is accurate, and the dangerous half is the WRITE half. Measured against PRODUCTION
-- on 2026-12-15 through the live PostgREST endpoint, with the publishable key `sb_publishable_…`
-- — the key that ships in the browser bundle, so: anyone:
--
--   GET    /rest/v1/spatial_ref_sys?select=srid,auth_name&limit=2   -> 200, real EPSG rows
--   PATCH  /rest/v1/spatial_ref_sys?auth_name=eq.__nope…__          -> 204 ACCEPTED
--   CONTROL: GET /rest/v1/no_such_table_xyz                         -> 404 PGRST205
--   CONTROL: GET /rest/v1/users?select=display_name                 -> 200 []   (RLS holds)
--   CONTROL: PATCH /rest/v1/users?display_name=eq.__nope…__         -> 401 42501
--                                   "permission denied for table users"
--
-- 🔴 The PATCH control is the load-bearing one. `public.users` refused with 42501 through the same
--    key, the same schema and the same verb, so the 204 on spatial_ref_sys is a real acceptance
--    and not a probe that cannot see a refusal. The PATCH filter matched zero rows by
--    construction and a follow-up GET confirmed nothing changed.
--
-- WHAT IS AT RISK — DESTRUCTION, NOT PRIVACY
-- -------------------------------------------
-- `public.spatial_ref_sys` is PostGIS's own catalogue of coordinate reference systems: 8,500 rows
-- of EPSG definitions. It holds NO member data, no addresses, no accounts. Nobody learns anything
-- by reading it, and it is a published international standard.
--
-- 🔴🔴 But `anon` held DELETE **and TRUNCATE**, and one unauthenticated HTTP call could empty it.
--
-- ⚠ HOW MUCH THAT IS WORTH, HONESTLY — READ ev-cto DECISION 0006 BEFORE QUOTING THIS FILE.
-- ------------------------------------------------------------------------------------------
-- An earlier draft of this header said emptying the table "breaks address search and district
-- routing for everyone". THAT IS NOT TRUE TODAY, and the correction matters more than the claim.
--
-- The founder already measured this exposure and ACCEPTED it (ev-cto decision 0006, Option A) on
-- the ground that NOTHING LOAD-BEARING READS THIS TABLE. That is true by deliberate construction:
-- the live district lookups pin SRID 4326 with ST_SetSRID + ST_Covers/ST_Contains/ST_Intersects,
-- and those functions never touch spatial_ref_sys. Two patterns would break that — ST_Transform,
-- and a ::geography cast — and `backend/scripts/check-postgis-spatial-ref-guard.mjs` forbids both
-- across backend/src, supabase/migrations and backend/migrations, precisely so the risk stays
-- dormant. Confirmed on this branch: the guard exits 0.
--
-- So the accurate statement of what CC_0617 buys:
--   NOT "it stops the site breaking". Today an attacker emptying this table would break little.
--   IT CLOSES A LATENT HOLE, so the dormant risk cannot be woken by an unrelated future change.
--   Decision 0006's tripwire stops US introducing a read. It does nothing about the write grant
--   itself, and it is a lint over source text — it cannot see a read added by a dependency, a
--   PostgREST RPC, or a hand-run query. This trigger closes the write side directly.
--
-- 🟢 A CONSEQUENCE WORTH RAISING WITH THE FOUNDER, NOT ACTING ON HERE: decision 0006 forbids
--    ST_Transform and ::geography because anon could corrupt the table those read. With writes
--    refused, that premise no longer holds, so 0006 may be worth re-opening. ⛔ DO NOT weaken or
--    delete the guard on the strength of this file. Re-opening 0006 is the founder's call, it is
--    an ev-cto decision and not ours, and the guard stays until they make it.
--
-- Root cause: `postgis` is installed in `public` (the advisor also reports `extension_in_public`
-- for `postgis` and `btree_gist`), `supabase_admin` owns the table, and the extension's install
-- granted everything to every role. Every OTHER table in `public` has RLS on. This one is the
-- single exception, and it is the one we do not own.
--
-- 🔴🔴 WHY THIS IS A TRIGGER AND NOT THE OBVIOUS FIX
-- ---------------------------------------------------
-- All three obvious repairs were tested on prod 2026-12-15 in rolled-back transactions, and ALL
-- THREE are refused to us:
--
--   ALTER TABLE public.spatial_ref_sys ENABLE ROW LEVEL SECURITY
--     -> ERROR 42501: "must be owner of table spatial_ref_sys"   (owner is supabase_admin)
--   REVOKE ALL ON public.spatial_ref_sys FROM anon
--     -> DID NOT RAISE, AND DID NOTHING.
--   SET ROLE supabase_admin
--     -> ERROR: "permission denied to set role supabase_admin"
--
-- 🔴 THE REVOKE IS THE TRAP, AND IT COST THIS SESSION A WRONG ANSWER. Postgres does not error
--    when a REVOKE cannot revoke: it emits a NOTICE ("no privileges could be revoked for
--    spatial_ref_sys") and the statement SUCCEEDS. Only the grantor — supabase_admin — or a
--    superuser can take these grants back. An earlier draft of CC_0617 did the REVOKE, read
--    "it did not raise" as "it worked", and was reported as the fix. Measured properly, same
--    statement, privileges read before and after in one transaction:
--
--      connected_as=postgres  anon_DELETE_before=true
--      [REVOKE did not raise]
--      anon_DELETE_after=true  anon_TRUNCATE_after=true
--
--    That draft was caught ONLY by its own post-verify gate. Without the gate it would have
--    applied clean, logged green, closed the ticket, and left the hole wide open.
--
-- WHAT WE DO HOLD: the TRIGGER privilege. `postgres` has `t` in the table's ACL, so it may create
-- a trigger on a table it does not own. Proven on prod 2026-12-15, all four results in one
-- rolled-back transaction:
--
--   CONTROL, no trigger, as anon:  DELETE FROM spatial_ref_sys WHERE srid=4326  -> SUCCEEDED
--            (so the hole is real and the probe can see a success — not blind)
--   with trigger, as anon:          TRUNCATE spatial_ref_sys                     -> BLOCKED
--   with trigger, as authenticated: UPDATE  spatial_ref_sys                      -> BLOCKED
--   CONTROL, with trigger, as postgres: UPDATE spatial_ref_sys                   -> ALLOWED
--            (so PostGIS upgrades and any legitimate maintainer still get through)
--
-- 🔴 THE OLD VALUE, RECORDED BECAUSE THIS FILE CHANGES WHAT THOSE ROLES CAN DO
-- ----------------------------------------------------------------------------
-- Measured read-only on prod 2026-12-15. Server: PostgreSQL 17.6.
-- This file revokes nothing, so the ACL below is UNCHANGED by it; the trigger is what bites.
--
--   relrowsecurity = false
--   relacl = {supabase_admin=arwdDxtm/supabase_admin,
--             postgres=arwdDxtm/supabase_admin,
--             anon=arwdDxtm/supabase_admin,
--             authenticated=arwdDxtm/supabase_admin,
--             service_role=arwdDxtm/supabase_admin,
--             =r/supabase_admin}
--
--   (a=INSERT r=SELECT w=UPDATE d=DELETE D=TRUNCATE x=REFERENCES t=TRIGGER m=MAINTAIN;
--    the trailing `=r` is PUBLIC holding SELECT. Every grant was made BY supabase_admin.)
--
-- To undo this migration completely:
--   DROP TRIGGER IF EXISTS ev_refuse_api_writes ON public.spatial_ref_sys;
--   DROP FUNCTION IF EXISTS essentials.refuse_spatial_ref_sys_api_write();
--
-- WHAT THIS FILE DOES
-- -------------------
-- A BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE statement trigger that RAISEs when the current
-- role is `anon` or `authenticated` — the two roles PostgREST switches into, and the only two an
-- outsider can reach. Reads are untouched, so every geometry transform keeps working.
--
-- 🔴 It is a DENY-LIST on purpose. An allow-list would risk refusing `supabase_admin` during a
--    PostGIS extension upgrade, which writes this table. Breaking PostGIS upgrades to close a
--    denial-of-service hole would be a worse trade than the hole.
--
-- The function is SECURITY INVOKER (the default) deliberately: a DEFINER function here would add
-- an `anon_security_definer_function_executable` lint and gain nothing. It lives in `essentials`,
-- not `public`, and pins its search_path so it adds no `function_search_path_mutable` lint.
--
-- ⚠ WHAT THIS FILE DOES NOT DO — STATED PLAINLY SO NOBODY IS SURPRISED
-- ---------------------------------------------------------------------
-- IT WILL NOT CLEAR THE ADVISORY EMAIL. `rls_disabled_in_public` keys on `relrowsecurity`, which
-- only the table's owner can change. The advisor will keep reporting ERROR on this table after
-- this file is applied. What it removes is the destructive capability — the thing the email is
-- actually warning about. The fix that silences Supabase and the fix that closes the hole are not
-- the same fix, and only the second one is ours to perform.
--
-- ⚠ A future `postgis` extension upgrade runs as supabase_admin and MAY DROP THIS TRIGGER along
--   with the table it rebuilds. Re-run gate B's probe after any PostGIS upgrade.
--
-- ▶ The real fix is still owed by Supabase support: enable RLS, or revoke the grants, as the
--   owner. This trigger is the mitigation we can apply today, not a reason to drop the ticket.
--
-- HOW THIS RELATES TO CA_0744 (Chris Andrews, 2026-12-14) — READ THAT FILE TOO
-- -----------------------------------------------------------------------------
-- CA_0744 revoked TRUNCATE, MAINTAIN, TRIGGER and REFERENCES from `anon` and `authenticated`
-- across "the 55 relations owned by `postgres`". That scope is exact, and it EXCLUDES this table,
-- which `supabase_admin` owns — the revoke would have silently done nothing here, as proven
-- above. CC_0617 covers that gap by the only means available, and the two files together are the
-- whole fix. CA_0745 closed the root cause for NEW tables (default privileges).
--
-- One difference worth keeping straight: CA_0744 reasoned that TRUNCATE "is not reachable today,
-- because the Supabase data API has no truncate call". True there. NOT true here — PostgREST
-- does expose DELETE and PATCH, and both were measured reaching this table before this file.
-- The exposure CC_0617 closes was live, not theoretical.
--
-- A sweep for the same blind spot (relations NOT owned by `postgres` that browser roles can
-- write), run on prod 2026-12-15, found ten and cleared all but this one:
--   net._http_response, net.http_request_queue   -> schema NOT exposed by PostgREST (HTTP 406)
--   public.geometry_columns, geography_columns   -> exposed, but structurally unwritable
--                                                   (0A000 / 55000: not auto-updatable views)
--   cron.job_run_details, realtime.messages,
--   storage.buckets / buckets_analytics / objects -> RLS enabled, policies are the belt
--
-- APPLY
-- -----
-- 🔴 DDL, so it is applied as `postgres` through the Supabase MCP, not as `ev_api` (which cannot
--    do DDL). Idempotent: CREATE OR REPLACE plus DROP TRIGGER IF EXISTS.
--
-- Author: Chris Cantrell <chris@empowered.vote>
-- Slot:   CC_0617, reserved from the allocator 2026-12-15.

BEGIN;

CREATE OR REPLACE FUNCTION essentials.refuse_spatial_ref_sys_api_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  -- Deny-list, not allow-list. See the header: an allow-list could refuse supabase_admin
  -- during a PostGIS upgrade.
  IF current_user IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION
      'public.spatial_ref_sys is read-only for API roles (attempted by %). It is the PostGIS SRID catalogue; writing it breaks every geometry transform. See migration CC_0617.',
      current_user
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NULL;  -- ignored for a BEFORE ... FOR EACH STATEMENT trigger
END;
$fn$;

COMMENT ON FUNCTION essentials.refuse_spatial_ref_sys_api_write() IS
  'CC_0617: refuses writes to public.spatial_ref_sys from the PostgREST roles anon and authenticated. We cannot enable RLS or revoke the grants on that table because supabase_admin owns it; the TRIGGER privilege is the only lever postgres holds.';

DROP TRIGGER IF EXISTS ev_refuse_api_writes ON public.spatial_ref_sys;

CREATE TRIGGER ev_refuse_api_writes
  BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE
  ON public.spatial_ref_sys
  FOR EACH STATEMENT
  EXECUTE FUNCTION essentials.refuse_spatial_ref_sys_api_write();

-- Gate A — the trigger exists, on the table this file names.
DO $gate_a$
DECLARE v_rel oid := to_regclass('public.spatial_ref_sys'); v_n integer;
BEGIN
  IF v_rel IS NULL THEN
    RAISE EXCEPTION 'CC_0617 gate A: public.spatial_ref_sys does not exist — refusing to read a verdict from a missing table';
  END IF;
  SELECT count(*) INTO v_n FROM pg_trigger
   WHERE tgrelid = v_rel AND tgname = 'ev_refuse_api_writes' AND NOT tgisinternal;
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'CC_0617 gate A: expected exactly 1 ev_refuse_api_writes trigger, found %', v_n;
  END IF;
  RAISE NOTICE 'CC_0617 gate A ok: trigger present on public.spatial_ref_sys';
END;
$gate_a$;

-- Gate B — the trigger actually BITES for the API roles, and actually LETS GO for everyone else.
-- 🔴 Both halves are needed. A trigger that refuses everybody would break PostGIS upgrades; a
--    trigger that refuses nobody is decoration. Each probe runs in a subtransaction and is rolled
--    back, so this gate writes nothing.
DO $gate_b$
DECLARE
  v_role     text;
  v_blocked  boolean;
  v_not_blocked text[] := '{}';
  v_control  boolean := false;
BEGIN
  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    EXECUTE format('SET LOCAL ROLE %I', v_role);
    v_blocked := false;
    BEGIN
      EXECUTE 'DELETE FROM public.spatial_ref_sys WHERE srid = 4326';
    EXCEPTION WHEN insufficient_privilege THEN
      v_blocked := true;
    WHEN OTHERS THEN
      v_blocked := true;
    END;
    RESET ROLE;
    IF NOT v_blocked THEN
      v_not_blocked := v_not_blocked || v_role;
    END IF;
  END LOOP;

  -- 🔴 POSITIVE CONTROL, and it is the half that is easy to forget: a legitimate writer must
  -- still get through on the SAME table and the SAME verb. If this says blocked, the trigger is
  -- too wide and the next PostGIS upgrade fails.
  BEGIN
    EXECUTE 'UPDATE public.spatial_ref_sys SET auth_name = auth_name WHERE srid = 4326';
    v_control := true;
    RAISE EXCEPTION 'CC_0617 control rollback';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'CC_0617 control rollback' THEN
      RAISE EXCEPTION 'CC_0617 gate B CONTROL FAILED: a privileged UPDATE on spatial_ref_sys was refused (%) — this trigger is too wide and would break PostGIS extension upgrades', SQLERRM;
    END IF;
  END;

  IF NOT v_control THEN
    RAISE EXCEPTION 'CC_0617 gate B CONTROL FAILED: the privileged UPDATE never ran, so the "blocked" results above prove nothing';
  END IF;

  IF array_length(v_not_blocked, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0617 gate B: the trigger did NOT refuse a DELETE made as %', v_not_blocked;
  END IF;

  RAISE NOTICE 'CC_0617 gate B ok (control passed): anon and authenticated are refused; a privileged writer is not. Both probes rolled back.';
END;
$gate_b$;

-- Gate C — the catalogue is intact, and the advisor's verdict is restated honestly.
DO $gate_c$
DECLARE v_rows bigint; v_rls boolean;
BEGIN
  SELECT count(*) INTO v_rows FROM public.spatial_ref_sys;
  IF v_rows < 8000 THEN
    RAISE EXCEPTION 'CC_0617 gate C: spatial_ref_sys holds only % rows — the SRID catalogue is damaged, geometry transforms are at risk', v_rows;
  END IF;
  SELECT relrowsecurity INTO v_rls FROM pg_class WHERE oid = to_regclass('public.spatial_ref_sys');

  RAISE NOTICE 'CC_0617 gate C ok: % SRID rows intact.', v_rows;
  RAISE NOTICE 'CC_0617 NOTE: relrowsecurity is still % and WILL NOT CHANGE — only supabase_admin can enable RLS. The rls_disabled_in_public advisory WILL KEEP FIRING. What is fixed: anon and authenticated can no longer insert, update, delete or truncate the SRID catalogue.', v_rls;
END;
$gate_c$;

COMMIT;
