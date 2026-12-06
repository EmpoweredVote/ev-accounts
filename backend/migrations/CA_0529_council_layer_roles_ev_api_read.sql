-- CA_0529 — let ev_api read connect.council_layer_roles, so the CI check that guards it can run.
--
-- WHY. CA_0525 (#1842) created connect.council_layer_roles and revoked every privilege from anon, authenticated and
-- ev_api, on the belief that "the CI check reads it as postgres". It does not: CI's DATABASE_URL connects as ev_api.
-- Measured 2026-12-06 in extensions.pg_stat_statements: the address-search reachability queries that run in the same
-- CI job show ~400 calls by ev_api and 24 by postgres (the 24 are local runs). So on master, from the first run after
-- CA_0525 was applied, `npm run check:council-layer-roles` fails with
--   error: permission denied for table council_layer_roles   (42501)
-- (CI runs 47594393700 on f85172255 and 47596748367 on de77401b1).
--
-- WHAT. GRANT SELECT, DELETE ON connect.council_layer_roles TO ev_api, and one policy per verb.
--   SELECT: the check reads every row (detect()).
--   DELETE: its positive control 2 deletes one classified row inside a transaction, proves the check then reports
--           that layer as NEW, and rolls back (scripts/check-council-layer-roles.mjs, "NEW (table read)"). Without
--           DELETE the control would fail on privileges, not on the property it tests.
--   No INSERT or UPDATE: nothing running as ev_api writes this table; new rows come from migrations, as postgres.
--   anon and authenticated stay revoked. ev_api has BYPASSRLS, so the policies are for the day it loses it.
--
-- OLD VALUE (this overwrites an ACL): relacl was {postgres=arwdDxtm/postgres,service_role=rm/postgres}, read
-- 2026-12-06 before this file ran.
--
-- GATES. Pre-check: the table exists and ev_api holds neither privilege yet. Post-verify: ev_api holds SELECT and
-- DELETE and nothing else on the table; anon and authenticated hold nothing; RLS is still on.

BEGIN;

DO $$
BEGIN
  IF to_regclass('connect.council_layer_roles') IS NULL THEN
    RAISE EXCEPTION 'CA_0529 pre-check: connect.council_layer_roles does not exist (apply CA_0525 first)';
  END IF;
  IF has_table_privilege('ev_api', 'connect.council_layer_roles', 'SELECT')
     OR has_table_privilege('ev_api', 'connect.council_layer_roles', 'DELETE') THEN
    RAISE EXCEPTION 'CA_0529 pre-check: ev_api already holds SELECT or DELETE — already applied?';
  END IF;
END $$;

GRANT SELECT, DELETE ON connect.council_layer_roles TO ev_api;

CREATE POLICY council_layer_roles_ev_api_read ON connect.council_layer_roles
  FOR SELECT TO ev_api USING (true);
CREATE POLICY council_layer_roles_ev_api_delete ON connect.council_layer_roles
  FOR DELETE TO ev_api USING (true);

DO $$
DECLARE
  t constant text := 'connect.council_layer_roles';
  priv text;
  r text;
BEGIN
  IF NOT has_table_privilege('ev_api', t, 'SELECT') OR NOT has_table_privilege('ev_api', t, 'DELETE') THEN
    RAISE EXCEPTION 'CA_0529 post-verify: ev_api lacks SELECT or DELETE';
  END IF;
  FOREACH priv IN ARRAY ARRAY['INSERT', 'UPDATE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] LOOP
    IF has_table_privilege('ev_api', t, priv) THEN
      RAISE EXCEPTION 'CA_0529 post-verify: ev_api holds % on %', priv, t;
    END IF;
  END LOOP;
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    FOREACH priv IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE'] LOOP
      IF has_table_privilege(r, t, priv) THEN
        RAISE EXCEPTION 'CA_0529 post-verify: % holds % on %', r, priv, t;
      END IF;
    END LOOP;
  END LOOP;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = t::regclass) THEN
    RAISE EXCEPTION 'CA_0529 post-verify: RLS is off on %', t;
  END IF;
END $$;

COMMIT;
