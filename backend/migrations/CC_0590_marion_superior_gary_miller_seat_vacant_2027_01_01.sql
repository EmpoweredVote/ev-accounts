-- ═══════════════════════════════════════════════════════════════════════════════════════════════
-- CC_0590 — Marion Superior Court: flag Gary L Miller's seat vacant when his term expires
--
-- 🔴🔴 DATED ACT. THIS FILE REFUSES TO RUN BEFORE 2027-01-01. Apply it on or after that morning:
--     node scripts/apply-migration-file.mjs \
--       migrations/CC_0590_marion_superior_gary_miller_seat_vacant_2027_01_01.sql
--   It is idempotent: once the flag is set, a second run is a no-op and still passes.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════
--
-- WHY THIS EXISTS. `CC_0589` closed Gary L Miller's term at 2026-12-31 — the date the Marion County
-- Judicial Selection Committee published for it — and deliberately left `offices.is_vacant = false`,
-- because he still held the seat on the day that migration ran. That is correct until 2026-12-31 and
-- WRONG FROM 2027-01-01, and the way it is wrong is silent.
--
-- 🔴 THE SEAT DOES NOT GO VACANT. IT DISAPPEARS. Both address-search queries end with
--   `AND (p.is_active = true OR o.is_vacant = true)` (`backend/src/lib/districtQueries.ts:337`
--   and `:371`). Occupancy is a LEFT JOIN through `office_current_holder`, so once the term expires
--   `p` is NULL, `p.is_active = true` is NULL, `o.is_vacant = true` is false, and the whole
--   predicate is false: the office row is dropped from the result set entirely. A voter looking up a
--   Marion County address would see 35 Superior Court seats, not 36 with one marked empty.
--
-- 🔴 AND NOTHING WOULD HAVE CAUGHT IT. Measured against production on 2026-12-03, inside a
--   BEGIN/ROLLBACK that expired his term to simulate 2027-01-01:
--     rows returned for the court .......... 35 (was 36)
--     Miller's office still returned ....... NO — the seat has vanished, not gone vacant
--     offices_missing_terms sees it ........ NO — that view needs ZERO term rows, and his closed
--                                            row hides it, so the 238 drift baseline never moves
--     CONTROL: Osborn's flagged vacancy .... yes, still returned — so the predicate is not simply
--                                            broken for everything; it is the MISSING FLAG that
--                                            removes the row
--   The control is the half that matters: without it, "Miller's row is gone" is equally explained by
--   a query that returns nothing at all.
--
-- ⚠ `check:reachability` cannot see it either — DEAD_GEOGRAPHY is per-district, and this district
--   keeps 34 other active holders. No job writes `is_vacant`.
--
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- THE DATE
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- `vacant_since` is the FIRST EMPTY DAY — departure + 1. His term ends ON 2026-12-31, so the first
-- empty day is 2027-01-01. Source, read 2026-12-03, quoted in full in CC_0589's header:
--   Marion County Judicial Selection Committee press release, 2026-03-13,
--   https://www.in.gov/courts/news/2026/0313/ — "By statute, he may complete his current term,
--   which ends on December 31, 2026, but he is ineligible to be retained and will not be on the
--   November ballot."
--
-- ▶ IF A SUCCESSOR HAS ALREADY BEEN SWORN when you come to apply this, do NOT run it. Seat them
--   instead: `essentials.seat_officeholder` on the same office with the date the Indiana Supreme
--   Court's order gives for assuming their duties, exactly as order 24S-MS-110b did for McMath.
--   A seated office needs no flag, and this file's post-verify will tell you so rather than let you
--   publish a filled seat as empty.
--   Katie Melnick and Michelle Waymire were appointed 2026-11-24 for Courts 21 and 20; neither had
--   taken the bench as of the court directory of 2026-11-30, which still listed both as magistrates.
--
-- 🔴 PRIOR VALUES (measured on prod 2026-12-03, after CC_0589):
--   essentials.offices f9fbb544-2a46-46b3-b4e4-219b936a1ef3  is_vacant = false, vacant_since = NULL
--   Its only term: politician 155997ba-ae40-496c-9edc-b784ccf8c5d4 (Gary L Miller),
--   term_start NULL, term_end 2026-12-31, how_ended 'term_expired'.
--
-- @incumbency-decision: no-effect — this file writes no essentials.office_terms row at all. It sets
-- two columns on essentials.offices. `race_candidates.is_incumbent` is a claim about office_terms
-- spans on an election date, and no span moves here.
--
-- Author: Chris Cantrell (CC_).  Slot CC_0590 reserved via `steward slot CC`.
-- Follows: CC_0589.  Controls: backend/scripts/cc_0589-postverify-controls.mjs (§ CC_0590).
-- ═══════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 0. REFUSE TO RUN EARLY, AND REFUSE TO RUN AGAINST A SEAT THAT HAS MOVED ON
-- ───────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_term_end date;
  v_holder   uuid;
