-- CA_0754 — a dataset download LegiScan refused (dataset access suspended) can be claimed again later.
--
-- Created 2026-12-17 with Chris Andrews. Steward slot CA_0754. Follows CA_0753 (PR #2310).
--
-- WHY
--   CA_0753 claims a session_id + dataset_hash BEFORE the getDataset call and never releases it, because a download
--   that fails after the claim may have been counted by LegiScan. But when LegiScan answers "Your access to datasets
--   has been suspended", it sends nothing. LegiScan's reply of 2026-12-17 lists three incidents (2026-11-13,
--   2026-12-09, 2026-12-16), and not the refused repeat request we made on 2026-12-17 (ND 1848): a refused request
--   is not counted as a download. Our access is suspended until 2026-12-24. Under CA_0753 alone, every NEW version the
--   weekly job asked for during the suspension would stay claimed with nothing received, and could never be downloaded.
--
-- WHAT
--   1. ops.legiscan_dataset_served.refused_at: set when LegiScan refused the call (nothing received).
--   2. ops.legiscan_mark_refused(session, hash): sets it, only on a row never received.
--   3. ops.legiscan_claim_dataset: also claims a row that LegiScan refused and that was never received (refused_at set,
--      received_at NULL), clearing refused_at. Every other existing row is still refused.
--   Both functions become SECURITY DEFINER (owner postgres, search_path ''), so ev_api still holds no UPDATE on any
--   column but received_at: the only rewrite of a row is the one these functions make.
--
-- SIZE: small. OVERWRITES: no row (a new nullable column). Replaces the CA_0753 claim function (old body in CA_0753).
-- IDEMPOTENT: ADD COLUMN IF NOT EXISTS, CREATE OR REPLACE.
-- REVERSAL: re-run CA_0753's CREATE FUNCTION ops.legiscan_claim_dataset; DROP FUNCTION ops.legiscan_mark_refused(integer,
--   text); ALTER TABLE ops.legiscan_dataset_served DROP COLUMN refused_at;

BEGIN;

ALTER TABLE ops.legiscan_dataset_served ADD COLUMN IF NOT EXISTS refused_at timestamptz;

COMMENT ON COLUMN ops.legiscan_dataset_served.refused_at IS
  'LegiScan refused this call (dataset access suspended) and sent nothing; the pair may be claimed again (CA_0754).';

CREATE OR REPLACE FUNCTION ops.legiscan_claim_dataset(p_session integer, p_hash text, p_state text, p_caller text)
RETURNS boolean
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH ins AS (
    INSERT INTO ops.legiscan_dataset_served AS s (session_id, dataset_hash, state, caller)
    VALUES (p_session, lower(p_hash), p_state, p_caller)
    ON CONFLICT (session_id, dataset_hash) DO UPDATE
       SET claimed_at = now(), caller = EXCLUDED.caller, refused_at = NULL
     WHERE s.received_at IS NULL AND s.refused_at IS NOT NULL
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM ins);
$$;

COMMENT ON FUNCTION ops.legiscan_claim_dataset(integer, text, text, text) IS
  'Permission to call LegiScan getDataset once for this session + hash (CA_0753). true = claimed now, go ahead; '
  'false = already sent or asked for: read the bucket, never LegiScan. A call LegiScan refused may be claimed again (CA_0754).';

CREATE OR REPLACE FUNCTION ops.legiscan_mark_refused(p_session integer, p_hash text)
RETURNS void
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE ops.legiscan_dataset_served SET refused_at = now()
   WHERE session_id = p_session AND dataset_hash = lower(p_hash) AND received_at IS NULL;
$$;

REVOKE ALL ON FUNCTION ops.legiscan_claim_dataset(integer, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION ops.legiscan_mark_refused(integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ops.legiscan_claim_dataset(integer, text, text, text) TO ev_api;
GRANT EXECUTE ON FUNCTION ops.legiscan_mark_refused(integer, text) TO ev_api;

-- Post-verify, with controls on a fake session.
DO $$
BEGIN
  IF has_function_privilege('anon', 'ops.legiscan_mark_refused(integer, text)', 'EXECUTE')
     OR NOT has_function_privilege('ev_api', 'ops.legiscan_mark_refused(integer, text)', 'EXECUTE')
     OR NOT has_function_privilege('ev_api', 'ops.legiscan_claim_dataset(integer, text, text, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'CA_0754: wrong EXECUTE grants';
  END IF;
  IF has_column_privilege('ev_api', 'ops.legiscan_dataset_served', 'refused_at', 'UPDATE')
     OR has_column_privilege('ev_api', 'ops.legiscan_dataset_served', 'caller', 'UPDATE')
     OR has_table_privilege('ev_api', 'ops.legiscan_dataset_served', 'DELETE') THEN
    RAISE EXCEPTION 'CA_0754: ev_api can rewrite or delete ledger rows directly';
  END IF;
  IF EXISTS (SELECT 1 FROM ops.legiscan_dataset_served WHERE session_id IN (899754, 899755)) THEN
    RAISE EXCEPTION 'CA_0754: control sessions are real rows; pick others';
  END IF;

  -- A: claimed, refused by LegiScan, claimed again, then a repeat of that claim is refused.
  IF NOT ops.legiscan_claim_dataset(899754, 'abcdef01', 'ZZ', 'CA_0754 control') THEN RAISE EXCEPTION 'CA_0754: A first claim failed'; END IF;
  IF ops.legiscan_claim_dataset(899754, 'abcdef01', 'ZZ', 'CA_0754 control') THEN RAISE EXCEPTION 'CA_0754: A unrefused re-claim passed'; END IF;
  PERFORM ops.legiscan_mark_refused(899754, 'ABCDEF01');
  IF NOT ops.legiscan_claim_dataset(899754, 'abcdef01', 'ZZ', 'CA_0754 control') THEN RAISE EXCEPTION 'CA_0754: A refused pair was not re-claimable'; END IF;
  IF ops.legiscan_claim_dataset(899754, 'abcdef01', 'ZZ', 'CA_0754 control') THEN RAISE EXCEPTION 'CA_0754: A re-claim was not single-use'; END IF;

  -- B: a received pair is never re-claimable. Two guards: mark_refused skips a received row (B1), and the claim
  -- itself refuses a received row even when refused_at is set (B2, set directly here so B2 tests the claim alone).
  PERFORM ops.legiscan_claim_dataset(899755, 'abcdef02', 'ZZ', 'CA_0754 control');
  PERFORM ops.legiscan_mark_received(899755, 'abcdef02');
  PERFORM ops.legiscan_mark_refused(899755, 'abcdef02');
  IF (SELECT refused_at FROM ops.legiscan_dataset_served WHERE session_id = 899755) IS NOT NULL THEN
    RAISE EXCEPTION 'CA_0754: B1 mark_refused marked a received pair';
  END IF;
  UPDATE ops.legiscan_dataset_served SET refused_at = now() WHERE session_id = 899755;
  IF ops.legiscan_claim_dataset(899755, 'abcdef02', 'ZZ', 'CA_0754 control') THEN RAISE EXCEPTION 'CA_0754: B2 a received pair was re-claimable'; END IF;

  -- C: a real served pair (ND 1848) is still refused.
  IF ops.legiscan_claim_dataset(1848, '333abf543389d806200d3832cf2a55aa', 'ND', 'CA_0754 control') THEN
    RAISE EXCEPTION 'CA_0754: ND 1848 (served) was claimable';
  END IF;

  DELETE FROM ops.legiscan_dataset_served WHERE session_id IN (899754, 899755);
END $$;

COMMIT;
