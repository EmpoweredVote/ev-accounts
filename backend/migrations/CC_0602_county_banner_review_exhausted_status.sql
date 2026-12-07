-- CC_0602  Add an `exhausted` status to essentials.county_banner_review, and mark the 12
--          Nebraska counties that have been looked at and have nothing usable.
--
-- WHY
-- ---
-- 🔴🔴 A COUNTY THAT HAS BEEN EXHAUSTIVELY REVIEWED READS EXACTLY LIKE ONE NOBODY HAS OPENED.
-- `county_banner_review_status_check` allows only 'pending', 'keep' and 'needs_another_look'.
-- There is no value for "we looked, and there is nothing here", so the finished state and the
-- untouched state are the same row. Twelve Nebraska counties are in that ambiguity today and
-- the only record that they were examined is a markdown file and a review artifact.
--
-- ⚠ This is the shape CC_0590 is about in another table: a FINISHED state that no detector we
-- own can see, because the schema has no way to spell it. A queue that cannot say "done" grows
-- a backlog of work that is already complete.
--
-- 🔴 `exhausted` IS NOT `needs_another_look` AND NOT A SWEEP FAILURE.
--   pending            nobody has decided.
--   keep               a photograph was chosen.
--   needs_another_look come back to this one. An OPEN task.
--   exhausted          somebody came back, and there is nothing usable. A CLOSED task.
-- Both of the last two ship a blank banner. The difference is whether anyone should look again.
--
-- ⚠ AND IT IS NOT `emptyKind`, WHICH ALREADY EXISTS AND IS A DIFFERENT THING.
-- `admin/src/pages/admin/countyBannerReviewState.ts` derives an EmptyKind ('not_swept',
-- 'sweep_failed', 'no_categories', 'no_usable_photograph') at RENDER time, and only for a
-- county whose shortlist is EMPTY. It diagnoses why there is nothing to show. `exhausted` is a
-- RECORDED HUMAN DECISION, and its commonest case is a county with a FULL shortlist of five
-- candidates, none of which is a banner. Howard County has five photographs of licence plates.
-- emptyKind cannot see Howard at all.
--
-- WHAT THIS OVERWRITES
-- --------------------
-- 🔴 The old value of every row this touches, recorded here because nothing else will hold it.
-- All twelve have chosen_title, vertical_anchor and focus NULL both before and after; only
-- `status` changes. Measured on prod 2026-12-07.
--
-- geoid | county       | status BEFORE      | candidates | why it is exhausted
-- ------+--------------+--------------------+------------+----------------------------------
-- 31005 | Arthur       | needs_another_look |     0      | only option was an orbital frame (CC_0600)
-- 31113 | Logan        | needs_another_look |     0      | only option was an orbital frame (CC_0600)
-- 31139 | Pierce       | pending            |     0      | ALL FIVE were orbital frames (CC_0600)
-- 31115 | Loup         | needs_another_look |     0      | the sweep found no candidate
-- 31167 | Stanton      | needs_another_look |     0      | the sweep found no candidate
-- 31009 | Blaine       | needs_another_look |     1      | aerial
-- 31063 | Frontier     | needs_another_look |     2      | aerials
-- 31073 | Gosper       | needs_another_look |     1      | aerial, and its title names FURNAS County
-- 31077 | Greeley      | needs_another_look |     4      | aerials; two name Ord, in VALLEY County
-- 31013 | Box Butte    | needs_another_look |     5      | one indoor press visit; two are posed
--       |              |                    |            | portraits of identifiable private people
-- 31051 | Dixon        | needs_another_look |     5      | one car show, all five red/cyan ANAGLYPH 3D
-- 31093 | Howard       | needs_another_look |     5      | five photographs of LICENCE PLATES
--
-- ⚠ PIERCE IS THE ONE THAT MOVES FROM `pending`, and it is the one to argue about. Nobody ever
-- pressed a button on it: its five candidates were deleted by CC_0600 after its row existed, so
-- its page has been blank ever since. It is exhausted in substance — there is demonstrably
-- nothing to show — and leaving it `pending` says the opposite, that it is waiting for a first
-- look it can never usefully get.
--
-- ⚠ `decided_at` and `decided_by` ARE DELIBERATELY NOT TOUCHED. Eleven of these carry a real
-- review stamp from the operator's own pass; Pierce carries none, and that absence is true —
-- no human pressed a button on it. The status is the claim. The stamp stays what it was.
--
-- 🔴 THE READ PATH SHIPS IN THE SAME CHANGE AS THIS FILE, and must merge before this is applied:
-- the status union in `backend/src/lib/countyBannerReviewService.ts` and
-- `admin/src/pages/admin/countyBannerReviewState.ts`, the zod enum at
-- `backend/src/routes/admin.ts`, the per-status counts in STATES_SQL, and the third button on
-- CountyBannerReviewPage. A row with a status the reader's union does not contain is a silent
-- type lie, not an error.
--
-- SAFETY
-- ------
-- * Widening a CHECK can never reject a row that already passes, so no existing row is at risk.
-- * `blank_ships_blank` is widened the other way — it gains a case — so it is RE-VALIDATED
--   against every row, and the post-verify below proves no exhausted row carries a title.
-- * The twelve geoids are named explicitly. The UPDATE cannot touch a thirteenth.
-- * The post-verify RAISEs on any count that is not exactly what was measured, so an apply
--   against a database that has moved under this file fails loudly instead of half-landing.

