-- CA_0610_ut_2026_peterson_sponsorships.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08.
--
-- =============================================================================
-- CA_0610: UT 2026 (LegiScan session 2214) — 14 lead sponsorships and 4 floor sponsorships stored under
--          Rep. Karen M. Peterson are Rep. Thomas W. Peterson's
-- =============================================================================
-- WHY: bill-history task 80 (found in task 48). Open States' 2026-11 dump ties every sponsorship row PRINTED
-- "Peterson, Thomas W." in Utah 2024, 2025 and 2026 to Karen M. Peterson's person
-- (ocd-person/3c2d4efe-dd4e-48cf-a83b-2a15791706a3, politician 4bd1e5b2-b848-40a7-86b4-bab6140c525c) instead of his own
-- (ocd-person/faa88790-ac92-4a09-b00e-7049cc8521b6, politician 45c54f35-aa6b-498a-88b2-f36e1c3ab553). Her own rows
-- ("Peterson, Karen M.") are tied right, and so are his votes. The UT 2026 merge (Open States base, task 35, 2026-12-07) stored
-- the rows as tied: Karen is lead on his 14 bills and House floor sponsor on his 4 Senate bills.
-- UT 2025 (LegiScan only) already holds them under Thomas, as LegiScan does; UT 2024 is not loaded. Only 2026 changes.
--
-- EVIDENCE (le.utah.gov bill data, curl, 10 s apart, 2026-12-08; files and sha256 in
-- .planning/research/bill-history/80/evidence/, comparison 80/check_evidence.log):
--   le.utah.gov/data/2026GS/HB0040.json: "primeSponsor":"PETERT","primeSponsorName":"Rep. Peterson, Thomas W.";
--   the same for HB 41, 45, 65, 115, 215, 365, 398, 489, 500, 567, 568, 582, 584 (all 14). SB 164, 176, 191, 202:
--   "floorSponsorName":"Rep. Peterson, Thomas W.". Karen's own six (HB 143, 236, 242, 352, 373, 425):
--   "primeSponsorName":"Rep. Peterson, Karen M.". LegiScan's 2214 dataset on disk agrees on every one (Thomas = people_id
--   24496, Karen = 23044).
--
-- OLD VALUES (read 2026-12-08, .planning/research/bill-history/80/db-2026-leads-before.txt and
-- db-2026-cosponsors-before.txt):
--   legislative_bills.sponsor_id = '4bd1e5b2-b848-40a7-86b4-bab6140c525c' (Karen M. Peterson) on the 14 bills listed in
--     ca0610_leads below (HB0040 … HB0584, session f91974f1-ad61-4206-8798-77465429800c).
--   legislative_bill_cosponsors.politician_id = '4bd1e5b2-b848-40a7-86b4-bab6140c525c' on the 4 rows listed in
--     ca0610_cosponsors below (SB0164, SB0176, SB0191, SB0202).
--   No other column changes. Nothing is deleted or inserted.
-- ROLLBACK: set those 14 sponsor_id and 4 politician_id values back to '4bd1e5b2-b848-40a7-86b4-bab6140c525c'.
--
-- WHAT THIS DOES: 14 bills' sponsor_id Karen -> Thomas; 4 cosponsor rows' politician_id Karen -> Thomas, by primary key.
-- RE-IMPORT: name_overrides.json now holds "UT:<2024|2025|2026>:person:<Karen's ocd id>:Peterson, Thomas W." entries
-- (convert.py, named person form), so `convert.py --override-routes` lists these dump rows under Thomas and a merge or
-- import run WITH the routes file plans them as stored here. 🔴 A UT 2026 merge run WITHOUT --override-routes would add
-- Karen back as cosponsor of the 4 Senate bills (cosponsor adds never delete), so every later run on 2214 needs the flag.
-- IDEMPOTENT: a re-run finds every row already moved; the pre-check accepts Karen or Thomas. The session counts in the
-- gate hold at apply time only: once the add-only run (`openstates-merge.ts --add-only 24496 --sponsors`, next step of
-- task 80) adds Thomas's LegiScan cosponsorships, a re-run of this file is refused by the gate, by design.
--
-- GATE: after — the 14 bills' lead and the 4 rows are Thomas's; Karen's own 6 leads are still hers; in the session
-- Karen leads 6 bills and cosponsors 13, Thomas leads 14 and cosponsors 4 (before: 20 / 17 and 0 / 0).

BEGIN;

