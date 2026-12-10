-- CA_0701_ms_2026_legiscan_tallies_from_vote_sheets.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history 4x MS follow-ups
-- item 2, follow-ups run 3, worker B1).
--
-- =============================================================================
-- CA_0701: MS 2026 Regular Session (LegiScan session 2249) — 50 roll-call tallies set to the legislature's vote sheets
-- =============================================================================
-- WHY: Chris (2026-12-10) ruled that the 14 sitting members with no LegiScan id get their 2026 votes from Open States, without
-- counting a vote twice. That is the ADR 0010 § 3a keep-LegiScan merge (openstates-merge.ts --keep-legiscan). The merge pairs a
-- LegiScan roll call with Open States' only on exact yea and nay totals, so it holds back 67 roll calls whose totals differ, and
-- the 14 members' votes on them are lost. Each of the 67 was read on the vote sheet Open States cites. On these 50 the sheet's
-- totals equal Open States' and LegiScan's stored yea_count / nay_count are wrong (by 1 to 4). On the other 17 the sheet
-- equals LegiScan and Open States' count is wrong (a member left out, or one senator split in two); nothing changes for those.
--
-- PROOF: billstatus.ls.state.ms.us/2026/pdf/votes/<chamber>/<seq>.pdf, fetched 2026-12-08 and 2026-12-10, sha256 (first 16
-- characters below; in full in .planning/research/bill-history/followups/ms/sheets/INDEX.txt and .../ms/fu3/sheets/INDEX.txt).
-- Read by word coordinates (.../ms/fu3/bin/sheet.py): every category list's length equals its printed total, and every sheet
-- lists the whole chamber (122 House, 52 Senate). Members both sources hold on the 67 roll calls: 5,690, 0 differ (after
-- CA_0663), so each pair is one roll call.
--
-- OLD VALUES (read 2026-12-10 from production; every row source 'legiscan', session 2b487304-32f8-4f76-92e0-0c14c9fbc1d3; every
-- row of a roll call held the same yea_count / nay_count; roll_call_id / confirmed_from / worked_out NULL on all 6,164 rows of
-- the 67): roll call, bill, date, chamber, old -> new (rows), sheet
--   legiscan-1615370  HB534   2026-01-21 House  96-18 -> 97-17 (113 rows)  house/0160003.pdf 5989863a7c28fe1e
--   legiscan-1618573  HB1117  2026-01-28 House  115-0 -> 114-0 (113 rows)  house/0230009.pdf 1dfec623f219f599
--   legiscan-1618663  HB565   2026-01-28 House  117-0 -> 116-0 (113 rows)  house/0230010.pdf 9371d5e66f6e63a5
--   legiscan-1623753  HB1665  2026-02-04 House  78-38 -> 79-38 (113 rows)  house/0300038.pdf 754691e3dfa00344
--   legiscan-1625156  HB981   2026-02-05 House  106-11 -> 105-12 (113 rows)  house/0310027.pdf 61d929c43d6361bd
--   legiscan-1628638  HB672   2026-02-10 House  62-47 -> 61-48 (113 rows)  house/0360011.pdf 06b1be2b4aacbab2
--   legiscan-1630558  HB1597  2026-02-11 House  100-16 -> 99-17 (113 rows)  house/0370006.pdf 89fabefb9066a126
--   legiscan-1633517  SB2208  2026-02-13 Senate 40-12 -> 38-12 (46 rows)  senate/0390002.pdf cac3745471c1771d
--   legiscan-1633306  SB2587  2026-02-13 Senate 39-13 -> 37-13 (46 rows)  senate/0390003.pdf 739360ee3af519ab
--   legiscan-1642807  SB3104  2026-02-24 Senate 48-2 -> 49-2 (46 rows)  senate/0500003.pdf 23fcb9e0fcfc9d54
--   legiscan-1643609  SB3105  2026-02-24 Senate 50-0 -> 51-0 (46 rows)  senate/0500004.pdf 4abf1facf7662fe4
--   legiscan-1644092  HB1945  2026-02-25 House  112-0 -> 112-1 (113 rows)  house/0510024.pdf d7d058eacafbde96
--   legiscan-1644215  HB4040  2026-02-25 House  119-0 -> 120-0 (113 rows)  house/0510017.pdf ad62d9ea7f83f816
--   legiscan-1644579  HB4060  2026-02-25 House  115-0 -> 115-1 (113 rows)  house/0510019.pdf 5f7e8a8020ddc420
--   legiscan-1644109  HB4065  2026-02-25 House  113-3 -> 113-4 (113 rows)  house/0510020.pdf f08c2d49fbc60df3
--   legiscan-1645456  SB2824  2026-02-25 Senate 45-3 -> 46-3 (46 rows)  senate/0510004.pdf 483f2343dade39e0
--   legiscan-1645267  SB2840  2026-02-25 Senate 48-1 -> 49-1 (46 rows)  senate/0510008.pdf 2d41a242b81f7d88
--   legiscan-1645650  SB2867  2026-02-25 Senate 48-1 -> 49-1 (46 rows)  senate/0510005.pdf 7019502d6411d49a
--   legiscan-1645332  SB2868  2026-02-25 Senate 49-0 -> 50-0 (46 rows)  senate/0510010.pdf c0faaeabd6925746
--   legiscan-1645248  SB3109  2026-02-25 Senate 49-0 -> 50-0 (46 rows)  senate/0510006.pdf 8d07b364ab51edb3
--   legiscan-1645124  SB3110  2026-02-25 Senate 43-6 -> 44-6 (46 rows)  senate/0510012.pdf a7553377d4490ac0
--   legiscan-1645386  SB3116  2026-02-25 Senate 45-4 -> 46-4 (46 rows)  senate/0510018.pdf 9a9dea36f38af471
--   legiscan-1645108  SB3124  2026-02-25 Senate 45-4 -> 46-4 (46 rows)  senate/0510014.pdf 2e692794dc82950b
--   legiscan-1645406  SB3191  2026-02-25 Senate 49-0 -> 50-0 (46 rows)  senate/0510020.pdf 445e7b2c58b32fbe
--   legiscan-1645464  SB3227  2026-02-25 Senate 49-0 -> 50-0 (46 rows)  senate/0510015.pdf cbdf2d89048d00e2
--   legiscan-1645573  SB3228  2026-02-25 Senate 49-0 -> 50-0 (46 rows)  senate/0510016.pdf 7ca522bae7f0bd1d
--   legiscan-1645502  SB3229  2026-02-25 Senate 49-0 -> 50-0 (46 rows)  senate/0510017.pdf eabfdab2c4fe3531
--   legiscan-1649991  HB1758  2026-03-02 Senate 50-0 -> 51-0 (46 rows)  senate/0560002.pdf a23cc5bcdb67772c
--   legiscan-1653049  SB2018  2026-03-04 House  120-0 -> 121-0 (113 rows)  house/0580013.pdf bccf51bfbb043fac
--   legiscan-1653647  SB2288  2026-03-04 House  117-0 -> 118-0 (113 rows)  house/0580044.pdf f23e5e040b446bcb
--   legiscan-1655241  SB2110  2026-03-05 House  118-0 -> 119-0 (113 rows)  house/0590030.pdf e56554624b33df50
--   legiscan-1655704  SB2314  2026-03-05 House  119-0 -> 120-0 (113 rows)  house/0590031.pdf 4bac9e9d74551512
--   legiscan-1655218  SB2432  2026-03-05 House  84-33 -> 86-32 (113 rows)  house/0590032.pdf e4cd9c2c77a129d5
--   legiscan-1655378  SB2471  2026-03-05 House  117-0 -> 118-0 (113 rows)  house/0590033.pdf 6ff1c5d67a69a98f
--   legiscan-1654866  SB2835  2026-03-05 House  118-0 -> 119-0 (113 rows)  house/0590009.pdf b5fb413b70efbddf
--   legiscan-1655011  SB2873  2026-03-05 House  117-1 -> 118-1 (113 rows)  house/0590012.pdf aed7722186c73eb1
--   legiscan-1655379  SB3111  2026-03-05 House  97-13 -> 96-14 (113 rows)  house/0590014.pdf 5218a4087f86d758
--   legiscan-1663531  HB4003  2026-03-16 House  112-2 -> 114-2 (113 rows)  house/0700005.pdf 542275a8fbd8841d
--   legiscan-1663442  HB4112  2026-03-16 House  113-0 -> 115-0 (113 rows)  house/0700006.pdf e584e8ab230536c1
--   legiscan-1664785  SB2824  2026-03-17 House  117-1 -> 118-1 (113 rows)  house/0710006.pdf 99a2126e8572acf9
--   legiscan-1664071  SB3110  2026-03-17 House  121-0 -> 122-0 (113 rows)  house/0710010.pdf 80be586789789dfc
--   legiscan-1664068  SB3229  2026-03-17 House  115-0 -> 116-0 (113 rows)  house/0710004.pdf a9b5355ed3296157
--   legiscan-1672255  HB1912  2026-03-29 House  115-2 -> 116-2 (113 rows)  house/0830019.pdf 087b1340b057d0c4
--   legiscan-1672287  HB1989  2026-03-29 House  98-11 -> 99-11 (113 rows)  house/0830062.pdf e05e6d063e625f2b
--   legiscan-1672222  SB2726  2026-03-29 House  117-1 -> 118-1 (113 rows)  house/0830071.pdf e150b493f6454e05
--   legiscan-1672308  SB3070  2026-03-29 House  117-0 -> 118-0 (113 rows)  house/0830055.pdf 91da008b6cc17cb6
--   legiscan-1672208  SB3111  2026-03-29 House  98-12 -> 99-12 (113 rows)  house/0830067.pdf 3a49b18a7453b498
--   legiscan-1673172  HB1896  2026-03-30 House  119-0 -> 118-0 (113 rows)  house/0840042.pdf b8bbaad039ff5bf0
--   legiscan-1673966  HB1662  2026-03-31 House  92-8 -> 90-10 (113 rows)  house/0850014.pdf 8cc3f6929f3ebe06
--   legiscan-1675123  SB2828  2026-04-01 House  98-17 -> 94-21 (113 rows)  house/0860011.pdf 4ff0ccf4112e5a48
--
-- GATE: PRE — for each roll call, the session holds exactly the listed number of LegiScan rows and either all hold the old
-- totals (first run) or all the new ones (re-run), never a mix or a third value. POST — all hold the new totals.
-- ⚠ Applied before the keep-LegiScan merge of MS 2026, which turns the crosswalk row to openstates+legiscan, so the weekly
-- LegiScan job loads 2249 add-only afterwards and never rewrites these tallies.
-- ROLLBACK: the same UPDATE with old and new swapped.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0701_ms_2026_legiscan_tallies_from_vote_sheets.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0701_tally (rc text PRIMARY KEY, n int, old_yea int, old_nay int, new_yea int, new_nay int) ON COMMIT DROP;
INSERT INTO ca0701_tally VALUES
  ('legiscan-1615370', 113, 96, 18, 97, 17),
  ('legiscan-1618573', 113, 115, 0, 114, 0),
  ('legiscan-1618663', 113, 117, 0, 116, 0),
  ('legiscan-1623753', 113, 78, 38, 79, 38),
  ('legiscan-1625156', 113, 106, 11, 105, 12),
  ('legiscan-1628638', 113, 62, 47, 61, 48),
  ('legiscan-1630558', 113, 100, 16, 99, 17),
  ('legiscan-1633517', 46, 40, 12, 38, 12),
  ('legiscan-1633306', 46, 39, 13, 37, 13),
  ('legiscan-1642807', 46, 48, 2, 49, 2),
  ('legiscan-1643609', 46, 50, 0, 51, 0),
  ('legiscan-1644092', 113, 112, 0, 112, 1),
  ('legiscan-1644215', 113, 119, 0, 120, 0),
  ('legiscan-1644579', 113, 115, 0, 115, 1),
  ('legiscan-1644109', 113, 113, 3, 113, 4),
  ('legiscan-1645456', 46, 45, 3, 46, 3),
  ('legiscan-1645267', 46, 48, 1, 49, 1),
  ('legiscan-1645650', 46, 48, 1, 49, 1),
  ('legiscan-1645332', 46, 49, 0, 50, 0),
  ('legiscan-1645248', 46, 49, 0, 50, 0),
  ('legiscan-1645124', 46, 43, 6, 44, 6),
  ('legiscan-1645386', 46, 45, 4, 46, 4),
  ('legiscan-1645108', 46, 45, 4, 46, 4),
  ('legiscan-1645406', 46, 49, 0, 50, 0),
  ('legiscan-1645464', 46, 49, 0, 50, 0),
  ('legiscan-1645573', 46, 49, 0, 50, 0),
  ('legiscan-1645502', 46, 49, 0, 50, 0),
  ('legiscan-1649991', 46, 50, 0, 51, 0),
  ('legiscan-1653049', 113, 120, 0, 121, 0),
  ('legiscan-1653647', 113, 117, 0, 118, 0),
  ('legiscan-1655241', 113, 118, 0, 119, 0),
  ('legiscan-1655704', 113, 119, 0, 120, 0),
  ('legiscan-1655218', 113, 84, 33, 86, 32),
  ('legiscan-1655378', 113, 117, 0, 118, 0),
  ('legiscan-1654866', 113, 118, 0, 119, 0),
  ('legiscan-1655011', 113, 117, 1, 118, 1),
  ('legiscan-1655379', 113, 97, 13, 96, 14),
  ('legiscan-1663531', 113, 112, 2, 114, 2),
  ('legiscan-1663442', 113, 113, 0, 115, 0),
  ('legiscan-1664785', 113, 117, 1, 118, 1),
  ('legiscan-1664071', 113, 121, 0, 122, 0),
  ('legiscan-1664068', 113, 115, 0, 116, 0),
  ('legiscan-1672255', 113, 115, 2, 116, 2),
  ('legiscan-1672287', 113, 98, 11, 99, 11),
  ('legiscan-1672222', 113, 117, 1, 118, 1),
  ('legiscan-1672308', 113, 117, 0, 118, 0),
  ('legiscan-1672208', 113, 98, 12, 99, 12),
  ('legiscan-1673172', 113, 119, 0, 118, 0),
  ('legiscan-1673966', 113, 92, 8, 90, 10),
  ('legiscan-1675123', 113, 98, 17, 94, 21);

