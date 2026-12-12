-- CA_0739 — name the stance pipeline's service editor: public.users.display_name = 'stance-pipeline (automatic)' on
-- the fixed id 7af8915d-596f-4ab4-8e2a-e4b6d37ff857.
--
-- Author: Chris Andrews (CA_ namespace). Slot reserved with the allocator on 2026-12-12 ("stance-pipeline service
--   editor display name (project 2 Task 4)").
-- Task: stance-skills project 2, Task 4 (spec docs/superpowers/specs/2026-12-12-stance-skills-running-without-chris-design.md
--   §5.2 "Whose name goes on an automatic write"). An automatic draft write (`--auto` in summary-write.ts,
--   approve-batch.ts and verify-stance-research.ts) records this editor, never a person's id, so the admin queue and
--   the review records show which rows no person approved. The tools require --editor-id = env EV_AUTO_EDITOR_ID.
--
-- 🔴 THIS FILE DOES NOT CREATE THE ACCOUNT. public.users.id is a foreign key to auth.users(id)
--   (supabase/migrations/20260224000002_public_users.sql), and public.users rows are made only by the trigger
--   on_auth_user_created. The auth row was created on 2026-12-12 through the Supabase admin API (createUser, as
--   workosProvisionService.ts does), on Chris's yes (option 1 of the Task 4 report):
--     auth.users id 7af8915d-596f-4ab4-8e2a-e4b6d37ff857, email stance-pipeline@empowered-vote.invalid, email
--     unconfirmed, banned_until 2126-11-18, app_metadata {"service": "stance-pipeline"}.
--   The triggers then made its public.users row (display_name NULL) and its inform.inform_profiles row.
--
-- OLD VALUE (overwritten here): public.users.display_name for 7af8915d-596f-4ab4-8e2a-e4b6d37ff857 was NULL,
--   measured 2026-12-12 right after the admin API created the account. Nothing else is written. The UPDATE runs only
--   when the value is NULL or already 'stance-pipeline (automatic)' (idempotent); any other value RAISEs, so a name
--   set since is never overwritten silently.
--
-- Post-verify: exactly one public.users row is named 'stance-pipeline (automatic)', it is the fixed id, and its
--   auth.users row is banned until a future date (it can never sign in).

BEGIN;

DO $$
DECLARE
  v_id   constant uuid := '7af8915d-596f-4ab4-8e2a-e4b6d37ff857';
  v_name constant text := 'stance-pipeline (automatic)';
  v_rows int;
  v_old  text;
BEGIN
  SELECT count(*) INTO v_rows FROM public.users WHERE id = v_id;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'CA_0739: public.users has % rows for %, expected 1 (create the auth account through the admin API first)', v_rows, v_id;
  END IF;
  SELECT display_name INTO v_old FROM public.users WHERE id = v_id;
  IF v_old IS NOT NULL AND v_old <> v_name THEN
    RAISE EXCEPTION 'CA_0739: public.users % has display_name %, not NULL or %; refusing to overwrite it', v_id, v_old, v_name;
  END IF;
END $$;

UPDATE public.users
   SET display_name = 'stance-pipeline (automatic)', updated_at = now()
 WHERE id = '7af8915d-596f-4ab4-8e2a-e4b6d37ff857'
   AND display_name IS NULL;

-- Post-verify gate.
DO $$
DECLARE
  v_id     constant uuid := '7af8915d-596f-4ab4-8e2a-e4b6d37ff857';
  v_name   constant text := 'stance-pipeline (automatic)';
  v_n      int;
  v_named  uuid;
  v_banned timestamptz;
BEGIN
  SELECT count(*), min(id::text)::uuid INTO v_n, v_named FROM public.users WHERE display_name = v_name;
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'CA_0739 post-verify: % public.users rows are named %, expected exactly 1', v_n, v_name;
  END IF;
  IF v_named <> v_id THEN
    RAISE EXCEPTION 'CA_0739 post-verify: the row named % is %, not %', v_name, v_named, v_id;
  END IF;
  SELECT banned_until INTO v_banned FROM auth.users WHERE id = v_id;
  IF v_banned IS NULL OR v_banned <= now() THEN
    RAISE EXCEPTION 'CA_0739 post-verify: auth.users % banned_until is %, not a future date: the service account could sign in', v_id, v_banned;
  END IF;
  RAISE NOTICE 'CA_0739 post-verify: OK — % is %, banned until %', v_id, v_name, v_banned;
END $$;

COMMIT;