BEGIN;

-- ── the status vocabulary ──────────────────────────────────────────────────────────────────
ALTER TABLE essentials.county_banner_review
  DROP CONSTRAINT county_banner_review_status_check;

ALTER TABLE essentials.county_banner_review
  ADD CONSTRAINT county_banner_review_status_check
  CHECK (status = ANY (ARRAY['pending'::text, 'keep'::text,
                             'needs_another_look'::text, 'exhausted'::text]));

-- ── a county with nothing usable must not name a photograph either ─────────────────────────
-- The old rule covered only needs_another_look. An exhausted county ships blank for the same
-- reason, so it gets the same guard: there is no "we decided nothing works, and here is what
-- we chose".
ALTER TABLE essentials.county_banner_review
  DROP CONSTRAINT county_banner_review_blank_ships_blank;

ALTER TABLE essentials.county_banner_review
  ADD CONSTRAINT county_banner_review_blank_ships_blank
  CHECK (status NOT IN ('needs_another_look', 'exhausted') OR chosen_title IS NULL);

-- ── the twelve ─────────────────────────────────────────────────────────────────────────────
UPDATE essentials.county_banner_review
   SET status = 'exhausted'
 WHERE geoid IN ('31005','31113','31139','31115','31167',
                 '31009','31013','31051','31063','31073','31077','31093');

-- ── post-verify: every number here was measured on prod 2026-12-07 ─────────────────────────
DO $$
DECLARE
  exhausted_ne   int;
  exhausted_all  int;
  keep_ne        int;
  open_ne        int;
  with_title     int;
  ne_rows        int;
BEGIN
  SELECT count(*) INTO exhausted_all
    FROM essentials.county_banner_review WHERE status = 'exhausted';
  IF exhausted_all <> 12 THEN
    RAISE EXCEPTION 'CC_0602: expected 12 exhausted rows in all, found %', exhausted_all;
  END IF;

  SELECT count(*) INTO exhausted_ne
    FROM essentials.county_banner_review WHERE status = 'exhausted' AND geoid LIKE '31%';
  IF exhausted_ne <> 12 THEN
    RAISE EXCEPTION 'CC_0602: expected all 12 exhausted rows to be Nebraska, found % there', exhausted_ne;
  END IF;

  -- 🔴 the whole point: nothing is left saying "come back to this" in Nebraska
  SELECT count(*) INTO open_ne
    FROM essentials.county_banner_review
   WHERE geoid LIKE '31%' AND status IN ('pending', 'needs_another_look');
  IF open_ne <> 0 THEN
    RAISE EXCEPTION 'CC_0602: expected 0 open NE counties, found %', open_ne;
  END IF;

  SELECT count(*) INTO keep_ne
    FROM essentials.county_banner_review WHERE geoid LIKE '31%' AND status = 'keep';
  IF keep_ne <> 81 THEN
    RAISE EXCEPTION 'CC_0602: expected 81 NE keeps to be untouched, found %', keep_ne;
  END IF;

  SELECT count(*) INTO ne_rows
    FROM essentials.county_banner_review WHERE geoid LIKE '31%';
  IF ne_rows <> 93 THEN
    RAISE EXCEPTION 'CC_0602: expected 93 NE rows, found %', ne_rows;
  END IF;

  -- the widened constraint, proved rather than trusted
  SELECT count(*) INTO with_title
    FROM essentials.county_banner_review
   WHERE status = 'exhausted' AND chosen_title IS NOT NULL;
  IF with_title <> 0 THEN
    RAISE EXCEPTION 'CC_0602: % exhausted row(s) still name a photograph', with_title;
  END IF;

  RAISE NOTICE 'CC_0602: NE now % keep, % exhausted, 0 open, of % rows', keep_ne, exhausted_ne, ne_rows;
END $$;

COMMIT;
