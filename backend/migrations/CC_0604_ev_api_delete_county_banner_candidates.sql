-- CC_0604 — let ev_api remove a county banner candidate that is no longer a candidate.
--
-- ══ WHAT THIS CHANGES, AND WHAT IT WAS BEFORE ══════════════════════════════════════════════
--
-- Measured on prod 2026-12-09, before this file:
--
--   essentials.county_banner_candidates   ev_api: SELECT, INSERT, UPDATE      (no DELETE)
--   essentials.county_banner_review       ev_api: SELECT, INSERT, UPDATE      (no DELETE)
--
-- After this file, ONE of those four cells changes:
--
--   essentials.county_banner_candidates   ev_api: SELECT, INSERT, UPDATE, DELETE
--   essentials.county_banner_review       ev_api: SELECT, INSERT, UPDATE      (UNCHANGED)
--
-- 🔴 THE REVIEW TABLE KEEPS ITS REVOKE, DELIBERATELY. Its half of CC_0457's reasoning is still
-- true and still load-bearing: a decision is CHANGED, never removed. Nothing in the programme
-- has ever needed to delete a review row, and the day something appears to, that is a bug to
-- read rather than a privilege to grant. Widening both tables because one of them needs it is
-- how a minimal grant stops being minimal.
--
-- ══ WHY THE ORIGINAL REVOKE WAS RIGHT TO MAKE AND IS NOW WRONG TO KEEP ═════════════════════
--
-- CC_0457 (2026-11-20) revoked DELETE from ev_api on both tables, and said why:
--
--     "The importer and the admin API both connect as ev_api, and neither deletes: a candidate
--      that stops being a candidate is replaced by the upsert, and a decision is changed rather
--      than removed."
--
-- 🔴 THE FIRST HALF OF THAT SENTENCE IS FALSE, AND IT WAS MEASURED FALSE, NOT ARGUED FALSE.
-- An upsert does not replace a candidate that stops being a candidate. `county_banner_candidates`
-- is keyed (geoid, commons_title), so a shortlist that changes INSERTS the new options and
-- LEAVES THE OLD ONES WHERE THEY ARE. There is no row the upsert can overwrite, because the new
-- options have different titles.
--
-- Nothing had exposed this because, until 2026-12-09, a county's shortlist only ever changed
-- when a re-sweep found NEW files — which adds rows, and adding rows is what an upsert does.
-- The ranking change that landed that day re-chose shortlists from the pool already on disk, and
-- the old options had nowhere to go:
--
--   08005 Arapahoe County, CO    8 candidate rows, TWO at every rank_position
--   08059 Jefferson County, CO  10 candidate rows, TWO at every rank_position
--   09110 Capitol Planning Region, CT   6 rows
--   09170 South Central CT              7 rows
--
-- `STATE_COUNTIES_SQL` in countyBannerReviewService.ts aggregates EVERY candidate row for a
-- county with no limit, so the operator would have been handed both pages at once, interleaved,
-- with two options claiming each position. Those four counties were cleaned up by hand through
-- the admin connection; this file is so that the tool can do it.
--
-- ⚠ THE RLS POLICY ALREADY ALLOWS IT. `county_banner_candidates_api` is FOR ALL TO ev_api
-- USING (true) WITH CHECK (true), so the only thing standing between the tool and a DELETE is
-- the table privilege this file grants. Nothing about the row-level rules changes here.
--
-- ⚠ DELETING CANDIDATES IS NOT NEW BEHAVIOUR, ONLY NEWLY ROUTINE. CC_0600 deleted orbital
-- photographs from Nebraska's candidate rows as a migration. That is the right shape for a
-- one-off correction and the wrong shape for an operation that now happens every time a
-- selection rule changes.
--
-- ══ WHAT GUARDS THE DELETE, SINCE THE DATABASE NO LONGER WILL ══════════════════════════════
--
-- The privilege is the coarse control; the fine control is in the statement, in
-- `scripts/county-banners/rechoose.ts` (PRUNE_SQL), and it is gated by tests on the statement's
-- own text rather than on its result:
--
--   · scoped to ONE county and an EXPLICIT list of titles to keep;
--   · refuses a county whose status is 'keep' or 'exhausted', inside the statement, rather
--     than trusting its caller to have filtered;
--   · never deletes the row a review's `chosen_title` points at, whatever that status says;
--   · does nothing at all when the keep list is empty, which would mean the whole county;
--   · RETURNING, so a silent delete is impossible.
--
-- Each of those was watched failing with the guard removed.
--
-- 🔴 THIS FILE GRANTS ON ONE TABLE AND NOTHING ELSE. No `GRANT ... ON ALL TABLES`, no schema
-- default change. If a later table needs DELETE, it argues for itself in its own migration.
--
-- ══ HOW TO APPLY IT ═══════════════════════════════════════════════════════════════════════
--
-- 🔴 NOT WITH dry-run-migration.mjs OR apply-migration-file.mjs. Both connect as ev_api, and
-- ev_api does not own this table, so its GRANT is a NO-OP: Postgres answers
-- "NOTICE: no privileges were granted for county_banner_candidates" and carries on with a
-- zero exit. A privilege migration run that way looks exactly like a successful one.
--
-- ⚠ THE POST-VERIFY BELOW IS WHAT CAUGHT THAT, and it is the reason this file has one. The
-- dry run failed on "ev_api still cannot DELETE", which is the gate reading the real state
-- rather than the absence of an error.
--
-- ▶ Apply through the Supabase MCP (the admin connection), which owns the schema.
--
-- Dry-run and both controls, 2026-12-09, each inside BEGIN … ROLLBACK:
--   · with the GRANT              — all five assertions held, rolled back clean
--   · with the GRANT removed      — refused: "ev_api still cannot DELETE …"
--   · with review ALSO granted    — refused: "ev_api gained DELETE on county_banner_review"
--
-- ✅ APPLIED TO PRODUCTION 2026-12-09 through the Supabase MCP, post-verify passed.
--
--   has_table_privilege('ev_api', 'essentials.county_banner_candidates', 'DELETE')  true
--   has_table_privilege('ev_api', 'essentials.county_banner_review',     'DELETE')  false
--   anon/authenticated grants on both tables                                        0
--   RLS on candidates                                                               enabled
--   policies on candidates                                                          2
--
-- ⚠ AND VERIFIED THROUGH THE REAL CONNECTION, not only by reading the catalogue. Connected as
-- ev_api, a zero-row DELETE on county_banner_candidates ran; the SAME shape of zero-row DELETE
-- on county_banner_review was refused with 42501. The second arm is the control: it shows that
-- a zero-row DELETE still checks the table privilege, so the first arm succeeding is a real
-- permission rather than a query that simply matched nothing.
--
-- Idempotent: GRANT is a no-op when the privilege is already held.

