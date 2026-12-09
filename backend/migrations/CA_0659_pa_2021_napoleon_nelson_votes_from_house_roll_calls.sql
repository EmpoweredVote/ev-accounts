-- CA_0659_pa_2021_napoleon_nelson_votes_from_house_roll_calls.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 9x PA Nelson votes,
-- combined follow-ups run, worker B4).
--
-- =============================================================================
-- CA_0659: PA 2021-2022 House — 33 stored votes of Rep. Napoleon J. Nelson (HD-154) that carry Rep. Eric Nelson's (HD-57)
-- vote, corrected from the House's own roll calls
-- =============================================================================
-- WHY: the Open States dump (2026-11, personvote.tsv) gives BOTH "NELSON, E" and "NELSON, N" Napoleon's person id
-- (ocd-person/94e57e39-e58d-4374-9506-ece1a01e0ebd) on 91 roll calls of 2021-2022 (Jan-Mar 2021; no other person id is doubled
-- anywhere in the PA dump, scan 2026-12-08). The importer stored one row per member and roll call, so on those 91 roll calls
-- Napoleon's stored row (politician a7add73b, source 'openstates') is his own vote or Eric's. The LegiScan supplement from
-- disk (disk-gaps W3) kept Open States by rule and listed 32 disagreements, all Napoleon.
--
-- PROOF: all 91 House roll call pages, https://www.palegis.us/house/roll-calls/summary?sessYr=2021&sessInd=0&rcNum=<n>
-- (the dump's own source, legis.state.pa.us rc_view_action2.cfm ... rc_nbr=<n>, redirects there), fetched 2026-12-08; copies
-- with sha256 in .planning/research/bill-history/followups/pa/pages/INDEX.txt (pages/rc/). Each page's vote date equals the
-- roll call's date (91 of 91). On every page "NELSON, N" and "NELSON, E" are listed separately; the dump's two options agree
-- with the page on all 91. On 58 the stored row is already Napoleon's vote (both men voted alike on 58). On these 33 the
-- stored row is Eric's vote, opposite to Napoleon's:
--   RCS   3 2021-01-05 HR 3 PN 4                                    old yea -> nay (Eric: yea)
--   RCS  11 2021-01-26 HB 55 PN 34, 2021 A163, BRADFORD             old nay -> yea (Eric: nay)
--   RCS  12 2021-01-26 HB 55 PN 34, 2021 A170, DAVIDSON             old nay -> yea (Eric: nay)
--   RCS  13 2021-01-26 HB 55 PN 34, MOT TABLE, MCCLINTON            old nay -> yea (Eric: nay)
--   RCS  16 2021-01-27 HB 55 PN 34, MCCLINTON, MOT PURS TO RULE 20  old nay -> yea (Eric: nay)
--   RCS  17 2021-01-27 FINAL PASSAGE                                old yea -> nay (Eric: yea)
--   RCS  18 2021-01-27 FINAL PASSAGE                                old yea -> nay (Eric: yea)
--   RCS  26 2021-02-04 FINAL PASSAGE                                old yea -> nay (Eric: yea)
--   RCS  33 2021-02-05 FINAL PASSAGE                                old yea -> nay (Eric: yea)
--   RCS  36 2021-02-05 FINAL PASSAGE                                old yea -> nay (Eric: yea)
--   RCS  40 2021-03-15 HB 230 PN 385, 2021 A307, BRADFORD           old nay -> yea (Eric: nay)
--   RCS  41 2021-03-15 HB 230 PN 385, 2021 A310, BRADFORD           old nay -> yea (Eric: nay)
--   RCS  42 2021-03-15 HB 230 PN 385, 2021 A308, N. NELSON          old nay -> yea (Eric: nay)
--   RCS  43 2021-03-15 HB 230 PN 385, 2021 A317, BOYLE              old nay -> yea (Eric: nay)
--   RCS  44 2021-03-15 HB 230 PN 385, 2021 A320, WEBSTER            old nay -> yea (Eric: nay)
--   RCS  45 2021-03-15 HB 103 PN 73, 2021 A353, BRIGGS              old nay -> yea (Eric: nay)
--   RCS  46 2021-03-15 HB 103 PN 73, 2021 A355, SHUSTERMAN          old nay -> yea (Eric: nay)
--   RCS  47 2021-03-15 HB 103 PN 73, 2021 A436, SUSP RULES, KENYATT old nay -> yea (Eric: nay)
--   RCS  50 2021-03-15 HB 185 PN 153, 2021 A365, KINKEAD            old nay -> yea (Eric: nay)
--   RCS  56 2021-03-16 FINAL PASSAGE                                old yea -> nay (Eric: yea)
--   RCS  59 2021-03-16 FINAL PASSAGE                                old yea -> nay (Eric: yea)
--   RCS  64 2021-03-17 SB 87 PN 64, 2021 A464, SOLOMON              old nay -> yea (Eric: nay)
--   RCS  65 2021-03-17 SB 87 PN 64, 2021 A465, SOLOMON              old nay -> yea (Eric: nay)
--   RCS  68 2021-03-17 HB 184 PN 152, 2021 A356, HOHENSTEIN         old nay -> yea (Eric: nay)
--   RCS  69 2021-03-17 SB 84 PN 66, 2021 A444, MULLERY              old nay -> yea (Eric: nay)
--   RCS  74 2021-03-17 HB 881 PN 866, 2021 A424, ROZZI              old nay -> yea (Eric: nay)
--   RCS  79 2021-03-22 FINAL PASSAGE                                old yea -> nay (Eric: yea)
--   RCS  80 2021-03-22 FINAL PASSAGE                                old yea -> nay (Eric: yea)
--   RCS  95 2021-03-23 HB 606 PN 941, 2021 A472, EMRICK             old yea -> nay (Eric: yea)
--   RCS  96 2021-03-23 HB 606 PN 941, 2021 A484, DELISSIO           old nay -> yea (Eric: nay)
--   RCS 102 2021-03-24 HB 14 PN 1017, CONCUR                        old nay -> yea (Eric: nay)
--   RCS 103 2021-03-24 FINAL PASSAGE                                old yea -> nay (Eric: yea)
--   RCS 110 2021-03-24 HB 746 PN 731, 2021 A581, SCHLOSSBERG        old nay -> yea (Eric: nay)
--
-- OLD VALUES: the "old" column above (essentials.legislative_votes.position of each id below). New: the "->" column.
-- Not changed: Eric Nelson's own votes (his trusted LegiScan rows, written by the supplement on 90 of the 91 roll calls).
-- ⚠ A full re-load of PA 2021-2022 from the same dump would write the wrong rows again: re-apply this file after one.
--
-- WHAT THIS DOES: updates 33 rows' position. Idempotent: a re-run updates 0 and the gate passes. Rollback: set each id
-- back to its old value (the list above).
-- GATE: PRE — each id is Napoleon Nelson's 'openstates' row of that ocd-vote, with the old (or, on a re-run, the new) value.
--   POST — all 33 rows hold the House's value.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0659_pa_2021_napoleon_nelson_votes_from_house_roll_calls.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0659_fix (vote_id uuid, ocd_vote text, rcs int, vote_day date, old_pos text, new_pos text) ON COMMIT DROP;
INSERT INTO ca0659_fix VALUES
  ('4f83274e-f0ac-49a3-a7b5-fb4747ccb247', 'ocd-vote/1dd956c3-ccd1-4306-9a54-2d749c2a654d', 3, '2021-01-05', 'yea', 'nay'),
  ('c53e719a-be19-4f6d-bd58-d4c7cb2f4add', 'ocd-vote/7f2c28a5-af49-43d3-ad99-5d3bc6e10037', 11, '2021-01-26', 'nay', 'yea'),
  ('344ef09e-4ad1-406e-8023-2571fc97bc33', 'ocd-vote/bfc46e40-0d1e-4e20-b648-55e3683145f5', 12, '2021-01-26', 'nay', 'yea'),
  ('5a61d25b-af5b-4d4a-a8ee-691ddc26239d', 'ocd-vote/f238eedb-d195-4f71-a752-dfeb40158a7f', 13, '2021-01-26', 'nay', 'yea'),
  ('cbfa494f-8be3-41ba-a7ab-0dd9b74b3f5b', 'ocd-vote/d8d28a38-bdfe-4ea1-b415-98c40fe94d6e', 16, '2021-01-27', 'nay', 'yea'),
  ('8b97344c-b0d4-40d5-b267-43087311251b', 'ocd-vote/10b1e8bd-7332-45eb-b5e8-549be2b581ba', 17, '2021-01-27', 'yea', 'nay'),
  ('cd05b471-b887-45f2-a7b1-be158fb6cdac', 'ocd-vote/494aec49-bb09-4f0d-8988-971db40f4585', 18, '2021-01-27', 'yea', 'nay'),
  ('62d89967-7275-403d-b044-525d868a8661', 'ocd-vote/bb899b69-7a18-4d4b-aa2f-14ccbb8f948f', 26, '2021-02-04', 'yea', 'nay'),
  ('1682e72a-68de-490d-8191-f93a58d16685', 'ocd-vote/211c9011-3c46-455d-9eb2-79dc13e49cf7', 33, '2021-02-05', 'yea', 'nay'),
  ('6a9088e6-d57c-4f53-bf87-73181670b79b', 'ocd-vote/a111e76d-8432-478f-80c3-ce4fd9cd16b8', 36, '2021-02-05', 'yea', 'nay'),
  ('ff97a245-ab45-417d-9e7c-b5db2cd5269b', 'ocd-vote/d1b48c5f-5ad0-4767-8291-4a392ab8ee6e', 40, '2021-03-15', 'nay', 'yea'),
  ('864eb57f-b227-43ae-87fa-505918f78aba', 'ocd-vote/b4e905d3-6771-49ce-9205-aaaabcb6065a', 41, '2021-03-15', 'nay', 'yea'),
  ('1470ef58-e70a-4f4d-892e-9caa32807d4b', 'ocd-vote/291bc3a9-5d82-425a-89ed-249019e5fd7e', 42, '2021-03-15', 'nay', 'yea'),
  ('cf470b27-3d9a-4ef0-9ec0-29e8aaaf091e', 'ocd-vote/024d5a03-37b9-4ede-aed1-db5a4e86b375', 43, '2021-03-15', 'nay', 'yea'),
  ('ff4570cd-c324-4815-98c3-0a2db375cb2b', 'ocd-vote/952ccdbb-f232-4258-a609-e148016fe094', 44, '2021-03-15', 'nay', 'yea'),
  ('6204b966-cbca-4e14-965d-3781bcbbc67f', 'ocd-vote/7302fe89-45e7-4940-a2bd-c4c2ab9eae8c', 45, '2021-03-15', 'nay', 'yea'),
  ('0136e94f-0d68-4f4f-802a-a187e7ae96db', 'ocd-vote/d4e76f70-fe39-4d30-addc-ec44f7c54d42', 46, '2021-03-15', 'nay', 'yea'),
  ('1202a0ef-da55-4ff3-bff4-a19912deb325', 'ocd-vote/1f6cbcf1-a24c-466f-a87c-42a72e1298d3', 47, '2021-03-15', 'nay', 'yea'),
  ('6b9b8c7c-9795-4f2c-b553-16b4676f51df', 'ocd-vote/3b5d25d0-ca66-44f2-8299-0c1ac79592ad', 50, '2021-03-15', 'nay', 'yea'),
  ('47ea01e8-c3a6-44ec-97ab-0cf3354b74c0', 'ocd-vote/ca898419-66fb-42a4-b698-144414dea4a7', 56, '2021-03-16', 'yea', 'nay'),
  ('f25d3121-a577-4c53-a572-8220e16e486c', 'ocd-vote/456b306d-66b3-40ab-9393-dc2841132ae3', 59, '2021-03-16', 'yea', 'nay'),
  ('abb22f41-430c-417f-880c-daf555e57ee0', 'ocd-vote/44ebed22-f917-4cfb-90ea-02fff268df39', 64, '2021-03-17', 'nay', 'yea'),
  ('56936798-60b8-4da4-938b-248ea99dcb04', 'ocd-vote/616013ca-767e-4134-b537-d1e504bbfc02', 65, '2021-03-17', 'nay', 'yea'),
  ('c6647a8a-75bc-449a-90aa-034a45f15afa', 'ocd-vote/d541a049-eaf4-4abe-b25a-f3a1c31593b1', 68, '2021-03-17', 'nay', 'yea'),
  ('4e3a2795-aea2-4d64-bb8f-5389dcfba5f6', 'ocd-vote/547f1ba4-03c0-46eb-9cb3-f3625780f171', 69, '2021-03-17', 'nay', 'yea'),
  ('044c9124-e994-40cf-8887-ebcedb28b404', 'ocd-vote/78ab69ee-0682-4538-b2d0-e74db67f8a93', 74, '2021-03-17', 'nay', 'yea'),
  ('715f8d49-679e-4802-bfdb-f7830e97ae20', 'ocd-vote/fdb27c94-aa73-4d85-9f76-4e891a5bb987', 79, '2021-03-22', 'yea', 'nay'),
  ('ec8366f8-cc3d-40c6-9d2a-1c17c1753e40', 'ocd-vote/5f60a709-3f98-42e5-a310-2b61399db439', 80, '2021-03-22', 'yea', 'nay'),
  ('736a56af-a902-49d9-8331-e29a94503e70', 'ocd-vote/20067ff9-4849-4d05-809c-eca66109694b', 95, '2021-03-23', 'yea', 'nay'),
  ('ba28f11e-0479-474d-9c23-deb5e970edac', 'ocd-vote/42ec83a6-bc65-4928-a0a5-87e7f8367e2c', 96, '2021-03-23', 'nay', 'yea'),
  ('5d88a1b0-765b-4973-a1a4-15fc006a80bb', 'ocd-vote/2ef07520-a137-479c-89c9-1ba155a3f087', 102, '2021-03-24', 'nay', 'yea'),
  ('4152d5dc-7d02-484c-93b7-0188ad6b9a73', 'ocd-vote/8fb2b7ac-d7ed-41aa-9397-de5dd46b6347', 103, '2021-03-24', 'yea', 'nay'),
  ('47ec09fd-0bbb-46f7-89a5-d8e99f0e2839', 'ocd-vote/5e1291ad-a08c-4bce-9d08-e65794b8d7ba', 110, '2021-03-24', 'nay', 'yea');

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT count(*) INTO v_n FROM ca0659_fix;
  IF v_n <> 33 THEN RAISE EXCEPTION 'CA_0659 PRE: % rows listed, expected 33', v_n; END IF;
  SELECT string_agg(f.rcs || ': ' || coalesce(v.politician_id::text || ' ' || v.source || ' ' || v.external_vote_id || ' ' || v.position, 'missing'), '; ')
    INTO v_bad
    FROM ca0659_fix f LEFT JOIN essentials.legislative_votes v ON v.id = f.vote_id
   WHERE v.id IS NULL OR v.politician_id <> 'a7add73b-3448-4a7b-a524-9d8931697d6b' OR v.source <> 'openstates'
      OR v.external_vote_id <> f.ocd_vote OR v.vote_date::date <> f.vote_day OR v.position NOT IN (f.old_pos, f.new_pos);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0659 PRE: row is not the expected Napoleon Nelson vote: %', v_bad; END IF;
END $$;

UPDATE essentials.legislative_votes v SET position = f.new_pos
  FROM ca0659_fix f
 WHERE v.id = f.vote_id AND v.position = f.old_pos AND v.politician_id = 'a7add73b-3448-4a7b-a524-9d8931697d6b';

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0659_fix f JOIN essentials.legislative_votes v ON v.id = f.vote_id AND v.position = f.new_pos;
  IF v_n <> 33 THEN RAISE EXCEPTION 'CA_0659 POST: % of 33 rows hold the House value', v_n; END IF;
  RAISE NOTICE 'CA_0659 OK: 33 Napoleon Nelson 2021 votes hold the House roll call value';
END $$;

COMMIT;