CREATE TEMP TABLE ca0610_leads (bill_id uuid PRIMARY KEY, number text NOT NULL) ON COMMIT DROP;
INSERT INTO ca0610_leads (bill_id, number) VALUES
  ('3aeb6c79-7e1d-4227-a05f-6a2654f7458f', 'HB0040'),
  ('afd51eea-bad6-485e-b65a-e23dddc867bf', 'HB0041'),
  ('4bd4a1f1-8a07-4ded-a377-ec8ac4ba2deb', 'HB0045'),
  ('f5e89317-6367-4573-9ba4-76a913543863', 'HB0065'),
  ('c2295aa8-f9ed-4a77-97df-def8384b2852', 'HB0115'),
  ('36b7927e-754c-4d94-9ea6-c663c01b77e3', 'HB0215'),
  ('c5832e51-0e34-443b-8b00-7148ae2b10df', 'HB0365'),
  ('397bf26e-09dd-4b68-a942-e5404c53c5f8', 'HB0398'),
  ('683679f1-a74b-4743-b0a7-cb8bf2c6bc91', 'HB0489'),
  ('98cfb794-65b1-4e96-89e3-0d67b9d45480', 'HB0500'),
  ('07848130-6478-4afe-8357-cb0eb489034b', 'HB0567'),
  ('33cb6a4f-31e3-44d0-9403-19737528a5f5', 'HB0568'),
  ('67413c04-2648-4485-ad5c-86a551c9a3f9', 'HB0582'),
  ('f504fa33-2881-43df-8652-af6b8cc0c9c0', 'HB0584');

-- Karen's own leads: must not move.
CREATE TEMP TABLE ca0610_karen_own (bill_id uuid PRIMARY KEY, number text NOT NULL) ON COMMIT DROP;
INSERT INTO ca0610_karen_own (bill_id, number) VALUES
  ('55aa80f7-75d2-4565-b531-0032d3e059f1', 'HB0143'),
  ('84504392-514c-4847-93c7-70dbedacb0e6', 'HB0236'),
  ('b4ab339e-5bce-49dc-959a-372fcb8c03b8', 'HB0242'),
  ('b63b8813-5a41-4caa-836e-3b7f5415ed6d', 'HB0352'),
  ('33b64564-3329-4d99-9bb8-1fa8673eddfc', 'HB0373'),
  ('6c5d39b6-8a23-45ae-81a4-493e74b35808', 'HB0425');

CREATE TEMP TABLE ca0610_cosponsors (id uuid PRIMARY KEY, number text NOT NULL) ON COMMIT DROP;
INSERT INTO ca0610_cosponsors (id, number) VALUES
  ('81c4e067-22e9-41a7-b141-cc5361750bfe', 'SB0164'),
  ('5ef6831f-770d-4131-bd02-5032d52877b5', 'SB0176'),
  ('c41e7fb5-b0b2-4810-b147-f070881abb12', 'SB0191'),
  ('5418c078-c113-4134-859b-cdbce824842c', 'SB0202');

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0610_leads;
  IF v_n <> 14 THEN RAISE EXCEPTION 'CA_0610 pre-check: expected 14 listed lead bills, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM ca0610_cosponsors;
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0610 pre-check: expected 4 listed cosponsor rows, found %', v_n; END IF;
  -- A bill may not be both moved and kept.
  SELECT count(*) INTO v_n FROM ca0610_leads l JOIN ca0610_karen_own k ON k.bill_id = l.bill_id;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0610 pre-check: % bills are listed both to move and as Karen''s own', v_n; END IF;
  -- Every listed lead bill is in UT 2026 with its number, led by Karen (or, on a re-run, Thomas).
  SELECT count(*) INTO v_n FROM essentials.legislative_bills b JOIN ca0610_leads l ON l.bill_id = b.id
   WHERE b.session_id = 'f91974f1-ad61-4206-8798-77465429800c' AND b.number = l.number
     AND b.sponsor_id IN ('4bd1e5b2-b848-40a7-86b4-bab6140c525c', '45c54f35-aa6b-498a-88b2-f36e1c3ab553');
  IF v_n <> 14 THEN RAISE EXCEPTION 'CA_0610 pre-check: expected 14 listed bills in UT 2026 led by a Peterson, found %', v_n; END IF;
  -- Karen's own six are hers before the move.
  SELECT count(*) INTO v_n FROM essentials.legislative_bills b JOIN ca0610_karen_own k ON k.bill_id = b.id
   WHERE b.session_id = 'f91974f1-ad61-4206-8798-77465429800c' AND b.number = k.number
     AND b.sponsor_id = '4bd1e5b2-b848-40a7-86b4-bab6140c525c';
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0610 pre-check: expected Karen''s 6 own bills led by her, found %', v_n; END IF;
  -- Every listed cosponsor row is on its UT 2026 bill and Karen's (or, on a re-run, Thomas's).
  SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN ca0610_cosponsors m ON m.id = c.id
    JOIN essentials.legislative_bills b ON b.id = c.bill_id
   WHERE b.session_id = 'f91974f1-ad61-4206-8798-77465429800c' AND b.number = m.number
     AND c.politician_id IN ('4bd1e5b2-b848-40a7-86b4-bab6140c525c', '45c54f35-aa6b-498a-88b2-f36e1c3ab553');
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0610 pre-check: expected 4 listed cosponsor rows on UT 2026 bills, held by a Peterson, found %', v_n; END IF;
  -- The move must not collide with uq_leg_bill_cosponsors, nor list Thomas as cosponsor of a bill he leads.
  SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN ca0610_cosponsors m ON m.id = c.id
    JOIN essentials.legislative_bill_cosponsors t ON t.bill_id = c.bill_id AND t.politician_id = '45c54f35-aa6b-498a-88b2-f36e1c3ab553' AND t.id <> c.id;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0610 pre-check: Thomas already cosponsors % of the listed bills', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN ca0610_cosponsors m ON m.id = c.id
    JOIN essentials.legislative_bills b ON b.id = c.bill_id AND b.sponsor_id = '45c54f35-aa6b-498a-88b2-f36e1c3ab553';
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0610 pre-check: Thomas leads % of the bills whose cosponsor row would move to him', v_n; END IF;
END $$;