BEGIN;

GRANT DELETE ON essentials.county_banner_candidates TO ev_api;

-- Post-verify. Gates the exact shape this file creates, plus the three things it must NOT have
-- changed. A migration that widens a privilege has to prove it widened only the one.
DO $$
DECLARE
  v_cand_delete   boolean;
  v_review_delete boolean;
  v_public_grants int;
  v_cand_rls      boolean;
  v_cand_policies int;
BEGIN
  SELECT has_table_privilege('ev_api', 'essentials.county_banner_candidates', 'DELETE')
    INTO v_cand_delete;
  SELECT has_table_privilege('ev_api', 'essentials.county_banner_review', 'DELETE')
    INTO v_review_delete;

  -- 🔴 anon and authenticated must still hold NOTHING on either table. On this schema, ALTER
  -- DEFAULT PRIVILEGES grants them SELECT on every new table before any migration speaks, so
  -- "they have nothing" is a fact that was arranged and can be un-arranged by accident.
  SELECT count(*) INTO v_public_grants
    FROM information_schema.role_table_grants
   WHERE table_schema = 'essentials'
     AND table_name IN ('county_banner_candidates', 'county_banner_review')
     AND grantee IN ('anon', 'authenticated');

  SELECT relrowsecurity INTO v_cand_rls
    FROM pg_class WHERE oid = 'essentials.county_banner_candidates'::regclass;

  SELECT count(*) INTO v_cand_policies
    FROM pg_policies
   WHERE schemaname = 'essentials' AND tablename = 'county_banner_candidates';

  IF NOT v_cand_delete THEN
    RAISE EXCEPTION 'CC_0604: ev_api still cannot DELETE on county_banner_candidates';
  END IF;

  IF v_review_delete THEN
    RAISE EXCEPTION
      'CC_0604: ev_api gained DELETE on county_banner_review, which this file must NOT grant';
  END IF;

  IF v_public_grants <> 0 THEN
    RAISE EXCEPTION
      'CC_0604: anon/authenticated hold % grant(s) on the banner tables; expected 0',
      v_public_grants;
  END IF;

  IF NOT v_cand_rls THEN
    RAISE EXCEPTION 'CC_0604: row level security is no longer enabled on county_banner_candidates';
  END IF;

  IF v_cand_policies <> 2 THEN
    RAISE EXCEPTION
      'CC_0604: county_banner_candidates has % policies; expected the 2 from CC_0457',
      v_cand_policies;
  END IF;

  RAISE NOTICE 'CC_0604 ok: ev_api may DELETE candidates; review unchanged; RLS and % policies intact',
    v_cand_policies;
END $$;

COMMIT;
