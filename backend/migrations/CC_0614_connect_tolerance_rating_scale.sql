-- CC_0614: connect.sanction_invitee() — put the tolerance rating back on the scale it is stored on
--
-- WHY
-- ---
-- connect.connected_profiles.tolerance_rating is numeric(4,2) DEFAULT 10.00. Every one of the
-- 14 profiles on production holds exactly 10.00 (measured 2026-12-14, read-only). The sanction
-- path, however, was written against a 0–1 scale: it docks 0.25 per sanction and treats a NULL
-- rating as 1.00. On the scale the column actually uses, 0.25 is a 2.5% penalty and it takes
-- FORTY sanctioned invitees to auto-suspend an inviter. The design (§15.3) sets one sanction =
-- 1.00, so ten sanctions suspend. That is the bite the operator asked for.
--
-- 🔴 THE 1.00 COALESCE IS A LATENT WRONG ANSWER, NOT A LIVE ONE. Had any profile carried a NULL
--    tolerance_rating, COALESCE(tolerance_rating, 1.00) would have started it four sanctions
--    from suspension instead of forty. It has never fired: migration 20260225000014 added the
--    column with DEFAULT 10.00 on 2026-02-25, and the EARLIEST profile row on production is
--    2026-03-01 07:46:55+00 — four days younger. There was no population to backfill, so there
--    is no NULL to find. Civic Spaces' note 12 §4 raised this arm; it is latent, not live.
--
-- VALUES THIS FILE OVERWRITES (repo rule: a migration that overwrites a value records the old
-- value in its own header). The deployed body, read from pg_proc on production 2026-12-14:
--
--     CREATE OR REPLACE FUNCTION connect.sanction_invitee(
--       p_invitee_id uuid,
--       p_tr_delta numeric DEFAULT '-0.25'::numeric)          <-- OLD default, replaced by -1.00
--     ...
--     UPDATE connect.connected_profiles
--     SET    tolerance_rating = GREATEST(0.00, COALESCE(tolerance_rating, 1.00) + p_tr_delta),
--                                        ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
--                                        OLD floor-only clamp and OLD 1.00 fallback,
--                                        replaced by LEAST(10.00, GREATEST(0.00,
--                                        COALESCE(tolerance_rating, 10.00) + p_tr_delta))
--            updated_at       = now()
--     WHERE  user_id = v_inviter_id
--     RETURNING tolerance_rating INTO v_new_tr;
--
-- Everything else in the body is carried over unchanged: the 60-day slot_locked_until write, the
-- suspend-at-zero arm, and the public.notifications row of type 'invitee_sanctioned'.
--
-- 🔴 THE TOP CLAMP IS NOT COSMETIC. The deployed body floors the result but never caps it. A
--    positive p_tr_delta — the shape a future "restore some tolerance" call would take — could
--    push the value past 10. Today that is silent. The moment the CHECK below lands it becomes
--    a 23514 exception raised INSIDE a SECURITY DEFINER function, and the admin suspend route
--    (backend/src/routes/admin.ts:354) calls sanctionInvitee inside a swallowing try/catch, so
--    the operator would see a successful suspend and the sanction would be gone. Clamping both
--    ends is what makes adding the CHECK safe.
--
-- 🔴 THE SQL DEFAULT ALONE WOULD HAVE BEEN INERT. backend/src/lib/inviteQuotaService.ts carries
--    its own `trDelta: number = -0.25` and passes BOTH arguments on every call, so the SQL
--    DEFAULT is never the value used on the live path. That wrapper changes in the same commit
--    as this file, and src/lib/toleranceScale.test.ts asserts the two numbers match.
--
-- THE TWO CHECK CONSTRAINTS
-- -------------------------
-- Measured on production 2026-12-14:
--
--   tolerance_rating    numeric(4,2)  DEFAULT 10.00  NO CHECK   14 rows, 0 NULL, min 10.00, max 10.00
--   veracity_rating     numeric(4,2)  no default     NO CHECK   14 rows, ALL NULL
--   verification_rating integer       DEFAULT 60     CHECK (>= 0 AND <= 150)
--
-- Both new CHECKs therefore validate against existing data without a backfill: 14 rows at 10.00
-- satisfy 0–10, and NULL satisfies a CHECK by definition. The third column already had its
-- range; these two are the ones that did not.
--
-- 🟡 veracity_rating's 0–10 IS THE OPERATOR'S RULING OF 2026-12-14, AND THE RULING SAID "FOR NOW".
--    The column has no writer and no reader anywhere in backend/src or admin/src — its only
--    appearances are six lines of generated database.types.ts. Nothing today depends on the
--    range being 0–10 rather than 0–100. Revisit this constraint when the column gets its first
--    writer; changing it then is one ALTER TABLE against all-NULL data.
--
-- THE DROPPED FUNCTION
-- --------------------
-- connect.adjust_inviter_tolerance_rating(uuid) is the superseded first draft of this penalty:
-- it docked 0.10, coalesced a NULL to 10.00, and wrote to public.notification_events with type
-- 'tolerance_rating_adjusted'. Nothing calls it. Its only trace in TypeScript was
-- enrollService.ts's adjustInviterToleranceRating wrapper, which had no caller of its own and is
-- deleted in the same commit as this file. Leaving a second, differently-scaled penalty function
-- in the schema beside the real one is how someone wires up the wrong one later.
--
-- VERIFIED AGAINST THE DEPLOYED BODY, 2026-12-15
-- --------------------------------------------
-- This file's function body, with the edits listed above backed OUT of it, was compared
-- line by line against pg_get_functiondef from production: identical. So "this is the
-- deployed body plus one intended change" is a measurement here, not a claim. Re-run that
-- comparison immediately before applying if any time has passed — an apply nobody recorded
-- is exactly how CC_0615's sibling drifted.
--
-- APPLY
-- -----
-- 🔴 HAND-APPLIED BY THE OPERATOR AFTER MERGE. The `db migration` workflow is inert.
-- 🔴 WHAT CHANGES THE MOMENT THIS APPLIES: a sanction costs 1.00 instead of 0.25, so ten
--    sanctioned invitees auto-suspend an inviter instead of forty. No account moves on apply
--    day — all 14 sit at 10.00 — but the next sanction is four times what it was.

