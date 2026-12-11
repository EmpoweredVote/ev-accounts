-- CA_0718_nd_67_delete_2021_special_session_bill_copies.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history follow-ups run 3,
-- worker B4a).
-- APPLIED to prod 2026-12-10 (apply-migration-file.mjs; DELETE=54 cosponsor links, DELETE=21 bills) under Chris's yes of 2026-12-10.
--
-- =============================================================================
-- CA_0718: ND — delete the 21 copies of the 2021 special session's bills stored under the regular session 67
-- =============================================================================
-- WHY: .planning/todos/2026-12-08-bill-history-4x-nd-followups.md (run 3; found by worker B3). The Open States dump files the
-- 21 bills of North Dakota's 2021 special session (Nov 8-12, 2021) twice: under 67S1 and under the regular session 67 (whose
-- dates are 2021-01-05 to 2021-04-29). Both were loaded, so each bill is stored twice. ndlegis.gov's own API file
-- (api/assembly/67-2021/data/bills.json, read 2026-12-10; copy + sha256 in followups/nd3/api/) files all 21 under
-- session_id 202102 "2021 Special Session" (URL /assembly/67-2021/special/...), and none of the 21 numbers exists in the
-- 2021 Regular Session (202101). The 67 copies even cite the special-session page in the dump. Chris, 2026-12-10: YES,
-- delete the copies under 67 (bills and anything hanging off them), keep 67S1, stop the importer writing them back.
-- What hangs off them (read 2026-12-10): 54 cosponsor links, 21 bill_topic_queue rows (ON DELETE CASCADE), no votes (67 and
-- 67S1 hold no vote rows), no sponsor (sponsor_id NULL on all 21), no row in bill_question_links, bill_record_class,
-- bill_source_subjects, bill_subject_tags, legislative_roll_calls or legislative_sponsorships. The kept 67S1 bills hold every
-- cosponsor of the copies (as cosponsor or sponsor): 0 people lost.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json, read 2026-12-10 before apply) in
-- .planning/research/bill-history/followups/nd3b4a/ca0718-rollback.jsonl (96 lines: 21 legislative_bills, 54
-- legislative_bill_cosponsors, 21 bill_topic_queue; sha256 c2e855b6c0b5948e…). Restore each table with
-- INSERT INTO essentials.<table> SELECT * FROM json_populate_recordset(NULL::essentials.<table>, <rows of that table>), bills first.
-- GUARD: 21 rows in backend/data/bill-history/bill-copies.tsv (session 67, kept_session 67S1; PR #2165 tool): the Open States
-- importer leaves these objects out of 67 from now on.
--
-- GATES: PRE — the 21 ids are the 21 bills of session 67 whose numbers 67S1 also holds, each with no sponsor, no vote row in
-- 67/67S1, no row in the no-cascade tables, and exactly 54 cosponsor links (or none of the 21 is left: a re-run).
-- POST — none of the 21 remains; 67S1 still holds its 21 bills; session 67 holds 914 bills.
-- Every statement reads by primary key, uq_leg_bill_cosponsors, idx_leg_bills_session or idx_leg_votes_session; EXPLAINed 2026-12-10.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0718_nd_67_delete_2021_special_session_bill_copies.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0718_copy (id uuid PRIMARY KEY, number text NOT NULL) ON COMMIT DROP;
INSERT INTO ca0718_copy (id, number) VALUES
  ('dc18f4b0-f7d6-44fb-9c76-11e18765546b', 'HB 1504'),
  ('9225cb69-f159-46e5-acae-11599987d5e5', 'HB 1505'),
  ('52fd34d8-059c-4470-9175-083ccd885a31', 'HB 1506'),
  ('cf2dbfe1-18ad-4f02-8473-682877385840', 'HB 1507'),
  ('47081616-841d-471d-8cf8-cc54b6cdd2a7', 'HB 1508'),
  ('e1e24c49-3fd7-4073-a6fb-0be88bb5887a', 'HB 1509'),
  ('f0066011-7393-4ff0-9edd-58d7239ec36f', 'HB 1510'),
  ('b401de6c-5054-46b7-ac52-8336bd9dc1e3', 'HB 1511'),
  ('9485a6e1-a054-4597-b327-a14757178a61', 'HB 1512'),
  ('7f88cffb-54dd-439e-bc44-01ae668731ea', 'HB 1513'),
  ('f11841db-facf-4ba7-9de3-d329a648653c', 'HB 1514'),
  ('3f426a61-577b-44c5-97fe-7da01765f0e4', 'HB 1515'),
  ('a7d16b76-5401-406c-a23c-4212e08dc98e', 'HB 1516'),
  ('0d0f3f94-fee3-4367-8fb8-07139f184d6b', 'HCR 3049'),
  ('85718bb4-79de-48cd-9664-152f73ebf16b', 'SB 2345'),
  ('6d3a5dcb-0ead-4776-9d37-754fcb990284', 'SB 2346'),
  ('6d15ef96-daef-45d9-8b1b-8bf4a6b21c99', 'SB 2347'),
  ('c20ba8f7-502f-4c11-8615-04195952f9c5', 'SB 2348'),
  ('18aa7096-307c-4315-a70f-cec4764d0fac', 'SB 2349'),
  ('ce6643c1-44d1-4045-815b-7a4ae0d0f27c', 'SB 2350'),
  ('035d5f03-5a11-4cb5-941e-7c670ff20066', 'SB 2351');

DO $$
DECLARE v_left int; v_match int; v_bad int; v_cos int; v_votes int; v_other int;
BEGIN
  SELECT count(*) INTO v_left FROM essentials.legislative_bills WHERE id IN ('dc18f4b0-f7d6-44fb-9c76-11e18765546b', '9225cb69-f159-46e5-acae-11599987d5e5', '52fd34d8-059c-4470-9175-083ccd885a31', 'cf2dbfe1-18ad-4f02-8473-682877385840', '47081616-841d-471d-8cf8-cc54b6cdd2a7', 'e1e24c49-3fd7-4073-a6fb-0be88bb5887a', 'f0066011-7393-4ff0-9edd-58d7239ec36f', 'b401de6c-5054-46b7-ac52-8336bd9dc1e3', '9485a6e1-a054-4597-b327-a14757178a61', '7f88cffb-54dd-439e-bc44-01ae668731ea', 'f11841db-facf-4ba7-9de3-d329a648653c', '3f426a61-577b-44c5-97fe-7da01765f0e4', 'a7d16b76-5401-406c-a23c-4212e08dc98e', '0d0f3f94-fee3-4367-8fb8-07139f184d6b', '85718bb4-79de-48cd-9664-152f73ebf16b', '6d3a5dcb-0ead-4776-9d37-754fcb990284', '6d15ef96-daef-45d9-8b1b-8bf4a6b21c99', 'c20ba8f7-502f-4c11-8615-04195952f9c5', '18aa7096-307c-4315-a70f-cec4764d0fac', 'ce6643c1-44d1-4045-815b-7a4ae0d0f27c', '035d5f03-5a11-4cb5-941e-7c670ff20066');
  IF v_left = 0 THEN RAISE NOTICE 'CA_0718 PRE: none of the 21 copies remains (already applied)'; RETURN; END IF;
  IF v_left <> 21 THEN RAISE EXCEPTION 'CA_0718 PRE: % of the 21 copies remain, expected 21 or 0', v_left; END IF;
  -- each id is a 67 bill with the listed number, no sponsor, and a 67S1 bill of the same number exists
  SELECT count(*) INTO v_match FROM essentials.legislative_bills b JOIN ca0718_copy c ON c.id = b.id
   WHERE b.session_id = '105fe823-d336-4334-b403-720f9572b047' AND b.number = c.number AND b.sponsor_id IS NULL
     AND EXISTS (SELECT 1 FROM essentials.legislative_bills k WHERE k.session_id = '84da425d-9b8d-40a0-9218-ee73eb338483' AND k.number = c.number);
  IF v_match <> 21 THEN RAISE EXCEPTION 'CA_0718 PRE: % of 21 ids are 67 bills with no sponsor whose number 67S1 holds', v_match; END IF;
  SELECT count(*) INTO v_bad FROM essentials.legislative_bills b
   WHERE b.session_id = '105fe823-d336-4334-b403-720f9572b047'
     AND b.number IN (SELECT number FROM ca0718_copy) AND b.id NOT IN ('dc18f4b0-f7d6-44fb-9c76-11e18765546b', '9225cb69-f159-46e5-acae-11599987d5e5', '52fd34d8-059c-4470-9175-083ccd885a31', 'cf2dbfe1-18ad-4f02-8473-682877385840', '47081616-841d-471d-8cf8-cc54b6cdd2a7', 'e1e24c49-3fd7-4073-a6fb-0be88bb5887a', 'f0066011-7393-4ff0-9edd-58d7239ec36f', 'b401de6c-5054-46b7-ac52-8336bd9dc1e3', '9485a6e1-a054-4597-b327-a14757178a61', '7f88cffb-54dd-439e-bc44-01ae668731ea', 'f11841db-facf-4ba7-9de3-d329a648653c', '3f426a61-577b-44c5-97fe-7da01765f0e4', 'a7d16b76-5401-406c-a23c-4212e08dc98e', '0d0f3f94-fee3-4367-8fb8-07139f184d6b', '85718bb4-79de-48cd-9664-152f73ebf16b', '6d3a5dcb-0ead-4776-9d37-754fcb990284', '6d15ef96-daef-45d9-8b1b-8bf4a6b21c99', 'c20ba8f7-502f-4c11-8615-04195952f9c5', '18aa7096-307c-4315-a70f-cec4764d0fac', 'ce6643c1-44d1-4045-815b-7a4ae0d0f27c', '035d5f03-5a11-4cb5-941e-7c670ff20066');
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0718 PRE: 67 holds % other bills with these numbers', v_bad; END IF;
  SELECT count(*) INTO v_cos FROM essentials.legislative_bill_cosponsors WHERE bill_id IN ('dc18f4b0-f7d6-44fb-9c76-11e18765546b', '9225cb69-f159-46e5-acae-11599987d5e5', '52fd34d8-059c-4470-9175-083ccd885a31', 'cf2dbfe1-18ad-4f02-8473-682877385840', '47081616-841d-471d-8cf8-cc54b6cdd2a7', 'e1e24c49-3fd7-4073-a6fb-0be88bb5887a', 'f0066011-7393-4ff0-9edd-58d7239ec36f', 'b401de6c-5054-46b7-ac52-8336bd9dc1e3', '9485a6e1-a054-4597-b327-a14757178a61', '7f88cffb-54dd-439e-bc44-01ae668731ea', 'f11841db-facf-4ba7-9de3-d329a648653c', '3f426a61-577b-44c5-97fe-7da01765f0e4', 'a7d16b76-5401-406c-a23c-4212e08dc98e', '0d0f3f94-fee3-4367-8fb8-07139f184d6b', '85718bb4-79de-48cd-9664-152f73ebf16b', '6d3a5dcb-0ead-4776-9d37-754fcb990284', '6d15ef96-daef-45d9-8b1b-8bf4a6b21c99', 'c20ba8f7-502f-4c11-8615-04195952f9c5', '18aa7096-307c-4315-a70f-cec4764d0fac', 'ce6643c1-44d1-4045-815b-7a4ae0d0f27c', '035d5f03-5a11-4cb5-941e-7c670ff20066');
  IF v_cos <> 54 THEN RAISE EXCEPTION 'CA_0718 PRE: the copies hold % cosponsor links, expected 54', v_cos; END IF;
  SELECT count(*) INTO v_votes FROM essentials.legislative_votes
   WHERE session_id IN ('105fe823-d336-4334-b403-720f9572b047', '84da425d-9b8d-40a0-9218-ee73eb338483') AND bill_id IN ('dc18f4b0-f7d6-44fb-9c76-11e18765546b', '9225cb69-f159-46e5-acae-11599987d5e5', '52fd34d8-059c-4470-9175-083ccd885a31', 'cf2dbfe1-18ad-4f02-8473-682877385840', '47081616-841d-471d-8cf8-cc54b6cdd2a7', 'e1e24c49-3fd7-4073-a6fb-0be88bb5887a', 'f0066011-7393-4ff0-9edd-58d7239ec36f', 'b401de6c-5054-46b7-ac52-8336bd9dc1e3', '9485a6e1-a054-4597-b327-a14757178a61', '7f88cffb-54dd-439e-bc44-01ae668731ea', 'f11841db-facf-4ba7-9de3-d329a648653c', '3f426a61-577b-44c5-97fe-7da01765f0e4', 'a7d16b76-5401-406c-a23c-4212e08dc98e', '0d0f3f94-fee3-4367-8fb8-07139f184d6b', '85718bb4-79de-48cd-9664-152f73ebf16b', '6d3a5dcb-0ead-4776-9d37-754fcb990284', '6d15ef96-daef-45d9-8b1b-8bf4a6b21c99', 'c20ba8f7-502f-4c11-8615-04195952f9c5', '18aa7096-307c-4315-a70f-cec4764d0fac', 'ce6643c1-44d1-4045-815b-7a4ae0d0f27c', '035d5f03-5a11-4cb5-941e-7c670ff20066');
  IF v_votes > 0 THEN RAISE EXCEPTION 'CA_0718 PRE: % vote rows point at the copies', v_votes; END IF;
  SELECT (SELECT count(*) FROM essentials.legislative_roll_calls WHERE bill_id IN ('dc18f4b0-f7d6-44fb-9c76-11e18765546b', '9225cb69-f159-46e5-acae-11599987d5e5', '52fd34d8-059c-4470-9175-083ccd885a31', 'cf2dbfe1-18ad-4f02-8473-682877385840', '47081616-841d-471d-8cf8-cc54b6cdd2a7', 'e1e24c49-3fd7-4073-a6fb-0be88bb5887a', 'f0066011-7393-4ff0-9edd-58d7239ec36f', 'b401de6c-5054-46b7-ac52-8336bd9dc1e3', '9485a6e1-a054-4597-b327-a14757178a61', '7f88cffb-54dd-439e-bc44-01ae668731ea', 'f11841db-facf-4ba7-9de3-d329a648653c', '3f426a61-577b-44c5-97fe-7da01765f0e4', 'a7d16b76-5401-406c-a23c-4212e08dc98e', '0d0f3f94-fee3-4367-8fb8-07139f184d6b', '85718bb4-79de-48cd-9664-152f73ebf16b', '6d3a5dcb-0ead-4776-9d37-754fcb990284', '6d15ef96-daef-45d9-8b1b-8bf4a6b21c99', 'c20ba8f7-502f-4c11-8615-04195952f9c5', '18aa7096-307c-4315-a70f-cec4764d0fac', 'ce6643c1-44d1-4045-815b-7a4ae0d0f27c', '035d5f03-5a11-4cb5-941e-7c670ff20066'))
       + (SELECT count(*) FROM essentials.legislative_sponsorships WHERE bill_id IN ('dc18f4b0-f7d6-44fb-9c76-11e18765546b', '9225cb69-f159-46e5-acae-11599987d5e5', '52fd34d8-059c-4470-9175-083ccd885a31', 'cf2dbfe1-18ad-4f02-8473-682877385840', '47081616-841d-471d-8cf8-cc54b6cdd2a7', 'e1e24c49-3fd7-4073-a6fb-0be88bb5887a', 'f0066011-7393-4ff0-9edd-58d7239ec36f', 'b401de6c-5054-46b7-ac52-8336bd9dc1e3', '9485a6e1-a054-4597-b327-a14757178a61', '7f88cffb-54dd-439e-bc44-01ae668731ea', 'f11841db-facf-4ba7-9de3-d329a648653c', '3f426a61-577b-44c5-97fe-7da01765f0e4', 'a7d16b76-5401-406c-a23c-4212e08dc98e', '0d0f3f94-fee3-4367-8fb8-07139f184d6b', '85718bb4-79de-48cd-9664-152f73ebf16b', '6d3a5dcb-0ead-4776-9d37-754fcb990284', '6d15ef96-daef-45d9-8b1b-8bf4a6b21c99', 'c20ba8f7-502f-4c11-8615-04195952f9c5', '18aa7096-307c-4315-a70f-cec4764d0fac', 'ce6643c1-44d1-4045-815b-7a4ae0d0f27c', '035d5f03-5a11-4cb5-941e-7c670ff20066')) INTO v_other;
  IF v_other > 0 THEN RAISE EXCEPTION 'CA_0718 PRE: % rows in no-cascade tables point at the copies', v_other; END IF;
END $$;

DELETE FROM essentials.legislative_bill_cosponsors WHERE bill_id IN ('dc18f4b0-f7d6-44fb-9c76-11e18765546b', '9225cb69-f159-46e5-acae-11599987d5e5', '52fd34d8-059c-4470-9175-083ccd885a31', 'cf2dbfe1-18ad-4f02-8473-682877385840', '47081616-841d-471d-8cf8-cc54b6cdd2a7', 'e1e24c49-3fd7-4073-a6fb-0be88bb5887a', 'f0066011-7393-4ff0-9edd-58d7239ec36f', 'b401de6c-5054-46b7-ac52-8336bd9dc1e3', '9485a6e1-a054-4597-b327-a14757178a61', '7f88cffb-54dd-439e-bc44-01ae668731ea', 'f11841db-facf-4ba7-9de3-d329a648653c', '3f426a61-577b-44c5-97fe-7da01765f0e4', 'a7d16b76-5401-406c-a23c-4212e08dc98e', '0d0f3f94-fee3-4367-8fb8-07139f184d6b', '85718bb4-79de-48cd-9664-152f73ebf16b', '6d3a5dcb-0ead-4776-9d37-754fcb990284', '6d15ef96-daef-45d9-8b1b-8bf4a6b21c99', 'c20ba8f7-502f-4c11-8615-04195952f9c5', '18aa7096-307c-4315-a70f-cec4764d0fac', 'ce6643c1-44d1-4045-815b-7a4ae0d0f27c', '035d5f03-5a11-4cb5-941e-7c670ff20066');

DELETE FROM essentials.legislative_bills
 WHERE id IN ('dc18f4b0-f7d6-44fb-9c76-11e18765546b', '9225cb69-f159-46e5-acae-11599987d5e5', '52fd34d8-059c-4470-9175-083ccd885a31', 'cf2dbfe1-18ad-4f02-8473-682877385840', '47081616-841d-471d-8cf8-cc54b6cdd2a7', 'e1e24c49-3fd7-4073-a6fb-0be88bb5887a', 'f0066011-7393-4ff0-9edd-58d7239ec36f', 'b401de6c-5054-46b7-ac52-8336bd9dc1e3', '9485a6e1-a054-4597-b327-a14757178a61', '7f88cffb-54dd-439e-bc44-01ae668731ea', 'f11841db-facf-4ba7-9de3-d329a648653c', '3f426a61-577b-44c5-97fe-7da01765f0e4', 'a7d16b76-5401-406c-a23c-4212e08dc98e', '0d0f3f94-fee3-4367-8fb8-07139f184d6b', '85718bb4-79de-48cd-9664-152f73ebf16b', '6d3a5dcb-0ead-4776-9d37-754fcb990284', '6d15ef96-daef-45d9-8b1b-8bf4a6b21c99', 'c20ba8f7-502f-4c11-8615-04195952f9c5', '18aa7096-307c-4315-a70f-cec4764d0fac', 'ce6643c1-44d1-4045-815b-7a4ae0d0f27c', '035d5f03-5a11-4cb5-941e-7c670ff20066')
   AND session_id = '105fe823-d336-4334-b403-720f9572b047';

DO $$
DECLARE v_left int; v_kept int; v_67 int; v_q int;
BEGIN
  SELECT count(*) INTO v_left FROM essentials.legislative_bills WHERE id IN ('dc18f4b0-f7d6-44fb-9c76-11e18765546b', '9225cb69-f159-46e5-acae-11599987d5e5', '52fd34d8-059c-4470-9175-083ccd885a31', 'cf2dbfe1-18ad-4f02-8473-682877385840', '47081616-841d-471d-8cf8-cc54b6cdd2a7', 'e1e24c49-3fd7-4073-a6fb-0be88bb5887a', 'f0066011-7393-4ff0-9edd-58d7239ec36f', 'b401de6c-5054-46b7-ac52-8336bd9dc1e3', '9485a6e1-a054-4597-b327-a14757178a61', '7f88cffb-54dd-439e-bc44-01ae668731ea', 'f11841db-facf-4ba7-9de3-d329a648653c', '3f426a61-577b-44c5-97fe-7da01765f0e4', 'a7d16b76-5401-406c-a23c-4212e08dc98e', '0d0f3f94-fee3-4367-8fb8-07139f184d6b', '85718bb4-79de-48cd-9664-152f73ebf16b', '6d3a5dcb-0ead-4776-9d37-754fcb990284', '6d15ef96-daef-45d9-8b1b-8bf4a6b21c99', 'c20ba8f7-502f-4c11-8615-04195952f9c5', '18aa7096-307c-4315-a70f-cec4764d0fac', 'ce6643c1-44d1-4045-815b-7a4ae0d0f27c', '035d5f03-5a11-4cb5-941e-7c670ff20066');
  SELECT count(*) INTO v_q FROM essentials.bill_topic_queue WHERE bill_id IN ('dc18f4b0-f7d6-44fb-9c76-11e18765546b', '9225cb69-f159-46e5-acae-11599987d5e5', '52fd34d8-059c-4470-9175-083ccd885a31', 'cf2dbfe1-18ad-4f02-8473-682877385840', '47081616-841d-471d-8cf8-cc54b6cdd2a7', 'e1e24c49-3fd7-4073-a6fb-0be88bb5887a', 'f0066011-7393-4ff0-9edd-58d7239ec36f', 'b401de6c-5054-46b7-ac52-8336bd9dc1e3', '9485a6e1-a054-4597-b327-a14757178a61', '7f88cffb-54dd-439e-bc44-01ae668731ea', 'f11841db-facf-4ba7-9de3-d329a648653c', '3f426a61-577b-44c5-97fe-7da01765f0e4', 'a7d16b76-5401-406c-a23c-4212e08dc98e', '0d0f3f94-fee3-4367-8fb8-07139f184d6b', '85718bb4-79de-48cd-9664-152f73ebf16b', '6d3a5dcb-0ead-4776-9d37-754fcb990284', '6d15ef96-daef-45d9-8b1b-8bf4a6b21c99', 'c20ba8f7-502f-4c11-8615-04195952f9c5', '18aa7096-307c-4315-a70f-cec4764d0fac', 'ce6643c1-44d1-4045-815b-7a4ae0d0f27c', '035d5f03-5a11-4cb5-941e-7c670ff20066');
  SELECT count(*) FILTER (WHERE session_id = '84da425d-9b8d-40a0-9218-ee73eb338483'),
         count(*) FILTER (WHERE session_id = '105fe823-d336-4334-b403-720f9572b047')
    INTO v_kept, v_67 FROM essentials.legislative_bills
   WHERE session_id IN ('84da425d-9b8d-40a0-9218-ee73eb338483', '105fe823-d336-4334-b403-720f9572b047');
  IF v_left <> 0 OR v_q <> 0 THEN RAISE EXCEPTION 'CA_0718 POST: % copies and % topic-queue rows remain', v_left, v_q; END IF;
  IF v_kept <> 21 THEN RAISE EXCEPTION 'CA_0718 POST: 67S1 holds % bills, expected 21', v_kept; END IF;
  IF v_67 <> 914 THEN RAISE EXCEPTION 'CA_0718 POST: 67 holds % bills, expected 914', v_67; END IF;
END $$;

COMMIT;
