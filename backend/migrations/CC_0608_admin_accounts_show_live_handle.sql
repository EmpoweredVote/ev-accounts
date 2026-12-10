-- CC_0608 — the admin accounts list shows the account's LIVE public handle
--
-- Author:  Chris Cantrell
-- Date:    2026-12-10
-- Slot:    reserved by `npm run steward -- slot CC` (never counted by hand)
--
-- WHY
-- ---
-- The admin accounts page prints `display_name` straight from this RPC, with no fallback
-- (`admin/src/pages/admin/AccountsPage.tsx`). This RPC reads `public.users.display_name`
-- and nothing else. That column is now a LEGACY COPY: no current write path fills it.
--
-- The public handle lives in three places, and NOTHING keeps them in step. Measured on
-- production 2026-12-10 — there is no trigger on `public.users`, on
-- `connect.connected_profiles` or on any `behavior` table that syncs a name:
--
--   behavior.pseudonyms               the name system of record (14 rows, from 2026-12-03)
--   connect.connected_profiles        written by behavior.change_pseudonym, the ONLY
--                                     supported way to change a public name
--   public.users.display_name         what this RPC reads. Almost nothing writes it.
--
-- Proved against the live catalogue, not inferred:
--   * `behavior.change_pseudonym` writes connected_profiles and behavior.pseudonyms,
--     and NEVER public.users.
--   * `signup_with_invite` (both overloads) writes connected_profiles and NEVER
--     public.users — despite a comment in backend/src/routes/auth.ts claiming it does.
--   * `complete_connect_flow` does carry a `-- Sync display_name to public.users` line,
--     but NO account has a `connect.verification_sessions` row, so it has never run.
--   * `PATCH /api/account/me` now answers 409 NAME_CHANGE_NOT_HERE and writes no name.
--
-- So the page drifts in two directions, and the second is worse than the first.
-- Measured over all 34 live accounts on 2026-12-10:
--
--   debra@empowered.vote        page shows: (blank)        real handle: EmpoweredDeb
--   testing@redfox.aleeas.com   page shows: TESTING-EMAIL  real handle: InventiveDewPanther
--
-- A BLANK IS VISIBLE. A STALE NAME IS NOT. The second row is the reason this is a
-- migration and not a one-cell backfill: writing `EmpoweredDeb` into `public.users` by
-- hand would fix the blank, leave the stale name, and leave the cause untouched.
--
-- The code already named this failure, in backend/src/lib/workosProvisionService.ts:
--   "A pseudonym also means no account reaches Connected tier nameless (watchlist #70)."
--
-- WHY NOT READ behavior.pseudonyms DIRECTLY
-- -----------------------------------------
-- Because it cannot be joined to a person outside the vault, by design.
-- `behavior.pseudonyms` is keyed on `pseudonym_id` and holds no `user_id`; the only link
-- is `id_vault.pseudonym_links`. The vault exists so that a real name cannot be tied to a
-- public one. `connect.connected_profiles.display_name` is the readable copy that
-- `change_pseudonym` keeps current, so this migration reads that and leaves the vault
-- alone. (`id_vault.pseudonyms_for_accounts` is the sanctioned resolver if a future
-- change needs the system of record; it is deliberately not used here.)
--
-- THIS CHANGES NO REAL NAME AND NO PRIVACY BOUNDARY.
-- `display_name` is the public pseudonym. The Connect `legal_name` is vaulted and is
-- still never returned by any admin route. Nothing here touches `id_vault`.
--
-- WHAT THIS MIGRATION OVERWRITES
-- ------------------------------
-- It replaces the body of `public.admin_list_accounts`. Three expressions change; the
-- rest of the function is byte-for-byte the definition that was live beforehand.
-- The overwritten values, verbatim, so the claim above can be checked again later:
--
--   1. in the SELECT list:
--        u.display_name,
--   2. in the COUNT(*) WHERE clause:
--        AND (p_search IS NULL OR u.display_name ILIKE '%' || p_search || '%' OR au.email ILIKE '%' || p_search || '%')
--   3. in the page WHERE clause:
--        AND (p_search IS NULL OR u.display_name ILIKE '%' || p_search || '%' OR au.email ILIKE '%' || p_search || '%')
--
-- Each becomes `COALESCE(cp.display_name, u.display_name)`. All three must change
-- together: fixing only the SELECT would display "EmpoweredDeb" on a page that still
-- cannot be searched for by that name.
--
-- The fallback direction matters. An Inform account has no `connected_profiles` row, so
-- `cp.display_name` is NULL for it and `u.display_name` is all there is. Connect handle
-- first, legacy column second.
--
-- Properties of the function that must SURVIVE the replace, recorded here so the
-- post-verify can assert them (measured 2026-12-10, before the change):
--   owner            = postgres
--   security         = SECURITY DEFINER
--   settings         = {search_path=public}
--   acl              = postgres=X/postgres | service_role=X/postgres
--
-- Idempotent: CREATE OR REPLACE. Safe to run twice.
-- No table or view is created in `public`. The post-verify uses one TEMP table, which
-- lives in `pg_temp` and disappears with the session.
--
-- 🔴 THE TEMP TABLE IS DROPPED BY ITS UNQUALIFIED NAME, AND MUST STAY THAT WAY.
-- An earlier draft wrote `DROP TABLE IF EXISTS pg_temp.cc0608_rpc;`. That is correct SQL and
-- `scripts/lib/migration-file-guards.mjs` refuses it: a DROP TABLE is allowed only when every
-- name it lists is UNQUALIFIED and appears in a CREATE TEMP TABLE in the same file, because a
-- qualified name is how this repo tells a temp table apart from a real one (1818/1819 dropped
-- `app_auth.sessions` and `app_auth.users` for real). Writing `pg_temp.` put this file in the
-- refused list and turned `ci ok` red. The unqualified drop resolves through `pg_temp` first
-- regardless, so nothing about the behaviour changed.

