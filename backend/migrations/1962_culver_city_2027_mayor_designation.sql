-- 1962_culver_city_2027_mayor_designation.sql
--
-- Record Culver City's 2027 designations: Bryan "Bubba" Fish as Mayor and Yasmine-Imani McMorrin
-- as Vice Mayor, elected by the council at the 2026-12-14 reorganization.
--
-- THE RULE THIS APPLIES is migration 1863's, unchanged:
--
--     an office `title` records the seat AS THE BALLOT ELECTS IT. A rotating designation is
--     appended in parentheses; it never replaces the seat identity.
--
-- THE DISCRIMINATOR IS CHECKABLE, NOT A JUDGEMENT CALL: does a `Mayor - <place>` contest appear
-- in the canvass? Culver City's 2026-11-03 ballot carried `Culver City City Council` (2 seats,
-- 5 candidates) and `Culver City Unified School Board` (3 seats) and NO mayoral contest —
-- measured in essentials.races, and consistent with the certified LA County RR/CC result that
-- migration 1953 recorded. The council elects its own Mayor and Vice Mayor each December.
-- So this is the Sahuarita case, not the Marana/Oro Valley case, and the designation belongs in
-- a parenthetical on a council seat.
--
-- ⚠ SHAPE DIFFERS FROM 1863 AND THAT IS DELIBERATE. 1863 found offices titled bare `Mayor` /
--   `Vice Mayor` and WRAPPED them into `Council Member (Mayor)`. Culver City has no such rows:
--   all five seats are titled `Council Member`, because no mayoral seat was ever modelled here
--   (migration 1955's assessment: "at-large, 5 generic Council Member offices, no Mayor/Vice
--   Mayor designation exists at all"). So this file APPENDS to two of the five, and the seat
--   count does not move.
--
-- RECORD BASIS — the City of Culver City's own release, "Culver City Welcomes New Mayor and Vice
-- Mayor, Swears In New Members", culvercity.gov/News/City-Council-Transition-2026, published
-- 2026-12-15 and read 2026-12-16:
--     "...after being elected as Mayor by his fellow City Council Members on Monday,
--      December 14, 2026."
--     "The City Council also elected Council Member Yasmine-Imani McMorrin to serve as Vice
--      Mayor for the coming year."
-- The meeting is Legistar event 6003, matter 27-578 (oath of office; election of Mayor and Vice
-- Mayor). 🔑 LEGISTAR NEVER PUBLISHED THE RESULT — as of 2026-12-16 `matters/35629/histories`
-- returns 0 rows, the matter is last-modified 2026-12-09 and the minutes are still `Draft`. For a
-- reorganization the city's press release is the source of record, not the agenda system.
--
-- WHAT THIS BUYS ON SCREEN, and why it is this mechanism rather than a new one:
-- `essentials/src/lib/groupHierarchy.js` already reads the parenthetical. With no standalone
-- Mayor seat in the body, `isChiefExecFor` promotes the designees into their own sub-group:
--     roleSegment = 'EXEC'; // Mayor / Governor — own sub-group, sorts first
-- and labels it from the parenthetical, so a voter sees "Mayor", not "Council Member (Mayor)".
-- Pinned by `groupHierarchy.test.js` ("Council-appointed Mayor with no separate exec seat
-- (Sahuarita-class)"): the exec sub-group sorts ahead of the council sub-group, Mayor sorts ahead
-- of Vice Mayor, and the Vice Mayor shares the exec sub-group with the Mayor by design — "as
-- Mayor Pro Tem does in Bellflower". No frontend change is needed, and none is made.
--
-- ⚠ A PARENTHETICAL DOES NOT EXPIRE. Unlike a term, this title has no end date; it is true until
--   the next reorganization, roughly 2027-12-13, and nothing will remove it on its own. ▶ OWED:
--   clear or move both parentheticals at the 2027 reorganization. The dated-designation design
--   (docs/superpowers/specs/2026-12-17-rotating-council-designations-design.md) exists to remove
--   this manual step; it is deliberately NOT a dependency of this file.
--
-- ⚠ NOT A SEAT CHANGE. No office is created or removed, no `office_terms` row is touched, and
--   Culver City still has FIVE council seats and five serving members. The `coverage.js` ruling
--   that a rotating mayoralty is not a seat is unaffected — that is exactly why the designation
--   goes in a parenthetical rather than into a sixth office.
--
-- ROLLBACK:
--   BEGIN;
--   UPDATE essentials.offices SET title = 'Council Member'
--    WHERE id IN ('b70b6ff5-097e-45fa-88c0-ed92c06e95e1',
--                 '729f178e-92c8-4fea-a069-4223df8f677e');
--   COMMIT;
--
-- No `@incumbency-decision` line: this file does not write essentials.office_terms.

BEGIN;

DO $$
DECLARE
  v_gov      uuid := '1c63e980-8558-40e4-ba2e-a68e8a30ed6c';
  o_fish     uuid := 'b70b6ff5-097e-45fa-88c0-ed92c06e95e1';
  o_mcmorrin uuid := '729f178e-92c8-4fea-a069-4223df8f677e';
  p_fish     uuid := '6ed5080f-e7cf-493b-9424-80dcbc8d54d0';
  p_mcmorrin uuid := '1408cd55-dccb-40fa-9296-049af125ec6f';
  n int;
BEGIN
  -- P1 — Culver City has exactly 5 council offices, all titled plainly. If a designation is
  --      already present this file must not run twice.
  SELECT count(*) INTO n
    FROM essentials.offices o JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE c.government_id = v_gov AND o.title = 'Council Member';
  IF n <> 5 THEN
    RAISE EXCEPTION 'P1 FAILED: expected 5 plainly-titled Culver City council offices, found %.', n;
  END IF;

  -- P2 — the two targets are the seats held by the two people the city named. Guarding on the
  --      HOLDER, not just the office id: a filename is not identity, and neither is a uuid.
  SELECT count(*) INTO n
    FROM essentials.current_office_holders coh
   WHERE (coh.office_id = o_fish     AND coh.politician_id = p_fish)
      OR (coh.office_id = o_mcmorrin AND coh.politician_id = p_mcmorrin);
  IF n <> 2 THEN
    RAISE EXCEPTION 'P2 FAILED: the two target seats are not currently held by Fish and McMorrin (matched %).', n;
  END IF;

  -- P3 — THE DISCRIMINATOR. If a mayoral CONTEST ever appears for this government the rule no
  --      longer applies and this migration must be re-argued rather than re-run. Tests
  --      races.position_name, which names the contest as the county runs it — NOT offices.title.
  SELECT count(*) INTO n
    FROM essentials.races r
    JOIN essentials.offices  o ON o.id = r.office_id
    JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE c.government_id = v_gov AND r.position_name ILIKE '%mayor%';
  IF n <> 0 THEN
    RAISE EXCEPTION 'P3 FAILED: found % mayoral CONTEST(s) for Culver City — the no-mayor-contest premise is broken.', n;
  END IF;

  -- ── THE WRITE ─────────────────────────────────────────────────────────────────
  UPDATE essentials.offices SET title = 'Council Member (Mayor)'      WHERE id = o_fish;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'WRITE FAILED: Fish retitle touched % rows.', n; END IF;

  UPDATE essentials.offices SET title = 'Council Member (Vice Mayor)' WHERE id = o_mcmorrin;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'WRITE FAILED: McMorrin retitle touched % rows.', n; END IF;

  -- G1 — exactly one Mayor and one Vice Mayor, and three seats still plain.
  SELECT count(*) INTO n
    FROM essentials.offices o JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE c.government_id = v_gov AND o.title = 'Council Member';
  IF n <> 3 THEN
    RAISE EXCEPTION 'G1 FAILED: expected 3 plain council seats left, found %.', n;
  END IF;

  -- G2 — THE SEAT COUNT DID NOT MOVE. This is the anti-goal: Culver City must never show six.
  SELECT count(*) INTO n
    FROM essentials.offices o JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE c.government_id = v_gov;
  IF n <> 5 THEN
    RAISE EXCEPTION 'G2 FAILED: expected 5 Culver City offices, found %.', n;
  END IF;

  -- G3 — still five serving members, the same five people.
  SELECT count(*) INTO n
    FROM essentials.current_office_holders coh
    JOIN essentials.offices  o ON o.id = coh.office_id
    JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE c.government_id = v_gov;
  IF n <> 5 THEN
    RAISE EXCEPTION 'G3 FAILED: expected 5 serving Culver City members, found %.', n;
  END IF;

  -- G4 — NO STANDALONE EXEC SEAT WAS CREATED. groupHierarchy only promotes the parenthetical
  --      when the body has no bare "Mayor" seat of its own; if one ever appears, the designees
  --      silently stop heading their own sub-group and this file's whole purpose is void.
  SELECT count(*) INTO n
    FROM essentials.offices o JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE c.government_id = v_gov
     AND regexp_replace(o.title, '\([^)]*\)', ' ', 'g') ~* '\m(mayor|governor)\M';
  IF n <> 0 THEN
    RAISE EXCEPTION 'G4 FAILED: % Culver City seat(s) carry an exec title OUTSIDE the parenthetical; the designees would no longer be promoted.', n;
  END IF;

  RAISE NOTICE '1962 OK: Fish = Council Member (Mayor), McMorrin = Council Member (Vice Mayor); 5 seats, 5 serving.';
END $$;

COMMIT;
