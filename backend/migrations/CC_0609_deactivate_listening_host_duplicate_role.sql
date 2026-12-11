-- CC_0609 — retire the duplicate Listening moderator role: public.roles 'listening_host' is_active true -> false
--
-- OVERWRITTEN VALUE (the only column this file changes):
--   public.roles WHERE slug = 'listening_host'  is_active = true   -> false
--
-- Nothing else on the row is touched. Recorded here so the rest of it can be checked again:
--   id            0d47e0ba-935a-4790-ac31-af16aebddbc7
--   name          'Listening Host'
--   description   'Can host and moderate Empowered Listening sessions'
--   required_tier 'connected'
--   created_at    2026-04-21 01:30:04.39455+00
--
-- WHY
--
-- Production carries two Listening moderator roles that do the same job. Both were inserted in
-- the same transaction by hand (no migration inserts either; `created_at` is identical to the
-- microsecond on both rows), and nothing has ever told the two apart:
--
--   slug                 is_active   grants ever   grants live   measured on prod 2026-12-10
--   listening_host       true        0             0
--   listening_moderator  true        3             3
--
-- The duplication has already cost a live failure. `docs/EMPOWERED-LISTENING-ONBOARDING.md` § 9
-- told the Empowered Listening team to check `listening_host` — in the POST /api/roles/check
-- sample, in the GET /api/roles/me sample, and in the integration checklist — while every real
-- grant is `listening_moderator`. Code written from that document checks a slug nobody holds, so
-- every moderator fails the check and nothing errors. The same commit as this file corrects all
-- five mentions in that document; the request shape in it was always right (`feature_scope` IS
-- the role slug, backend/src/routes/roles.ts:67), only the value was wrong.
--
-- `listening_moderator` is the survivor because it is the one carrying the grants. Civic Spaces
-- reached the same conclusion independently and reported it in
-- `ACCOUNTS-TEAM-NOTE-civic-spaces-invites-and-moderators-2026-12-10.md` § 5.
--
-- WHAT DEACTIVATION ACTUALLY DOES — it is not decorative:
--   * `public.grant_role` reads `roles.is_active` and RAISEs `ROLE_INACTIVE`, so the slug can no
--     longer be granted to anyone, by the admin UI or by any other caller.
--   * `getAllActiveRoles` (backend/src/lib/roleService.ts:266) filters `is_active = true`, so the
--     role disappears from the admin UI's role list and cannot be picked by mistake.
--   * Nothing revokes or hides a role already held. That is why this file REFUSES to run if
--     anyone holds `listening_host` — see gate B. At zero holders the change costs nothing.
--
-- The legacy `moderator` row (19e2bbf6…, 'Legacy role from Phase 1 ENUM — inactive') is already
-- `is_active = false` and is not touched here.
--
-- Idempotent: guarded UPDATE, and a no-op with a NOTICE on a database that has no such row.
-- Dry-run first: node backend/scripts/dry-run-migration.mjs backend/migrations/CC_0609_*.sql

BEGIN;

-- Gate B (PRE-GATE): the premise. Deactivating a role nobody holds costs nothing; deactivating
-- one somebody holds is a different act and needs a different file, because this one writes no
-- revocation. If a grant has appeared since the measurement above, stop and re-decide.
DO $$
DECLARE
  v_grants_ever integer;
BEGIN
  SELECT count(*) INTO v_grants_ever
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
   WHERE r.slug = 'listening_host';

  IF v_grants_ever > 0 THEN
    RAISE EXCEPTION 'CC_0609 gate B: listening_host has % grant row(s); it was measured at 0. Do not deactivate a role somebody holds — re-decide.', v_grants_ever;
  END IF;
END $$;

UPDATE public.roles
   SET is_active = false
 WHERE slug = 'listening_host'
   AND is_active IS DISTINCT FROM false;

-- Post-verify.
DO $$
DECLARE
  v_host_active   boolean;
  v_host_found    boolean := false;
  v_mod_active    boolean;
  v_mod_tier      text;
  v_mod_live      integer;
BEGIN
  -- Gate A: the row this file exists to change now reads false.
  SELECT is_active, true INTO v_host_active, v_host_found
    FROM public.roles
   WHERE slug = 'listening_host';

  IF NOT v_host_found THEN
    RAISE NOTICE 'CC_0609: no listening_host role on this database; nothing to retire';
  ELSIF v_host_active IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CC_0609 gate A: listening_host is_active is %, expected false', v_host_active;
  END IF;

  -- Gate C: the SURVIVING role is untouched. Retiring one of a pair is only safe if the other
  -- one is still exactly where it was; a file that deactivated both would pass gate A.
  SELECT r.is_active, r.required_tier,
         (SELECT count(*) FROM public.user_roles ur
           WHERE ur.role_id = r.id AND ur.revoked_at IS NULL)
    INTO v_mod_active, v_mod_tier, v_mod_live
    FROM public.roles r
   WHERE r.slug = 'listening_moderator';

  IF v_mod_active IS NULL THEN
    RAISE NOTICE 'CC_0609: no listening_moderator role on this database; gate C not applicable';
  ELSE
    IF v_mod_active IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'CC_0609 gate C: listening_moderator is_active is %, expected true — the surviving role was changed', v_mod_active;
    END IF;
    IF v_mod_tier IS DISTINCT FROM 'connected' THEN
      RAISE EXCEPTION 'CC_0609 gate C: listening_moderator required_tier is %, expected connected (CA_0388)', v_mod_tier;
    END IF;
    IF v_mod_live < 1 THEN
      RAISE EXCEPTION 'CC_0609 gate C: listening_moderator holds % live grant(s), expected at least 1 (3 on 2026-12-10) — the grants moved or were revoked', v_mod_live;
    END IF;
  END IF;
END $$;

COMMIT;