BEGIN;

CREATE OR REPLACE FUNCTION public.admin_list_accounts(
  p_search text DEFAULT NULL::text,
  p_tier text DEFAULT NULL::text,
  p_standing text DEFAULT NULL::text,
  p_page integer DEFAULT 1
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_limit constant int := 25;
    v_offset int;
    v_total int;
    v_pages int;
    v_accounts jsonb;
  BEGIN
    v_offset := (p_page - 1) * v_limit;

    SELECT COUNT(*)::int INTO v_total
    FROM public.users u
    JOIN auth.users au ON au.id = u.id
    LEFT JOIN connect.connected_profiles cp ON cp.user_id = u.id
    LEFT JOIN empower.empowered_profiles ep ON ep.user_id = u.id AND ep.is_active = true
    WHERE u.deleted_at IS NULL
      AND (p_search IS NULL OR COALESCE(cp.display_name, u.display_name) ILIKE '%' || p_search || '%' OR au.email ILIKE '%' || p_search || '%')
      AND (p_standing IS NULL OR cp.account_standing = p_standing)
      AND (
        p_tier IS NULL
        OR (p_tier = 'empowered' AND ep.user_id IS NOT NULL)
        OR (p_tier = 'connected' AND cp.user_id IS NOT NULL AND ep.user_id IS NULL)
        OR (p_tier = 'inform' AND cp.user_id IS NULL)
      );

    v_pages := GREATEST(1, CEIL(v_total::float / v_limit)::int);

    SELECT jsonb_agg(row_to_json(t))
    INTO v_accounts
    FROM (
      SELECT
        u.id,
        COALESCE(cp.display_name, u.display_name) AS display_name,
        au.email,
        u.created_at,
        cp.account_standing,
        cp.verification_status,
        CASE
          WHEN ep.user_id IS NOT NULL THEN 'empowered'
          WHEN cp.user_id IS NOT NULL THEN 'connected'
          ELSE 'inform'
        END AS tier
      FROM public.users u
      JOIN auth.users au ON au.id = u.id
      LEFT JOIN connect.connected_profiles cp ON cp.user_id = u.id
      LEFT JOIN empower.empowered_profiles ep ON ep.user_id = u.id AND ep.is_active = true
      WHERE u.deleted_at IS NULL
        AND (p_search IS NULL OR COALESCE(cp.display_name, u.display_name) ILIKE '%' || p_search || '%' OR au.email ILIKE '%' || p_search || '%')
        AND (p_standing IS NULL OR cp.account_standing = p_standing)
        AND (
          p_tier IS NULL
          OR (p_tier = 'empowered' AND ep.user_id IS NOT NULL)
          OR (p_tier = 'connected' AND cp.user_id IS NOT NULL AND ep.user_id IS NULL)
          OR (p_tier = 'inform' AND cp.user_id IS NULL)
        )
      ORDER BY u.created_at DESC
      LIMIT v_limit OFFSET v_offset
    ) t;

    RETURN jsonb_build_object(
      'accounts', COALESCE(v_accounts, '[]'::jsonb),
      'total', v_total,
      'page', p_page,
      'pages', v_pages
    );
  END;
  $function$;

-- ---------------------------------------------------------------------------
-- Post-verify
-- ---------------------------------------------------------------------------
-- Three kinds of check, because each can pass while another fails:
--   A. SHAPE     — the handle expression sits in the SELECT list AND in both search
--                  clauses, checked POSITIONALLY and separately.
--
--                  An earlier draft asserted "the expression appears 3 times" and then
--                  "no bare `u.display_name ILIKE` survives". Under a control the second
--                  check NEVER FIRED: any stale search clause also drops the count below
--                  3, so the first check always caught it first. Two gates catching one
--                  fault hide it, and a gate no control reaches is untested — so the
--                  pair was replaced with the two positional checks below, which a
--                  separate tamper reaches each.
--   B. SURVIVAL  — owner, SECURITY DEFINER, search_path and the ACL are unchanged.
--   C. BEHAVIOUR — what the RPC actually RETURNS, read back page by page, matches the
--                  handle for every live account. A shape check cannot see a wrong
--                  fallback direction; only reading the output can.
-- Each check refuses a verdict when its own scan is blind.

DROP TABLE IF EXISTS cc0608_rpc;
CREATE TEMP TABLE cc0608_rpc (id uuid, display_name text);

DO $post$
DECLARE
  v_def        text;
  v_sel_needle constant text := 'COALESCE(cp.display_name, u.display_name) AS display_name';
  v_whr_needle constant text := 'OR COALESCE(cp.display_name, u.display_name) ILIKE';
  v_sel_hits   int;
  v_whr_hits   int;
  v_owner      text;
  v_secdef     boolean;
  v_settings   text;
  v_acl        text;
  v_pages      int;
  v_page       int;
  v_scanned    int;
  v_mismatch   int;
  v_repaired   int;
  -- `rec`, not `r`, and the temp table is aliased `q`. PL/pgSQL binds a DECLARED name
  -- ahead of a table alias, so a record variable `r` beside an alias `r` fails at RUN
  -- TIME with "record r is not assigned yet" — caught by the dry run, not by any parse.
  rec          record;
BEGIN
  ---------------------------------------------------------------------------
  -- A. SHAPE
  ---------------------------------------------------------------------------
  SELECT pg_get_functiondef(p.oid), pg_get_userbyid(p.proowner), p.prosecdef,
         array_to_string(p.proconfig, ','), array_to_string(p.proacl, ' | ')
    INTO v_def, v_owner, v_secdef, v_settings, v_acl
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'admin_list_accounts';

  IF v_def IS NULL THEN
    RAISE EXCEPTION 'CC_0608 FAILED [A0 exists]: public.admin_list_accounts does not exist after the replace';
  END IF;

  -- A1 — what the page DISPLAYS. Reached by tamper 1 (search clauses fixed, SELECT not).
  v_sel_hits := (length(v_def) - length(replace(v_def, v_sel_needle, ''))) / length(v_sel_needle);
  IF v_sel_hits <> 1 THEN
    RAISE EXCEPTION 'CC_0608 FAILED [A1 select]: the displayed name is not the handle; expected the SELECT expression once, found %', v_sel_hits;
  END IF;

  -- A2 — what the page can be SEARCHED by. Reached by tamper 2 (SELECT fixed, search
  -- clauses not). Without this, the page shows "EmpoweredDeb" and finds nothing when you
  -- type it: a defect that looks like a fix.
  v_whr_hits := (length(v_def) - length(replace(v_def, v_whr_needle, ''))) / length(v_whr_needle);
  IF v_whr_hits <> 2 THEN
    RAISE EXCEPTION 'CC_0608 FAILED [A2 search]: expected both search clauses to read the handle, found %', v_whr_hits;
  END IF;

  ---------------------------------------------------------------------------
  -- B. SURVIVAL — a CREATE OR REPLACE that quietly dropped a grant would leave the
  --    admin page returning 500 for every operator, with the data perfectly correct.
  ---------------------------------------------------------------------------
  IF v_owner <> 'postgres' THEN
    RAISE EXCEPTION 'CC_0608 FAILED [B survival]: owner is %, expected postgres', v_owner;
  END IF;
  IF NOT v_secdef THEN
    RAISE EXCEPTION 'CC_0608 FAILED [B survival]: the function is no longer SECURITY DEFINER';
  END IF;
  IF v_settings IS DISTINCT FROM 'search_path=public' THEN
    RAISE EXCEPTION 'CC_0608 FAILED [B survival]: settings are %, expected search_path=public', v_settings;
  END IF;
  IF v_acl NOT LIKE '%service_role=X/postgres%' THEN
    RAISE EXCEPTION 'CC_0608 FAILED [B survival]: service_role lost EXECUTE. ACL is now: %', v_acl;
  END IF;

  ---------------------------------------------------------------------------
  -- C. BEHAVIOUR — read every page the RPC serves, then compare what it SAID
  --    against what the tables hold.
  ---------------------------------------------------------------------------
  v_pages := (public.admin_list_accounts(NULL, NULL, NULL, 1) ->> 'pages')::int;
  FOR v_page IN 1..v_pages LOOP
    INSERT INTO cc0608_rpc (id, display_name)
    SELECT (a ->> 'id')::uuid, a ->> 'display_name'
    FROM jsonb_array_elements(public.admin_list_accounts(NULL, NULL, NULL, v_page) -> 'accounts') a;
  END LOOP;

  SELECT count(*) INTO v_scanned FROM cc0608_rpc;
  -- A gate that examined nothing is not a pass. Refuse a verdict instead of giving one.
  IF v_scanned < 1 THEN
    RAISE EXCEPTION 'CC_0608 GATE IS BLIND [C behaviour]: the RPC returned 0 accounts over % page(s); it examined nothing', v_pages;
  END IF;

  SELECT count(*) INTO v_mismatch
  FROM cc0608_rpc q
  JOIN public.users u ON u.id = q.id
  LEFT JOIN connect.connected_profiles cp ON cp.user_id = u.id
  WHERE q.display_name IS DISTINCT FROM COALESCE(cp.display_name, u.display_name);

  IF v_mismatch <> 0 THEN
    RAISE EXCEPTION 'CC_0608 FAILED [C behaviour]: % of % accounts still return a name that is not their handle', v_mismatch, v_scanned;
  END IF;

  ---------------------------------------------------------------------------
  -- The rows this migration repairs. A COUNT is not a claim about WHICH row, so each
  -- one is printed. Not an assertion: a future re-run on repaired data finds none.
  ---------------------------------------------------------------------------
  SELECT count(*) INTO v_repaired
  FROM public.users u
  JOIN connect.connected_profiles cp ON cp.user_id = u.id
  WHERE u.deleted_at IS NULL
    AND u.display_name IS DISTINCT FROM cp.display_name;

  RAISE NOTICE 'CC_0608 PASSED: % accounts read back over % page(s); 0 mismatches; % repaired by this change',
    v_scanned, v_pages, v_repaired;

  FOR rec IN
    SELECT au.email,
           coalesce(u.display_name, '(blank)') AS was_shown,
           cp.display_name                     AS now_shown
    FROM public.users u
    JOIN auth.users au ON au.id = u.id
    JOIN connect.connected_profiles cp ON cp.user_id = u.id
    WHERE u.deleted_at IS NULL
      AND u.display_name IS DISTINCT FROM cp.display_name
    ORDER BY au.email
  LOOP
    RAISE NOTICE 'CC_0608 repaired: %  was "%"  now "%"', rec.email, rec.was_shown, rec.now_shown;
  END LOOP;
END;
$post$;

DROP TABLE IF EXISTS cc0608_rpc;

COMMIT;