BEGIN
  IF CURRENT_DATE < DATE '2027-01-01' THEN
    RAISE EXCEPTION 'CC_0590 refuses to run before 2027-01-01. Gary L Miller holds Marion Superior '
                    'seat f9fbb544-2a46-46b3-b4e4-219b936a1ef3 until 2026-12-31 (committee press '
                    'release of 2026-03-13), and flagging it vacant today would publish a sitting '
                    'judge''s seat as empty. Today is %.', CURRENT_DATE;
  END IF;

  SELECT t.term_end, t.politician_id INTO v_term_end, v_holder
    FROM essentials.office_terms t
   WHERE t.office_id = 'f9fbb544-2a46-46b3-b4e4-219b936a1ef3'
   ORDER BY t.term_start DESC NULLS LAST, t.term_end DESC NULLS LAST
   LIMIT 1;

  -- 🔴 A successor seated in the meantime is the one case where this file must NOT write. Read the
  -- discriminating field — who holds it — not merely whether some term exists.
  IF v_holder IS DISTINCT FROM '155997ba-ae40-496c-9edc-b784ccf8c5d4' THEN
    RAISE EXCEPTION 'CC_0590: the newest term on this office belongs to %, not Gary L Miller. A '
                    'successor has been seated since 2026-12-03 — this file is obsolete, and '
                    'flagging the seat vacant would hide a sitting judge. Delete it.', v_holder;
  END IF;

  IF v_term_end IS DISTINCT FROM DATE '2026-12-31' THEN
    RAISE EXCEPTION 'CC_0590: expected his term to end 2026-12-31, found %. Re-read the source '
                    'before writing a vacancy date.', v_term_end;
  END IF;
END $$;

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 1. FLAG IT
-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- Not `vacate_office`: that helper closes an OPEN term, and this term is already closed on its
-- published date. It would find nothing to close and return false, having set the flag — the same
-- outcome by a longer road, and with a misleading ' | vacated: …' suffix appended to nothing.
-- COALESCE keeps an existing vacant_since, so a re-run cannot move a date somebody else set.
UPDATE essentials.offices
   SET is_vacant    = true,
       vacant_since = COALESCE(vacant_since, DATE '2027-01-01')
 WHERE id = 'f9fbb544-2a46-46b3-b4e4-219b936a1ef3';

-- ───────────────────────────────────────────────────────────────────────────────────────────────
-- 2. POST-VERIFY
-- ───────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_reachable int;
  v_flagged   text;
BEGIN
  -- The point of the whole file: the office must come back through the read path's own predicate.
  SELECT count(*) INTO v_reachable
    FROM essentials.offices o
    LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
    LEFT JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE o.id = 'f9fbb544-2a46-46b3-b4e4-219b936a1ef3'
     AND (p.is_active = true OR o.is_vacant = true);
  IF v_reachable <> 1 THEN
    RAISE EXCEPTION 'post-verify: the seat is still invisible to address search (% row(s)). That is '
                    'the defect this file exists to fix.', v_reachable;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM essentials.offices o
                  WHERE o.id = 'f9fbb544-2a46-46b3-b4e4-219b936a1ef3'
                    AND o.is_vacant AND o.vacant_since::date = DATE '2027-01-01') THEN
    RAISE EXCEPTION 'post-verify: the seat is not flagged vacant from 2027-01-01.';
  END IF;

  -- 🔴 And the court as a whole: two empty seats, named, not counted.
  SELECT string_agg(o.id::text, ', ' ORDER BY o.id::text) INTO v_flagged
    FROM essentials.offices o
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.geo_id = '18097' AND c.name = 'Superior Court Judge' AND o.is_vacant;
  IF v_flagged IS DISTINCT FROM
     'f6df44b5-28f9-4e54-b770-cea68ffb2813, f9fbb544-2a46-46b3-b4e4-219b936a1ef3' THEN
    RAISE EXCEPTION 'post-verify: the offices flagged vacant are [%]. Expected exactly Osborn''s '
                    'and Gary L Miller''s.', coalesce(v_flagged, 'none');
  END IF;

  RAISE NOTICE 'CC_0590 OK — Marion Superior seat f9fbb544 is vacant from 2027-01-01 and reachable '
               'by address again; the court shows 36 seats, 34 held, 2 empty.';
END $$;

COMMIT;
