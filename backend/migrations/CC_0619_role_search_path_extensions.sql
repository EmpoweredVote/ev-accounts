-- CC_0619: put `extensions` on the search_path of the three login roles CC_0618 missed
--
-- WHY
-- ---
-- Supabase Support will move PostGIS out of `public` into `extensions`, in place, once we tell
-- them we are ready (thread of 2026-12-15/16, project kxsdzaojfaibhuzmclfq). Their own knowledge
-- base makes step 1 of preparation: "for each login role you created, append `extensions` to its
-- search path". After the move, a role whose path lacks `extensions` cannot resolve an unqualified
-- PostGIS name and fails with `42883 function st_... does not exist`.
--
-- 🔴 WHAT CC_0618 MISSED, AND WHY IT LOOKED COMPLETE
-- -------------------------------------------------
-- CC_0618 fixed `ev_api` and `postgres` and recorded, accurately, that none of
-- `ev_api, anon, authenticated, service_role, postgres, authenticator` pinned a search_path. That
-- is a statement about a NAMED SET of roles, not about every role that can log in. Three of our
-- own login roles sit outside that list and were never looked at:
--
--     ev_ci_read               no search_path at all  -> inherits the built-in `"$user", public`
--     civic_spaces_app         search_path=civic_spaces, public
--     focused_communities_app  search_path=connect, public
--
-- A list that is true of what it enumerates still misses what it does not enumerate. The gap was
-- found by asking `pg_roles` for every `rolcanlogin` row instead of re-reading the earlier list.
--
-- WHAT WAS MEASURED ON PRODUCTION, 2026-12-16 (read-only, before this file)
-- ------------------------------------------------------------------------
--   ev_ci_read               setconfig = {default_transaction_read_only=on,
--                                         statement_timeout=300s,
--                                         idle_in_transaction_session_timeout=60s}
--                            -> NO search_path entry. This is the one that matters: measured in
--                               `extensions.pg_stat_statements`, ev_ci_read has 6 PostGIS-touching
--                               statements and 1,169 calls. It is the CI read-only role.
--   civic_spaces_app         setconfig = {search_path=civic_spaces, public}   0 PostGIS statements
--   focused_communities_app  setconfig = {search_path=connect, public}        0 PostGIS statements
--
--   The two app roles are LATENT, not live: neither has executed a PostGIS statement. They are
--   fixed here anyway because `focused_communities_app` runs on `connect`, which holds four of the
--   eight functions CC_0618 rewrote, and because a role is cheap to fix and expensive to debug.
--
--   Already correct, untouched by this file: ev_api, postgres (CC_0618) and trivia_content
--   (`trivia, extensions`, which already carried it).
--
-- WHAT THIS DOES NOT DO
-- ---------------------
--   · It does not move PostGIS. That is Supabase's action, on their clock.
--   · It does not change any Supabase-managed role (authenticator, supabase_*, pgbouncer).
--   · It does not touch PostgREST's `db_extra_search_path`, which still lacks `extensions` and is
--     theirs to change, not ours. Asked for in the same support thread.
--
-- 🔴 `ALTER ROLE ... SET` APPLIES AT SESSION START, NOT TO LIVE SESSIONS.
-- ----------------------------------------------------------------------
-- CI connects fresh for every run, so ev_ci_read needs nothing further. The two app roles belong
-- to other applications' pools; if either ever starts calling PostGIS, its pool must be recycled
-- before it can rely on this. Recycling is NOT the same as redeploying: measured on 2026-12-16,
-- Supavisor's server-side sessions survived a Render redeploy and had to be terminated explicitly.
--
-- `ev-accounts-api`'s build filter ignores `backend/migrations/**`, so merging this fires no
-- deploy. It does not need one: nothing in `backend/src` reads these roles' settings.

BEGIN;

-- Gate A: the pre-image. An apply stales the previous read, so prove the three roles are still
-- exactly as the header records them before changing anything.
DO $gate_a$
DECLARE
  v_ci_paths  int;
  v_ci_others int;
  v_cs        int;
  v_fc        int;
BEGIN
  SELECT count(*) INTO v_ci_paths
  FROM pg_db_role_setting s JOIN pg_roles r ON r.oid = s.setrole
  CROSS JOIN LATERAL unnest(s.setconfig) cfg
  WHERE r.rolname = 'ev_ci_read' AND cfg LIKE 'search_path=%';

  SELECT count(*) INTO v_ci_others
  FROM pg_db_role_setting s JOIN pg_roles r ON r.oid = s.setrole
  CROSS JOIN LATERAL unnest(s.setconfig) cfg
  WHERE r.rolname = 'ev_ci_read'
    AND cfg IN ('default_transaction_read_only=on',
                'statement_timeout=300s',
                'idle_in_transaction_session_timeout=60s');

  SELECT count(*) INTO v_cs
  FROM pg_db_role_setting s JOIN pg_roles r ON r.oid = s.setrole
  CROSS JOIN LATERAL unnest(s.setconfig) cfg
  WHERE r.rolname = 'civic_spaces_app' AND cfg = 'search_path=civic_spaces, public';

  SELECT count(*) INTO v_fc
  FROM pg_db_role_setting s JOIN pg_roles r ON r.oid = s.setrole
  CROSS JOIN LATERAL unnest(s.setconfig) cfg
  WHERE r.rolname = 'focused_communities_app' AND cfg = 'search_path=connect, public';

  IF v_ci_paths <> 0 THEN
    RAISE EXCEPTION 'CC_0619 gate A: ev_ci_read already pins a search_path (% entries). The header says it pins none; re-measure before applying.', v_ci_paths;
  END IF;
  IF v_ci_others <> 3 THEN
    RAISE EXCEPTION 'CC_0619 gate A: ev_ci_read carries % of its 3 recorded non-search_path settings. Re-measure before applying.', v_ci_others;
  END IF;
  IF v_cs <> 1 THEN
    RAISE EXCEPTION 'CC_0619 gate A: civic_spaces_app does not carry the recorded search_path. Re-measure before applying.';
  END IF;
  IF v_fc <> 1 THEN
    RAISE EXCEPTION 'CC_0619 gate A: focused_communities_app does not carry the recorded search_path. Re-measure before applying.';
  END IF;

  RAISE NOTICE 'CC_0619 gate A ok: pre-image matches the header.';
