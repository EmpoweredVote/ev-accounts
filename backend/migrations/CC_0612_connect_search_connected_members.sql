-- CC_0612 — connect.search_connected_members: pseudonym search for the Civic Spaces member directory
--
-- CREATES a function. Overwrites nothing: no function of this name exists in any schema.
--
-- WHY
--
-- Civic Spaces already ships a platform-wide member search. `MemberDirectory.tsx` renders a
-- cross-slice checkbox; with it ticked, `useMemberSearch` runs an ILIKE on display_name against
-- `civic_spaces.connected_profiles` — a CACHE, written only when a member opens Civic Spaces.
--
-- Measured on production 2026-12-10:
--
--   connect.connected_profiles        14 rows   every Connected account
--   civic_spaces.connected_profiles   11 rows   of which 4 are NOT real accounts
--                                               (fake-author-0000-…-00000000000{2,3,4,5},
--                                                the 2026-11-04 synthetic-content personas)
--   real Connected accounts absent from the cache: 7
--
-- So that search returns 7 of the 14 real members, plus 4 people who do not exist. Civic Spaces
-- is about to build group invites on top of it: a moderator has to be able to find the person
-- they are inviting. This function gives the search they already ship a true source.
--
-- There is no cheaper route. Checked, not assumed:
--   * RLS on connect.connected_profiles is ONE policy — `connected_profiles: owner select`,
--     FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id AND deleted_at IS NULL).
--     A member can read their own row and nothing else.
--   * connect.connected_profiles_public carries security_invoker = on, so it inherits that same
--     policy. Pointing them at a view would return one row.
--   * Therefore this SECURITY DEFINER function IS the entire access control for the search.
--     That is why the REVOKE below sits beside the CREATE and not in a later file.
--
-- RULING (Chris, 2026-12-10): the search stays open to every Connected account. The display name
-- is a public pseudonym, the directory exists so members can find each other, and the surface is
-- already open — a moderator gate here would have stood beside an ungated table doing the same
-- job. The role grant gates the INVITE and the REMOVAL, not the lookup.
--
-- THE SURFACE THIS OPENS, measured before the change
--
--   schema `connect`:  anon USAGE = true, authenticated USAGE = true
--                      44 functions; 2 of them executable by `authenticated` TODAY
--                      (fn_archive_slug, get_invite_cap_for_level) — both SECURITY INVOKER,
--                      both reachable only through the PUBLIC default, neither granted on purpose.
--
-- ⚠ Civic Spaces' note 3 § 2.2 says `authenticated` can execute NONE of the 44. It can execute
--   those two, by the same PUBLIC default their own § 2.1 correctly describes. So this is not the
--   first authenticated-executable function in `connect` — it is the first one granted DELIBERATELY,
--   and the first SECURITY DEFINER one. The distinction is the point: an inherited default is an
--   accident, an explicit GRANT is a decision.
--
-- 🔴 WHY THE REVOKE IS NOT OPTIONAL. Postgres grants EXECUTE on a new function to PUBLIC. `anon`
--   holds USAGE on `connect`, and `connect` is exposed by PostgREST. Without the REVOKE this
--   function would be callable by a visitor with NO ACCOUNT from the moment it exists, and would
--   return the pseudonym of every Connected member on the platform. The two functions named above
--   are the proof that the default is live in this schema and that nothing blanket-revokes it.
--
-- 🔴 WILDCARDS ARE ESCAPED. A bare `'%' || p_term || '%'` lets a caller type `%` and receive the
--   whole table — a search box that is also an enumeration endpoint. `%`, `_` and `\` are escaped
--   in the term before it reaches ILIKE. Gate C1 asserts it with a control that watched it fail.
--
-- WHAT IT DELIBERATELY DOES NOT RETURN
--   * `avatar_url` — connect.connected_profiles HAS NO SUCH COLUMN. Civic Spaces asked for it and
--     the answer is no, not by policy but by absence. They fall back to their own cache for the
--     picture, which means the 7 members who have never opened Civic Spaces show no avatar.
--   * `tier` — also absent from this table. Tier is DERIVED (backend/src/lib/profileService.ts:190)
--     from the presence of an active empower.empowered_profiles row. It is not stored anywhere in
--     `connect`, and a column that stores it is a separate decision (see CC_0613).
--   * email, legal_name, jurisdiction, standing, anything else. The pseudonym is the whole point.
--
-- FILTERS, each matching something the policy it bypasses would have enforced
--   * account_standing = 'active'   — a suspended member cannot be found or invited. Civic Spaces
--     cannot do this filtering themselves: their is_suspended column is a third copy that nothing
--     maintains (all 11 rows read false by inheritance).
--   * deleted_at IS NULL            — matches the owner-select policy verbatim.
--   * display_name IS NOT NULL      — 0 such rows today, but connect.signup_with_invite inserts
--     display_name as a literal NULL, so a nameless row is reachable. NULL never matches ILIKE
--     anyway; the predicate says so on purpose rather than relying on three-valued logic.
--   * length(trim(term)) >= 2       — matches the threshold useMemberSearch already enforces
--     client-side. Returns empty rather than raising: an error is a probe oracle.
--   * LIMIT least(greatest(p_limit,1),50) — the cap is the function's, not the caller's.
--
-- Idempotent: CREATE OR REPLACE, and the grants are re-stated every run.
-- Dry-run first: node backend/scripts/dry-run-migration.mjs backend/migrations/CC_0612_*.sql

BEGIN;

CREATE OR REPLACE FUNCTION connect.search_connected_members(
  p_term  text,
  p_limit integer DEFAULT 50
)
RETURNS TABLE (user_id uuid, display_name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
  SELECT cp.user_id, cp.display_name
    FROM connect.connected_profiles cp
   WHERE length(btrim(coalesce(p_term, ''))) >= 2
     AND cp.display_name IS NOT NULL
     AND cp.account_standing = 'active'
     AND cp.deleted_at IS NULL
     AND cp.display_name ILIKE
         '%' || replace(replace(replace(btrim(p_term), '\', '\\'), '%', '\%'), '_', '\_') || '%'
   ORDER BY cp.display_name
   LIMIT least(greatest(coalesce(p_limit, 50), 1), 50);
$fn$;

-- 🔴 Beside the CREATE, never in a later file. See the header.
REVOKE ALL ON FUNCTION connect.search_connected_members(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION connect.search_connected_members(text, integer) TO authenticated;

COMMENT ON FUNCTION connect.search_connected_members(text, integer) IS
  'Pseudonym search over Connected accounts for the Civic Spaces member directory. SECURITY '
  'DEFINER because connect.connected_profiles RLS is owner-select only, so this function IS the '
  'access control: it is revoked from PUBLIC and granted to authenticated alone. Returns user_id '
  'and display_name only. Wildcards in the term are escaped (CC_0612).';

-- Post-verify.
DO $$
DECLARE
  v_oid       oid;
  v_secdef    boolean;
  v_config    text[];
  v_anon      boolean;
  v_auth      boolean;
  v_acl       text;
  v_name      text;
  v_multi     text;
  v_id        uuid;
  v_n         integer;
  v_searchable integer;
BEGIN
  -- ---------------------------------------------------------------- gate A: it exists, as DEFINER
  SELECT p.oid, p.prosecdef, p.proconfig
    INTO v_oid, v_secdef, v_config
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'connect' AND p.proname = 'search_connected_members';

  IF v_oid IS NULL THEN
    RAISE EXCEPTION 'CC_0612 gate A: connect.search_connected_members does not exist';
  END IF;
  IF v_secdef IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'CC_0612 gate A: function is SECURITY INVOKER; owner-select RLS would return at most the caller''s own row';
  END IF;
  IF v_config IS NULL OR NOT (v_config::text ILIKE '%search_path%') THEN
    RAISE EXCEPTION 'CC_0612 gate A: SECURITY DEFINER function has no pinned search_path (proconfig = %)', v_config;
  END IF;

  -- ------------------------------------------------- gate B: who may call it, read from the ACL
  v_anon := has_function_privilege('anon',          v_oid, 'EXECUTE');
  v_auth := has_function_privilege('authenticated', v_oid, 'EXECUTE');
  SELECT coalesce(p.proacl::text, '<default: PUBLIC>') INTO v_acl FROM pg_proc p WHERE p.oid = v_oid;

  IF v_anon THEN
    RAISE EXCEPTION 'CC_0612 gate B: anon can EXECUTE this function — a visitor with no account would receive every Connected pseudonym. acl = %', v_acl;
  END IF;
  IF NOT v_auth THEN
    RAISE EXCEPTION 'CC_0612 gate B: authenticated cannot EXECUTE this function; the search would 403 for every member. acl = %', v_acl;
  END IF;

  -- -------------------------------------------- gate C1: wildcards in the term do not leak the table
  -- '%%' is two characters, so it clears the length guard: this gate and gate C3 cannot both
  -- catch the same fault. Asserted after checking no live pseudonym contains % or _ (0 of 14).
  SELECT count(*) INTO v_n FROM connect.search_connected_members('%%');
  IF v_n <> 0 THEN
    RAISE EXCEPTION 'CC_0612 gate C1: the term ''%%%%'' returned % row(s); wildcards are not escaped and the search box is an enumeration endpoint', v_n;
  END IF;

  -- ----------------------------------------------- gate C2: a real member is findable by their handle
  SELECT cp.display_name, cp.user_id INTO v_name, v_id
    FROM connect.connected_profiles cp
   WHERE cp.account_standing = 'active' AND cp.deleted_at IS NULL AND cp.display_name IS NOT NULL
   ORDER BY cp.user_id
   LIMIT 1;

  IF v_name IS NULL THEN
    RAISE NOTICE 'CC_0612: no searchable profile on this database; gates C2 and C4 not applicable';
  ELSE
    SELECT count(*) INTO v_n
      FROM connect.search_connected_members(v_name) s
     WHERE s.user_id = v_id;
    IF v_n <> 1 THEN
      RAISE EXCEPTION 'CC_0612 gate C2: searching a live handle returned % matching row(s) for that member, expected 1', v_n;
    END IF;
  END IF;

  -- ------------------------------------------------------ gate C4: the caller's limit is honoured
  -- 🔴 A term that matches ONE member cannot test a LIMIT: `p_limit => 1` returns one row whether
  --    or not the LIMIT clause exists at all. This gate was written that way first, and control 6
  --    — which deletes the LIMIT — PASSED against it and reported success. The gate had examined
  --    nothing. The term is now chosen FROM THE DATA as one matching two or more members, the
  --    premise is asserted through the function itself, and the gate refuses a verdict when no
  --    such term exists rather than passing vacuously.
  SELECT t.term INTO v_multi
    FROM (SELECT DISTINCT lower(substring(cp.display_name from g for 2)) AS term
            FROM connect.connected_profiles cp,
                 generate_series(1, greatest(length(cp.display_name) - 1, 1)) g
           WHERE cp.account_standing = 'active' AND cp.deleted_at IS NULL
             AND cp.display_name IS NOT NULL
             AND length(substring(cp.display_name from g for 2)) = 2) t
   WHERE t.term !~ '[%_\\]'
     AND (SELECT count(*) FROM connect.search_connected_members(t.term)) >= 2
   ORDER BY t.term
   LIMIT 1;

  IF v_multi IS NULL THEN
    RAISE NOTICE 'CC_0612: no two-character term matches two or more members; gate C4 examined nothing and refuses a verdict';
  ELSE
    SELECT count(*) INTO v_n FROM connect.search_connected_members(v_multi);
    IF v_n < 2 THEN
      RAISE EXCEPTION 'CC_0612 gate C4 premise: term ''%'' matched % member(s) unlimited, expected at least 2 — the gate cannot test a limit against it', v_multi, v_n;
    END IF;
    v_searchable := v_n;
    SELECT count(*) INTO v_n FROM connect.search_connected_members(v_multi, 1);
    IF v_n <> 1 THEN
      RAISE EXCEPTION 'CC_0612 gate C4: p_limit => 1 on a term matching % members returned % row(s), expected exactly 1', v_searchable, v_n;
    END IF;
  END IF;

  -- ------------------------------------------------ gate C3: a one-character term returns nothing
  SELECT count(*) INTO v_searchable
    FROM connect.connected_profiles cp
   WHERE cp.account_standing = 'active' AND cp.deleted_at IS NULL AND cp.display_name IS NOT NULL
     AND cp.display_name ILIKE '%e%';

  IF v_searchable = 0 THEN
    RAISE NOTICE 'CC_0612: no pseudonym contains ''e''; gate C3 examined nothing and refuses a verdict';
  ELSE
    SELECT count(*) INTO v_n FROM connect.search_connected_members('e');
    IF v_n <> 0 THEN
      RAISE EXCEPTION 'CC_0612 gate C3: a one-character term returned % row(s); the minimum-length guard is not firing (% rows would match)', v_n, v_searchable;
    END IF;
  END IF;

  -- v_searchable has been reused by two gates by now; re-read rather than report a stale number.
  SELECT count(*) INTO v_n
    FROM connect.connected_profiles cp
   WHERE cp.account_standing = 'active' AND cp.deleted_at IS NULL AND cp.display_name IS NOT NULL;
  RAISE NOTICE 'CC_0612: gates A, B, C1-C4 passed; % searchable profile(s)', v_n;
END $$;

COMMIT;
