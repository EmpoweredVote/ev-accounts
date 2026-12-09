-- CA_0663_ms_2026_member_votes_from_vote_sheets.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4x MS follow-ups
-- item 1, combined follow-ups run, worker B5).
--
-- =============================================================================
-- CA_0663: MS 2026 Regular Session (LegiScan session 2249) — 54 member votes corrected from the official vote sheets
-- =============================================================================
-- WHY: the overlap gate (4-ms/overlap-2026, 2026-12-08) found 54 member disagreements between Open States and LegiScan on
-- 1,721 paired roll calls (all on "totals differ" pairs: LegiScan's totals there are off by the same member). Every one was
-- read on the Legislature's vote sheet Open States cites (billstatus.ls.state.ms.us/2026/pdf/votes/<chamber>/<seq>.pdf, fetched
-- 2026-12-08, sha256 in .planning/research/bill-history/followups/ms/sheets/INDEX.txt): in all 54 the sheet agrees with Open
-- States, not LegiScan. The sheet is prose ("Yeas--…. Total--N."); each list's length was asserted equal to its printed total,
-- and every sheet's lists add up to the whole chamber (122 House, 52 Senate). Control: one flipped value → 1 mismatch
-- (followups/ms/bin/mscheck.py). The stored rows are LegiScan's (the weekly job's) and wrong.
--
-- OLD VALUES (read 2026-12-08 from production; every row source 'legiscan', session 2b487304-…), old -> new, with the sheet:
--   d48454f8-7a1c-4e86-b116-830d13679fd9 Mike Thompson            legiscan-1633306 SB2587  2026-02-13 yea        -> not_voting sheet senate/0390003.pdf (Absent and those not voting)
--   ccaa09a6-7cc9-4fbc-836b-c2eeac6a071f Stacey Hobgood-Wilkes    legiscan-1664785 SB2824  2026-03-17 not_voting -> yea        sheet house/0710006.pdf (Yeas)
--   205772b8-08e4-4d6c-8483-195d53dfb0f9 Jeff Tate                legiscan-1645456 SB2824  2026-02-25 not_voting -> yea        sheet senate/0510004.pdf (Yeas)
--   4de92ec8-44d1-4d07-9d04-9d8e863772f5 Jeff Tate                legiscan-1645650 SB2867  2026-02-25 not_voting -> yea        sheet senate/0510005.pdf (Yeas)
--   99a49408-606b-4798-814d-25c6be1855f4 Stacey Hobgood-Wilkes    legiscan-1664071 SB3110  2026-03-17 not_voting -> yea        sheet house/0710010.pdf (Yeas)
--   65e5269d-60ff-4c9a-a7a5-ad4d111292d7 Carolyn Crawford         legiscan-1653049 SB2018  2026-03-04 not_voting -> yea        sheet house/0580013.pdf (Yeas)
--   96de03fe-f501-4c5c-89f1-b238ecd7cf7a Jeff Tate                legiscan-1645267 SB2840  2026-02-25 not_voting -> yea        sheet senate/0510008.pdf (Yeas)
--   c69ea1d2-4eca-4e2e-b48e-0e4e7e97cc2f Troy Smith               legiscan-1625156 HB981   2026-02-05 yea        -> nay        sheet house/0310027.pdf (Nays)
--   55a13c02-933d-4dfe-a124-2089e2c7f646 Jeff Tate                legiscan-1645332 SB2868  2026-02-25 not_voting -> yea        sheet senate/0510010.pdf (Yeas)
--   2b183a3f-4d69-4d00-b5bc-f6cd00281a80 Lester Carpenter         legiscan-1628638 HB672   2026-02-10 yea        -> nay        sheet house/0360011.pdf (Nays)
--   d87fce9f-e59f-46f9-88ca-d482981e11ab Stacey Hobgood-Wilkes    legiscan-1655241 SB2110  2026-03-05 not_voting -> yea        sheet house/0590030.pdf (Yeas)
--   751da86f-799e-451b-aebe-0a8cd9205ce0 Carolyn Crawford         legiscan-1655379 SB3111  2026-03-05 yea        -> nay        sheet house/0590014.pdf (Nays)
--   a360a273-6481-4a62-acbe-5ee0dec9f4c0 Omeria Scott             legiscan-1644215 HB4040  2026-02-25 not_voting -> yea        sheet house/0510017.pdf (Yeas)
--   d4527720-4a96-4c36-82e0-9313e04582a6 Stacey Hobgood-Wilkes    legiscan-1672308 SB3070  2026-03-29 not_voting -> yea        sheet house/0830055.pdf (Yeas)
--   fcb06950-257c-43a8-aab5-ded3f77769d5 Juan Barnett             legiscan-1643609 SB3105  2026-02-24 not_voting -> yea        sheet senate/0500004.pdf (Yeas)
--   2f9ed0b0-b6f9-4f93-ad03-db1d7dbaa536 Jeffrey Hulum III        legiscan-1630558 HB1597  2026-02-11 yea        -> nay        sheet house/0370006.pdf (Nays)
--   8a14a86b-1571-4e8c-a418-aad997d48962 Mike Thompson            legiscan-1633517 SB2208  2026-02-13 yea        -> not_voting sheet senate/0390002.pdf (Absent and those not voting)
--   258a2b1a-3fd7-47e2-8e0e-7ccb9755e124 Brad Mattox              legiscan-1618573 HB1117  2026-01-28 yea        -> not_voting sheet house/0230009.pdf (Absent or those not voting)
--   70a28c20-5ae2-4c5d-b64b-a2b838043d43 Keith Jackson            legiscan-1623753 HB1665  2026-02-04 not_voting -> yea        sheet house/0300038.pdf (Yeas)
--   2daac3de-c221-4bdf-b3a1-af8310925c52 Gregory Elliott          legiscan-1655218 SB2432  2026-03-05 nay        -> yea        sheet house/0590032.pdf (Yeas)
--   e0221943-eae8-4bc4-9fae-c3969fee83d0 Stacey Hobgood-Wilkes    legiscan-1655218 SB2432  2026-03-05 not_voting -> yea        sheet house/0590032.pdf (Yeas)
--   14e340d9-cabb-46af-bc97-3ecfd22523e3 Mark Tullos              legiscan-1663531 HB4003  2026-03-16 not_voting -> yea        sheet house/0700005.pdf (Yeas)
--   c8605267-4a18-43ab-9e67-ec9281f6579f Jeff Tate                legiscan-1645464 SB3227  2026-02-25 not_voting -> yea        sheet senate/0510015.pdf (Yeas)
--   19e592be-6cd3-4915-99cd-02e83c6d57d7 Carolyn Crawford         legiscan-1653647 SB2288  2026-03-04 not_voting -> yea        sheet house/0580044.pdf (Yeas)
--   d17615ff-c8ed-48eb-a3ea-a9972fcfb816 Jeff Tate                legiscan-1645248 SB3109  2026-02-25 not_voting -> yea        sheet senate/0510006.pdf (Yeas)
--   1b68ac92-fb27-4939-8ad1-a8d4f3bb3c3e Jeff Tate                legiscan-1645386 SB3116  2026-02-25 not_voting -> yea        sheet senate/0510018.pdf (Yeas)
--   379dd2bc-7ff6-4961-bc19-f951e86e3b64 Jeff Tate                legiscan-1649991 HB1758  2026-03-02 not_voting -> yea        sheet senate/0560002.pdf (Yeas)
--   2141488b-4ce2-44e1-a4e9-c40b5ec25a6a Stacey Hobgood-Wilkes    legiscan-1655704 SB2314  2026-03-05 not_voting -> yea        sheet house/0590031.pdf (Yeas)
--   ae5196b3-154a-4637-bb44-374a33e853cf Stacey Hobgood-Wilkes    legiscan-1672255 HB1912  2026-03-29 not_voting -> yea        sheet house/0830019.pdf (Yeas)
--   08d52865-f3ea-415a-bf79-d31c3bac4782 Jeff Tate                legiscan-1645502 SB3229  2026-02-25 not_voting -> yea        sheet senate/0510017.pdf (Yeas)
--   b4f2c19c-9d16-4f04-9108-ad13947f15b4 Omeria Scott             legiscan-1644579 HB4060  2026-02-25 not_voting -> nay        sheet house/0510019.pdf (Nays)
--   fc7df9c3-f453-4439-b49a-c8b35d61d770 Earle S. Banks           legiscan-1675123 SB2828  2026-04-01 yea        -> nay        sheet house/0860011.pdf (Nays)
--   70dc0733-8eb1-4c0a-8c08-552664babda6 Jeffery Harness          legiscan-1675123 SB2828  2026-04-01 yea        -> nay        sheet house/0860011.pdf (Nays)
--   2f59f017-980e-47ac-a3d5-576212cfe951 John W. Hines, Sr.       legiscan-1675123 SB2828  2026-04-01 yea        -> nay        sheet house/0860011.pdf (Nays)
--   63450346-0f1d-4dcc-a320-fa8e79275bbd Jeff Tate                legiscan-1645108 SB3124  2026-02-25 not_voting -> yea        sheet senate/0510014.pdf (Yeas)
--   8a1faf49-7ac5-4159-9419-173f0479cf22 Stacey Hobgood-Wilkes    legiscan-1672208 SB3111  2026-03-29 not_voting -> yea        sheet house/0830067.pdf (Yeas)
--   b0c8f586-5dd3-4e8a-ba00-baba7b8d313c Carolyn Crawford         legiscan-1664068 SB3229  2026-03-17 not_voting -> yea        sheet house/0710004.pdf (Yeas)
--   727ca834-33f6-44f3-8651-a22a3181d508 Stacey Hobgood-Wilkes    legiscan-1673966 HB1662  2026-03-31 yea        -> nay        sheet house/0850014.pdf (Nays)
--   a8d31a62-0704-40c4-b430-8ba0c4753f8e Jansen T. Owen           legiscan-1673966 HB1662  2026-03-31 yea        -> nay        sheet house/0850014.pdf (Nays)
--   9db43448-f5a2-4175-be8f-f4ef6aa9d35b Carolyn Crawford         legiscan-1654866 SB2835  2026-03-05 not_voting -> yea        sheet house/0590009.pdf (Yeas)
--   ae1b2523-b309-4089-bbd7-c9691eb5423b Carolyn Crawford         legiscan-1655011 SB2873  2026-03-05 not_voting -> yea        sheet house/0590012.pdf (Yeas)
--   045d2ba5-dbbc-4449-b316-ef8aa7b53063 Mark Tullos              legiscan-1663442 HB4112  2026-03-16 not_voting -> yea        sheet house/0700006.pdf (Yeas)
--   28e2cd6a-cc73-46f0-b378-f09e789e7da9 Jeramey Anderson         legiscan-1673172 HB1896  2026-03-30 yea        -> not_voting sheet house/0840042.pdf (Absent or those not voting)
--   b3aa48b7-d734-475b-b65c-8d79e2b06f6c Omeria Scott             legiscan-1644109 HB4065  2026-02-25 not_voting -> nay        sheet house/0510020.pdf (Nays)
--   40c06949-0f50-4c40-a639-cc35240508c2 Jeff Tate                legiscan-1645124 SB3110  2026-02-25 not_voting -> yea        sheet senate/0510012.pdf (Yeas)
--   1654eb46-c97d-4a25-a016-be2027599331 Juan Barnett             legiscan-1642807 SB3104  2026-02-24 not_voting -> yea        sheet senate/0500003.pdf (Yeas)
--   ab283419-0432-4b52-b79f-f4c1ec9a354b Stacey Hobgood-Wilkes    legiscan-1672287 HB1989  2026-03-29 not_voting -> yea        sheet house/0830062.pdf (Yeas)
--   7c1ef44b-129d-4235-b11f-ecb469a2aab0 Jeff Tate                legiscan-1645573 SB3228  2026-02-25 not_voting -> yea        sheet senate/0510016.pdf (Yeas)
--   a0a0ba29-48fb-4d44-86b3-5d70f5a03c25 Stacey Hobgood-Wilkes    legiscan-1655378 SB2471  2026-03-05 not_voting -> yea        sheet house/0590033.pdf (Yeas)
--   c0885ff1-ff7c-40b9-8140-a83a46608932 Jeff Tate                legiscan-1645406 SB3191  2026-02-25 not_voting -> yea        sheet senate/0510020.pdf (Yeas)
--   4c0d7cdb-77fd-43bc-9590-c7c3f4b3653c Brad Mattox              legiscan-1618663 HB565   2026-01-28 yea        -> not_voting sheet house/0230010.pdf (Absent or those not voting)
--   2da55954-99df-41d5-992b-8a6d3b4386a6 Omeria Scott             legiscan-1644092 HB1945  2026-02-25 not_voting -> nay        sheet house/0510024.pdf (Nays)
--   1d78b647-371a-4df8-bbf9-2b0326ef7f0b Stacey Hobgood-Wilkes    legiscan-1672222 SB2726  2026-03-29 not_voting -> yea        sheet house/0830071.pdf (Yeas)
--   1aaaae17-4bcc-4a49-8a50-08740d2582d0 Daryl Porter             legiscan-1615370 HB534   2026-01-21 nay        -> yea        sheet house/0160003.pdf (Yeas)
--
-- NOT CHANGED: yea_count / nay_count (LegiScan's, off by these members); no legiscan-corrections.tsv rows (no 2249 dataset is
-- on disk to check LegiScan's own vote labels against).
-- ⚠ MS 2026 is held by the weekly LegiScan job: it rewrites `position` when one of these bills' LegiScan record changes and does
-- not read the corrections file. Re-apply this file after such a refresh (idempotent).
-- GATE: PRE — the 54 rows exist in MS 2026, source 'legiscan', on their roll calls; all 54 hold the old position (first run) or
-- all 54 the new one (re-run), never a mix. POST — all 54 hold the new position.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0663_ms_2026_member_votes_from_vote_sheets.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0663_rows (vote_id uuid, rc text, old_pos text, new_pos text) ON COMMIT DROP;
INSERT INTO ca0663_rows VALUES
  ('d48454f8-7a1c-4e86-b116-830d13679fd9', 'legiscan-1633306', 'yea', 'not_voting'),  -- Mike Thompson, SB2587 2026-02-13 upper
  ('ccaa09a6-7cc9-4fbc-836b-c2eeac6a071f', 'legiscan-1664785', 'not_voting', 'yea'),  -- Stacey Hobgood-Wilkes, SB2824 2026-03-17 lower
  ('205772b8-08e4-4d6c-8483-195d53dfb0f9', 'legiscan-1645456', 'not_voting', 'yea'),  -- Jeff Tate, SB2824 2026-02-25 upper
  ('4de92ec8-44d1-4d07-9d04-9d8e863772f5', 'legiscan-1645650', 'not_voting', 'yea'),  -- Jeff Tate, SB2867 2026-02-25 upper
  ('99a49408-606b-4798-814d-25c6be1855f4', 'legiscan-1664071', 'not_voting', 'yea'),  -- Stacey Hobgood-Wilkes, SB3110 2026-03-17 lower
  ('65e5269d-60ff-4c9a-a7a5-ad4d111292d7', 'legiscan-1653049', 'not_voting', 'yea'),  -- Carolyn Crawford, SB2018 2026-03-04 lower
  ('96de03fe-f501-4c5c-89f1-b238ecd7cf7a', 'legiscan-1645267', 'not_voting', 'yea'),  -- Jeff Tate, SB2840 2026-02-25 upper
  ('c69ea1d2-4eca-4e2e-b48e-0e4e7e97cc2f', 'legiscan-1625156', 'yea', 'nay'),  -- Troy Smith, HB981 2026-02-05 lower
  ('55a13c02-933d-4dfe-a124-2089e2c7f646', 'legiscan-1645332', 'not_voting', 'yea'),  -- Jeff Tate, SB2868 2026-02-25 upper
  ('2b183a3f-4d69-4d00-b5bc-f6cd00281a80', 'legiscan-1628638', 'yea', 'nay'),  -- Lester Carpenter, HB672 2026-02-10 lower
  ('d87fce9f-e59f-46f9-88ca-d482981e11ab', 'legiscan-1655241', 'not_voting', 'yea'),  -- Stacey Hobgood-Wilkes, SB2110 2026-03-05 lower
  ('751da86f-799e-451b-aebe-0a8cd9205ce0', 'legiscan-1655379', 'yea', 'nay'),  -- Carolyn Crawford, SB3111 2026-03-05 lower
  ('a360a273-6481-4a62-acbe-5ee0dec9f4c0', 'legiscan-1644215', 'not_voting', 'yea'),  -- Omeria Scott, HB4040 2026-02-25 lower
  ('d4527720-4a96-4c36-82e0-9313e04582a6', 'legiscan-1672308', 'not_voting', 'yea'),  -- Stacey Hobgood-Wilkes, SB3070 2026-03-29 lower
  ('fcb06950-257c-43a8-aab5-ded3f77769d5', 'legiscan-1643609', 'not_voting', 'yea'),  -- Juan Barnett, SB3105 2026-02-24 upper
  ('2f9ed0b0-b6f9-4f93-ad03-db1d7dbaa536', 'legiscan-1630558', 'yea', 'nay'),  -- Jeffrey Hulum III, HB1597 2026-02-11 lower
  ('8a14a86b-1571-4e8c-a418-aad997d48962', 'legiscan-1633517', 'yea', 'not_voting'),  -- Mike Thompson, SB2208 2026-02-13 upper
  ('258a2b1a-3fd7-47e2-8e0e-7ccb9755e124', 'legiscan-1618573', 'yea', 'not_voting'),  -- Brad Mattox, HB1117 2026-01-28 lower
  ('70a28c20-5ae2-4c5d-b64b-a2b838043d43', 'legiscan-1623753', 'not_voting', 'yea'),  -- Keith Jackson, HB1665 2026-02-04 lower
  ('2daac3de-c221-4bdf-b3a1-af8310925c52', 'legiscan-1655218', 'nay', 'yea'),  -- Gregory Elliott, SB2432 2026-03-05 lower
  ('e0221943-eae8-4bc4-9fae-c3969fee83d0', 'legiscan-1655218', 'not_voting', 'yea'),  -- Stacey Hobgood-Wilkes, SB2432 2026-03-05 lower
  ('14e340d9-cabb-46af-bc97-3ecfd22523e3', 'legiscan-1663531', 'not_voting', 'yea'),  -- Mark Tullos, HB4003 2026-03-16 lower
  ('c8605267-4a18-43ab-9e67-ec9281f6579f', 'legiscan-1645464', 'not_voting', 'yea'),  -- Jeff Tate, SB3227 2026-02-25 upper
  ('19e592be-6cd3-4915-99cd-02e83c6d57d7', 'legiscan-1653647', 'not_voting', 'yea'),  -- Carolyn Crawford, SB2288 2026-03-04 lower
  ('d17615ff-c8ed-48eb-a3ea-a9972fcfb816', 'legiscan-1645248', 'not_voting', 'yea'),  -- Jeff Tate, SB3109 2026-02-25 upper
  ('1b68ac92-fb27-4939-8ad1-a8d4f3bb3c3e', 'legiscan-1645386', 'not_voting', 'yea'),  -- Jeff Tate, SB3116 2026-02-25 upper
  ('379dd2bc-7ff6-4961-bc19-f951e86e3b64', 'legiscan-1649991', 'not_voting', 'yea'),  -- Jeff Tate, HB1758 2026-03-02 upper
  ('2141488b-4ce2-44e1-a4e9-c40b5ec25a6a', 'legiscan-1655704', 'not_voting', 'yea'),  -- Stacey Hobgood-Wilkes, SB2314 2026-03-05 lower
  ('ae5196b3-154a-4637-bb44-374a33e853cf', 'legiscan-1672255', 'not_voting', 'yea'),  -- Stacey Hobgood-Wilkes, HB1912 2026-03-29 lower
  ('08d52865-f3ea-415a-bf79-d31c3bac4782', 'legiscan-1645502', 'not_voting', 'yea'),  -- Jeff Tate, SB3229 2026-02-25 upper
  ('b4f2c19c-9d16-4f04-9108-ad13947f15b4', 'legiscan-1644579', 'not_voting', 'nay'),  -- Omeria Scott, HB4060 2026-02-25 lower
  ('fc7df9c3-f453-4439-b49a-c8b35d61d770', 'legiscan-1675123', 'yea', 'nay'),  -- Earle S. Banks, SB2828 2026-04-01 lower
  ('70dc0733-8eb1-4c0a-8c08-552664babda6', 'legiscan-1675123', 'yea', 'nay'),  -- Jeffery Harness, SB2828 2026-04-01 lower
  ('2f59f017-980e-47ac-a3d5-576212cfe951', 'legiscan-1675123', 'yea', 'nay'),  -- John W. Hines, Sr., SB2828 2026-04-01 lower
  ('63450346-0f1d-4dcc-a320-fa8e79275bbd', 'legiscan-1645108', 'not_voting', 'yea'),  -- Jeff Tate, SB3124 2026-02-25 upper
  ('8a1faf49-7ac5-4159-9419-173f0479cf22', 'legiscan-1672208', 'not_voting', 'yea'),  -- Stacey Hobgood-Wilkes, SB3111 2026-03-29 lower
  ('b0c8f586-5dd3-4e8a-ba00-baba7b8d313c', 'legiscan-1664068', 'not_voting', 'yea'),  -- Carolyn Crawford, SB3229 2026-03-17 lower
  ('727ca834-33f6-44f3-8651-a22a3181d508', 'legiscan-1673966', 'yea', 'nay'),  -- Stacey Hobgood-Wilkes, HB1662 2026-03-31 lower
  ('a8d31a62-0704-40c4-b430-8ba0c4753f8e', 'legiscan-1673966', 'yea', 'nay'),  -- Jansen T. Owen, HB1662 2026-03-31 lower
  ('9db43448-f5a2-4175-be8f-f4ef6aa9d35b', 'legiscan-1654866', 'not_voting', 'yea'),  -- Carolyn Crawford, SB2835 2026-03-05 lower
  ('ae1b2523-b309-4089-bbd7-c9691eb5423b', 'legiscan-1655011', 'not_voting', 'yea'),  -- Carolyn Crawford, SB2873 2026-03-05 lower
  ('045d2ba5-dbbc-4449-b316-ef8aa7b53063', 'legiscan-1663442', 'not_voting', 'yea'),  -- Mark Tullos, HB4112 2026-03-16 lower
  ('28e2cd6a-cc73-46f0-b378-f09e789e7da9', 'legiscan-1673172', 'yea', 'not_voting'),  -- Jeramey Anderson, HB1896 2026-03-30 lower
  ('b3aa48b7-d734-475b-b65c-8d79e2b06f6c', 'legiscan-1644109', 'not_voting', 'nay'),  -- Omeria Scott, HB4065 2026-02-25 lower
  ('40c06949-0f50-4c40-a639-cc35240508c2', 'legiscan-1645124', 'not_voting', 'yea'),  -- Jeff Tate, SB3110 2026-02-25 upper
  ('1654eb46-c97d-4a25-a016-be2027599331', 'legiscan-1642807', 'not_voting', 'yea'),  -- Juan Barnett, SB3104 2026-02-24 upper
  ('ab283419-0432-4b52-b79f-f4c1ec9a354b', 'legiscan-1672287', 'not_voting', 'yea'),  -- Stacey Hobgood-Wilkes, HB1989 2026-03-29 lower
  ('7c1ef44b-129d-4235-b11f-ecb469a2aab0', 'legiscan-1645573', 'not_voting', 'yea'),  -- Jeff Tate, SB3228 2026-02-25 upper
  ('a0a0ba29-48fb-4d44-86b3-5d70f5a03c25', 'legiscan-1655378', 'not_voting', 'yea'),  -- Stacey Hobgood-Wilkes, SB2471 2026-03-05 lower
  ('c0885ff1-ff7c-40b9-8140-a83a46608932', 'legiscan-1645406', 'not_voting', 'yea'),  -- Jeff Tate, SB3191 2026-02-25 upper
  ('4c0d7cdb-77fd-43bc-9590-c7c3f4b3653c', 'legiscan-1618663', 'yea', 'not_voting'),  -- Brad Mattox, HB565 2026-01-28 lower
  ('2da55954-99df-41d5-992b-8a6d3b4386a6', 'legiscan-1644092', 'not_voting', 'nay'),  -- Omeria Scott, HB1945 2026-02-25 lower
  ('1d78b647-371a-4df8-bbf9-2b0326ef7f0b', 'legiscan-1672222', 'not_voting', 'yea'),  -- Stacey Hobgood-Wilkes, SB2726 2026-03-29 lower
  ('1aaaae17-4bcc-4a49-8a50-08740d2582d0', 'legiscan-1615370', 'nay', 'yea'); -- Daryl Porter, HB534 2026-01-21 lower

DO $$
DECLARE v_bad text; v_old int; v_new int;
BEGIN
  SELECT string_agg(r.vote_id || ': ' || coalesce(v.external_vote_id || ' ' || v.source || ' ' || v.position, 'missing'), '; ')
    INTO v_bad
    FROM ca0663_rows r LEFT JOIN essentials.legislative_votes v ON v.id = r.vote_id
   WHERE v.id IS NULL OR v.session_id <> '2b487304-32f8-4f76-92e0-0c14c9fbc1d3' OR v.source <> 'legiscan'
      OR v.external_vote_id <> r.rc;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0663 PRE: row is not as expected: %', v_bad; END IF;
  SELECT count(*) FILTER (WHERE v.position = r.old_pos), count(*) FILTER (WHERE v.position = r.new_pos)
    INTO v_old, v_new
    FROM ca0663_rows r JOIN essentials.legislative_votes v ON v.id = r.vote_id;
  IF NOT (v_old = 54 OR v_new = 54) THEN
    RAISE EXCEPTION 'CA_0663 PRE: % of 54 rows hold the recorded old position, % the new one', v_old, v_new;
  END IF;
END $$;

UPDATE essentials.legislative_votes v SET position = r.new_pos
  FROM ca0663_rows r
 WHERE v.id = r.vote_id AND v.position = r.old_pos;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0663_rows r JOIN essentials.legislative_votes v ON v.id = r.vote_id
   WHERE v.position = r.new_pos;
  IF v_n <> 54 THEN RAISE EXCEPTION 'CA_0663 POST: % of 54 rows hold the official position', v_n; END IF;
  RAISE NOTICE 'CA_0663 OK: 54 MS 2026 member votes set from the official vote sheets';
END $$;

COMMIT;