UPDATE essentials.legislative_bills b
   SET sponsor_id = '45c54f35-aa6b-498a-88b2-f36e1c3ab553'
  FROM ca0610_leads l
 WHERE b.id = l.bill_id
   AND b.number = l.number
   AND b.session_id = 'f91974f1-ad61-4206-8798-77465429800c'
   AND b.sponsor_id = '4bd1e5b2-b848-40a7-86b4-bab6140c525c';

UPDATE essentials.legislative_bill_cosponsors c
   SET politician_id = '45c54f35-aa6b-498a-88b2-f36e1c3ab553'
  FROM ca0610_cosponsors m, essentials.legislative_bills b
 WHERE c.id = m.id
   AND b.id = c.bill_id
   AND b.number = m.number
   AND b.session_id = 'f91974f1-ad61-4206-8798-77465429800c'
   AND c.politician_id = '4bd1e5b2-b848-40a7-86b4-bab6140c525c';

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_bills b JOIN ca0610_leads l ON l.bill_id = b.id
   WHERE b.sponsor_id = '45c54f35-aa6b-498a-88b2-f36e1c3ab553';
  IF v_n <> 14 THEN RAISE EXCEPTION 'CA_0610 gate: expected the 14 listed bills led by Thomas, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_bills b JOIN ca0610_karen_own k ON k.bill_id = b.id
   WHERE b.sponsor_id = '4bd1e5b2-b848-40a7-86b4-bab6140c525c';
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0610 gate: expected Karen''s 6 own bills still led by her, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN ca0610_cosponsors m ON m.id = c.id
   WHERE c.politician_id = '45c54f35-aa6b-498a-88b2-f36e1c3ab553';
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0610 gate: expected the 4 listed cosponsor rows to be Thomas''s, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_bills
   WHERE session_id = 'f91974f1-ad61-4206-8798-77465429800c' AND sponsor_id = '4bd1e5b2-b848-40a7-86b4-bab6140c525c';
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0610 gate: expected Karen to lead 6 UT 2026 bills, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_bills
   WHERE session_id = 'f91974f1-ad61-4206-8798-77465429800c' AND sponsor_id = '45c54f35-aa6b-498a-88b2-f36e1c3ab553';
  IF v_n <> 14 THEN RAISE EXCEPTION 'CA_0610 gate: expected Thomas to lead 14 UT 2026 bills, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN essentials.legislative_bills b ON b.id = c.bill_id
   WHERE b.session_id = 'f91974f1-ad61-4206-8798-77465429800c' AND c.politician_id = '4bd1e5b2-b848-40a7-86b4-bab6140c525c';
  IF v_n <> 13 THEN RAISE EXCEPTION 'CA_0610 gate: expected Karen to cosponsor 13 UT 2026 bills, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN essentials.legislative_bills b ON b.id = c.bill_id
   WHERE b.session_id = 'f91974f1-ad61-4206-8798-77465429800c' AND c.politician_id = '45c54f35-aa6b-498a-88b2-f36e1c3ab553';
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0610 gate: expected Thomas to cosponsor 4 UT 2026 bills, found %', v_n; END IF;
END $$;

COMMIT;