-- 🔴 BOTH ALTER TABLEs BELOW TAKE ACCESS EXCLUSIVE ON connect.connected_profiles, WHICH
--    BLOCKS READERS, NOT JUST WRITERS. The apply runner sets statement_timeout but no
--    lock_timeout, so without this line the ALTER queues behind any conflicting lock and every
--    reader of the table queues behind the ALTER. Fail fast instead; re-run when it is quiet.
--    The table holds 14 rows, so validation itself is instant.
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION connect.sanction_invitee(p_invitee_id uuid, p_tr_delta numeric DEFAULT '-1.00'::numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_inviter_id    UUID;
  v_new_tr        NUMERIC;
  v_lock_until    TIMESTAMPTZ := now() + interval '60 days';
BEGIN

  SELECT ic.inviter_id
  INTO   v_inviter_id
  FROM   connect.invite_chains ic
  WHERE  ic.invitee_id = p_invitee_id;

  IF NOT FOUND OR v_inviter_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE connect.invite_chains
  SET    slot_locked_until = v_lock_until
  WHERE  invitee_id = p_invitee_id
    AND  inviter_id = v_inviter_id;

  -- 🔴 COALESCE ON THE DELTA IS NOT BELT-AND-BRACES. GREATEST and LEAST IGNORE NULL
  --    arguments, so GREATEST(0.00, 10.00 + NULL) is 0.00 and LEAST(10.00, 0.00) is 0.00 —
  --    a NULL delta would zero the rating and the arm below would suspend the inviter
  --    outright. That is worse than the 23514 the clamp was added to prevent.
  UPDATE connect.connected_profiles
  SET    tolerance_rating = LEAST(10.00, GREATEST(0.00, COALESCE(tolerance_rating, 10.00) + COALESCE(p_tr_delta, -1.00))),
         updated_at       = now()
  WHERE  user_id = v_inviter_id
  RETURNING tolerance_rating INTO v_new_tr;

  IF v_new_tr <= 0.00 THEN
    UPDATE connect.connected_profiles
    SET    account_standing = 'suspended'
    WHERE  user_id = v_inviter_id;
  END IF;

  INSERT INTO public.notifications (user_id, type, payload)
  VALUES (
    v_inviter_id,
    'invitee_sanctioned',
    jsonb_build_object(
      'invitee_id',        p_invitee_id,
      'slot_locked_until', v_lock_until::text,
      'tr_impact',         p_tr_delta
    )
  );

END;
$function$;

-- Idempotent: there is no runner and no schema_migrations table here, so every migration must
-- survive a second apply. Bare ADD CONSTRAINT raises 42710 the second time, which reads as a
-- failure rather than as "already done".
DO $constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'connect.connected_profiles'::regclass
       AND conname  = 'connected_profiles_tolerance_rating_range'
  ) THEN
    ALTER TABLE connect.connected_profiles
      ADD CONSTRAINT connected_profiles_tolerance_rating_range
      CHECK (tolerance_rating >= 0 AND tolerance_rating <= 10);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'connect.connected_profiles'::regclass
       AND conname  = 'connected_profiles_veracity_rating_range'
  ) THEN
    ALTER TABLE connect.connected_profiles
      ADD CONSTRAINT connected_profiles_veracity_rating_range
      CHECK (veracity_rating >= 0 AND veracity_rating <= 10);
  END IF;