END;
$gate_a$;

-- Control: the SAME predicate the post-verify uses, run BEFORE the change, so the `3` it reports
-- afterwards is a measurement and not a value it would have printed either way. A gate that has
-- never been watched failing is not a gate.
DO $control$
DECLARE v_have int;
BEGIN
  SELECT count(*) INTO v_have
  FROM pg_db_role_setting s JOIN pg_roles r ON r.oid = s.setrole
  CROSS JOIN LATERAL unnest(s.setconfig) cfg
  WHERE r.rolname IN ('ev_ci_read','civic_spaces_app','focused_communities_app')
    AND cfg LIKE 'search_path=%extensions%';

  IF v_have <> 0 THEN
    RAISE EXCEPTION 'CC_0619 control: expected 0 of 3 roles to carry extensions before the change, found %.', v_have;
  END IF;
  RAISE NOTICE 'CC_0619 control ok: 0 of 3 before the change (the post-verify predicate can report a non-answer).';
END;
$control$;

-- The change. `extensions` is APPENDED; every schema each role already had keeps its position,
-- because order decides which schema wins a name and reordering it would be a silent behaviour
-- change nobody asked for.
ALTER ROLE ev_ci_read              SET search_path = "$user", public, extensions;
ALTER ROLE civic_spaces_app        SET search_path = civic_spaces, public, extensions;
ALTER ROLE focused_communities_app SET search_path = connect, public, extensions;

-- Gate B: the post-verify.
DO $gate_b$
DECLARE
  v_have      int;
  v_ci_others int;
  v_cs_exact  int;
  v_fc_exact  int;
  v_prior     int;
BEGIN
  SELECT count(*) INTO v_have
  FROM pg_db_role_setting s JOIN pg_roles r ON r.oid = s.setrole
  CROSS JOIN LATERAL unnest(s.setconfig) cfg
  WHERE r.rolname IN ('ev_ci_read','civic_spaces_app','focused_communities_app')
    AND cfg LIKE 'search_path=%extensions%';

  -- ev_ci_read's read-only flag and timeouts are load-bearing for CI safety. ALTER ROLE ... SET
  -- touches only the named parameter, but "should" is not "did".
  SELECT count(*) INTO v_ci_others
  FROM pg_db_role_setting s JOIN pg_roles r ON r.oid = s.setrole
  CROSS JOIN LATERAL unnest(s.setconfig) cfg
  WHERE r.rolname = 'ev_ci_read'
    AND cfg IN ('default_transaction_read_only=on',
                'statement_timeout=300s',
                'idle_in_transaction_session_timeout=60s');

  SELECT count(*) INTO v_cs_exact
  FROM pg_db_role_setting s JOIN pg_roles r ON r.oid = s.setrole
  CROSS JOIN LATERAL unnest(s.setconfig) cfg
  WHERE r.rolname = 'civic_spaces_app' AND cfg = 'search_path=civic_spaces, public, extensions';

  SELECT count(*) INTO v_fc_exact
  FROM pg_db_role_setting s JOIN pg_roles r ON r.oid = s.setrole
  CROSS JOIN LATERAL unnest(s.setconfig) cfg
  WHERE r.rolname = 'focused_communities_app' AND cfg = 'search_path=connect, public, extensions';

  -- CC_0618 must still hold. A later migration that quietly undid it would be invisible here
  -- otherwise, and this is the cheapest place to notice.
  SELECT count(*) INTO v_prior
  FROM pg_db_role_setting s JOIN pg_roles r ON r.oid = s.setrole
  CROSS JOIN LATERAL unnest(s.setconfig) cfg
  WHERE r.rolname IN ('ev_api','postgres') AND cfg LIKE 'search_path=%extensions%';

  IF v_have <> 3 THEN
    RAISE EXCEPTION 'CC_0619 gate B: % of 3 roles carry extensions on their search_path.', v_have;
  END IF;
  IF v_ci_others <> 3 THEN
    RAISE EXCEPTION 'CC_0619 gate B: ev_ci_read kept % of its 3 other settings. The read-only flag or a timeout was lost.', v_ci_others;
  END IF;
  IF v_cs_exact <> 1 THEN
    RAISE EXCEPTION 'CC_0619 gate B: civic_spaces_app path is not "civic_spaces, public, extensions" — order or content is wrong.';
  END IF;
  IF v_fc_exact <> 1 THEN
    RAISE EXCEPTION 'CC_0619 gate B: focused_communities_app path is not "connect, public, extensions" — order or content is wrong.';
  END IF;
  IF v_prior <> 2 THEN
    RAISE EXCEPTION 'CC_0619 gate B: CC_0618 no longer holds — % of 2 roles carry extensions.', v_prior;
  END IF;

  RAISE NOTICE 'CC_0619 gate B ok: 3 of 3 roles updated (0 before), ev_ci_read kept all 3 other settings, both CC_0618 roles still hold.';
  RAISE NOTICE 'CC_0619 REMAINING, NOT FIXED HERE: PostgREST db_extra_search_path still has no "extensions" (Supabase-managed); btree_gist is still in public; ~97 one-shot loader scripts under backend/scripts still write public.ST_* and break only if re-run.';
END;
$gate_b$;

COMMIT;
