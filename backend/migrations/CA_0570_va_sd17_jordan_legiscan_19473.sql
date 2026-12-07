-- CA_0570_va_sd17_jordan_legiscan_19473.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-07.
-- APPLIED to prod 2026-12-07 on Chris's yes (apply-migration-file.mjs; read back: 19473 = one 'manual' row on Jordan).
-- Dry run first; two tampered copies watched failing at the intended guard (an id held by someone else; seat SD-18).
-- Loads then applied: legiscan-member-fill.ts --from-disk --people 19473 (hashes = legiscan_dataset_state; 0 bills
-- missing, 0 sponsor conflicts; no LegiScan query): 2149 votes 0 -> 3,555, cosponsor rows offered 64, sponsors filled
-- 38; 2237 votes 0 -> 4,014, cosponsor rows offered 63, sponsors filled 69. Read back by politician_id + session_id.
--
-- =============================================================================
-- CA_0570: LegiScan 19473 ("Emily Brewer") is Senator Emily M. Jordan, VA SD-17
-- =============================================================================
-- WHY: bill-history task 35, item 3 (lead left by CA_0531). Emily M. Jordan
-- (a6774628-e5fd-423e-822a-32c2d59f09af) sits in Senate District 17 and holds no LegiScan id, so none of her LegiScan
-- votes or sponsorships for VA 2025 (session 2149) or 2026 (2237) are stored. The only LegiScan person at SD-017 is
-- 19473 "Emily M. Brewer". The seat rule refused the pair because the family names differ.
--
-- EVIDENCE (hand check, 2026-12-07; no LegiScan query):
--   1. Senate of Virginia member page S116 (apps.senate.virginia.gov/Senator/memberpage.php?id=S116): "Emily M. Jordan,
--      Republican, District 17 ... Married: Andrew Jordan ... Member of the House: 2018–2024; Member of the Senate:
--      2024-". LegiScan 19473 in its people files on disk: middle name "M.", Rep HD-064 in every VA dataset 2018–2023
--      (VA-1519 .. VA-2098), Sen SD-017 from VA-2113 (2024) to VA-2270; votesmart 176390, ballotpedia Emily_Brewer.
--      Same middle initial, same House and Senate years, same Senate seat.
--   2. The legislature credits LegiScan's Brewer bills to Jordan. LegiScan's VA-2237 bill files give 19473 as chief
--      sponsor of SR127 and SJR168; the legislature's LIS pages (lis.virginia.gov/bill-details/20261/SR127 and SJ168)
--      say "Introduced by: Emily M. Jordan (Chief Patron)".
--   Map row is 'manual' (a hand check, not the seat rule).
--
-- After apply: fill VA 2149 and 2237 for her with legiscan-member-fill.ts --from-disk (no LegiScan query).

BEGIN;

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(politician_id::text, ', ') INTO v_bad FROM essentials.legislative_politician_id_map
   WHERE id_type = 'legiscan' AND id_value = '19473' AND politician_id <> 'a6774628-e5fd-423e-822a-32c2d59f09af';
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0570 PRE: LegiScan 19473 already linked to someone else: %', v_bad; END IF;

  SELECT string_agg(id_value, ', ') INTO v_bad FROM essentials.legislative_politician_id_map
   WHERE id_type = 'legiscan' AND politician_id = 'a6774628-e5fd-423e-822a-32c2d59f09af' AND id_value <> '19473';
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0570 PRE: Jordan already holds another LegiScan id: %', v_bad; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM essentials.office_current_holder och
      JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
     WHERE och.politician_id = 'a6774628-e5fd-423e-822a-32c2d59f09af' AND d.district_type = 'STATE_UPPER'
       AND upper(d.state) = 'VA' AND d.label = 'State Senate District 17')
  THEN RAISE EXCEPTION 'CA_0570 PRE: a6774628 does not hold VA State Senate District 17'; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), 'a6774628-e5fd-423e-822a-32c2d59f09af', 'legiscan', '19473', now(),
       'hand check: Senate of Virginia S116 (House 2018-2024, Senate SD-17 2024-, married Andrew Jordan) = LegiScan 19473 Emily M. Brewer (Rep HD-064 2018-23, Sen SD-017 2024-); LIS credits SR127 and SJ168 (2026) to Emily M. Jordan, LegiScan to 19473 (CA_0570)',
       'manual'
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND id_value = '19473');

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'legiscan' AND id_value = '19473';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0570 POST: % rows for LegiScan 19473, expected 1', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'legiscan' AND id_value = '19473' AND politician_id = 'a6774628-e5fd-423e-822a-32c2d59f09af' AND match_method = 'manual';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0570 POST: LegiScan 19473 is not a manual row on Jordan'; END IF;
  RAISE NOTICE 'CA_0570 OK: LegiScan 19473 linked to Emily M. Jordan (VA SD-17)';
END $$;

COMMIT;