END
$constraints$;

DROP FUNCTION IF EXISTS connect.adjust_inviter_tolerance_rating(uuid);

-- ---------------------------------------------------------------------------------------
-- POST-VERIFY
--
-- 🔴 WITHOUT THIS, AN APPLY THAT DID ONLY PART OF THE WORK EXITS CLEAN. These migrations are
--    applied once, by hand, with no runner to check them afterwards. Every gate below raises,
--    which rolls the whole file back.
-- ---------------------------------------------------------------------------------------
DO $gate$
DECLARE
  v_def       text;
  v_profiles  integer;
  v_victim    uuid;
  v_sqlstate  text;
BEGIN
  -- Gate A: the replacement took. A CREATE OR REPLACE that silently resolved to a different
  -- overload would leave the old body live and nothing else here would notice.
  SELECT pg_get_functiondef(p.oid) INTO v_def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'connect' AND p.proname = 'sanction_invitee';
  IF v_def IS NULL THEN
    RAISE EXCEPTION 'CC_0614 gate A: connect.sanction_invitee does not exist after the replace';
  END IF;
  IF v_def NOT LIKE '%-1.00%' OR v_def NOT LIKE '%LEAST(10.00%'
     OR v_def NOT LIKE '%COALESCE(tolerance_rating, 10.00)%' THEN
    RAISE EXCEPTION 'CC_0614 gate A: the live body is not the new one — the old scale is still deployed';
  END IF;
  IF v_def LIKE '%COALESCE(tolerance_rating, 1.00)%' THEN
    RAISE EXCEPTION 'CC_0614 gate A: the live body still carries the 0-1 scale fallback';
  END IF;

  -- Gate B: both constraints exist AND are validated. A NOT VALID constraint is a constraint
  -- that does not check the rows already in the table, and it looks identical in a name list.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'connect.connected_profiles'::regclass
       AND conname = 'connected_profiles_tolerance_rating_range' AND convalidated
  ) THEN
    RAISE EXCEPTION 'CC_0614 gate B: the tolerance_rating range constraint is missing or NOT VALID';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'connect.connected_profiles'::regclass
       AND conname = 'connected_profiles_veracity_rating_range' AND convalidated
  ) THEN
    RAISE EXCEPTION 'CC_0614 gate B: the veracity_rating range constraint is missing or NOT VALID';
  END IF;

  -- Gate C: the dead function is gone. Two differently-scaled penalty functions side by side
  -- is how someone wires up the wrong one later.
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'connect' AND p.proname = 'adjust_inviter_tolerance_rating'
  ) THEN
    RAISE EXCEPTION 'CC_0614 gate C: connect.adjust_inviter_tolerance_rating still exists';
  END IF;

  -- Gate D — POSITIVE CONTROL. A constraint nothing has been watched failing against is a
  -- constraint nobody has proved bites. Attempt an out-of-range write on a real row inside a
  -- subtransaction, require 23514, and let the subtransaction roll it back.
  SELECT user_id INTO v_victim
    FROM connect.connected_profiles WHERE deleted_at IS NULL ORDER BY user_id LIMIT 1;
  IF v_victim IS NULL THEN
    RAISE EXCEPTION 'CC_0614 gate D: no profile row to run the control against';
  END IF;
  BEGIN
    UPDATE connect.connected_profiles SET tolerance_rating = 11 WHERE user_id = v_victim;
    RAISE EXCEPTION 'CC_0614 gate D FAILED: a tolerance_rating of 11 was accepted';
  EXCEPTION WHEN check_violation THEN
    v_sqlstate := SQLSTATE;   -- 23514, which is the pass
  END;
  IF v_sqlstate IS DISTINCT FROM '23514' THEN
    RAISE EXCEPTION 'CC_0614 gate D: expected 23514 from the control, got %', v_sqlstate;
  END IF;

  -- Gate E: the control left nothing behind.
  IF EXISTS (
    SELECT 1 FROM connect.connected_profiles
     WHERE tolerance_rating IS NOT NULL AND (tolerance_rating < 0 OR tolerance_rating > 10)
  ) THEN
    RAISE EXCEPTION 'CC_0614 gate E: a rating outside 0-10 survived the control';
  END IF;

  SELECT count(*) INTO v_profiles FROM connect.connected_profiles WHERE deleted_at IS NULL;
  RAISE NOTICE 'CC_0614 OK: sanction_invitee now costs 1.00 per sanction on a 0-10 scale, clamped both ends; both range constraints present and validated; adjust_inviter_tolerance_rating dropped; % live profile(s) in range.', v_profiles;
END
$gate$;