DO $$
DECLARE r record; s uuid := '2b487304-32f8-4f76-92e0-0c14c9fbc1d3'; n_all int; n_old int; n_new int; bad int := 0; olds int := 0; news int := 0;
BEGIN
  IF (SELECT count(*) FROM ca0701_tally) <> 50 THEN RAISE EXCEPTION 'CA_0701 PRE: expected 50 roll calls'; END IF;
  FOR r IN SELECT * FROM ca0701_tally LOOP
    SELECT count(*), count(*) FILTER (WHERE yea_count = r.old_yea AND nay_count = r.old_nay),
           count(*) FILTER (WHERE yea_count = r.new_yea AND nay_count = r.new_nay)
      INTO n_all, n_old, n_new
      FROM essentials.legislative_votes WHERE session_id = s AND source = 'legiscan' AND external_vote_id = r.rc;
    IF n_all <> r.n OR NOT (n_old = r.n OR n_new = r.n) THEN
      RAISE WARNING 'CA_0701 PRE: % holds % rows (listed %), % old, % new', r.rc, n_all, r.n, n_old, n_new; bad := bad + 1;
    ELSIF n_old = r.n THEN olds := olds + 1; ELSE news := news + 1; END IF;
  END LOOP;
  IF bad > 0 THEN RAISE EXCEPTION 'CA_0701 PRE: % roll call(s) are not as listed', bad; END IF;
  IF olds > 0 AND news > 0 THEN RAISE EXCEPTION 'CA_0701 PRE: % roll calls old, % new: a mix', olds, news; END IF;
  RAISE NOTICE 'CA_0701 PRE: % roll calls at the old totals, % at the new', olds, news;
END $$;

UPDATE essentials.legislative_votes v
   SET yea_count = t.new_yea, nay_count = t.new_nay
  FROM ca0701_tally t
 WHERE v.session_id = '2b487304-32f8-4f76-92e0-0c14c9fbc1d3' AND v.source = 'legiscan' AND v.external_vote_id = t.rc
   AND v.yea_count = t.old_yea AND v.nay_count = t.old_nay;

DO $$
DECLARE bad int;
BEGIN
  SELECT count(*) INTO bad FROM ca0701_tally t
   WHERE (SELECT count(*) FROM essentials.legislative_votes v
           WHERE v.session_id = '2b487304-32f8-4f76-92e0-0c14c9fbc1d3' AND v.source = 'legiscan' AND v.external_vote_id = t.rc
             AND v.yea_count = t.new_yea AND v.nay_count = t.new_nay) <> t.n;
  IF bad > 0 THEN RAISE EXCEPTION 'CA_0701 POST: % roll call(s) not at the sheet totals', bad; END IF;
  RAISE NOTICE 'CA_0701 POST: 50 roll calls (4,511 rows) at the sheet totals';
END $$;

COMMIT;
