-- CC_0560 — Norwalk-La Mirada Unified School Board, Trustee Area 5: link Mark Copland's
-- cancelled-election candidacy to his person row and seat him at 2026-12-11.
--
-- One seat. One row written, one row linked, one predecessor closed.
--
--     office    f68894d0  Board Member (Trustee Area 5)
--     departing e0f9b398  Narcis Brasov, seated 2022-12-12, term open
--     arriving  b3878eff  Mark Copland
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHY HE IS SEATED WITHOUT AN ELECTION, AND WHY NO BOARD APPOINTED HIM
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- Trustee Area 5's election was CANCELLED for insufficiency of candidates. The county's final
-- canceled list names it by name — `Norwalk-La Mirada (Trustee Area 5)` — and is committed at
-- `backend/data/ca-school-boards-2026-results/la-canceled-elections-final-2026-11-08.pdf`
-- (`CC_0378`).
--
-- Educ. Code 5328 has TWO limbs needing opposite evidence:
--   · nominees  =  seats -> "the qualified person or persons nominated shall be seated" — no
--                           board act exists to look for, and waiting for one would be waiting
--                           for a document that will never be published;
--   · nominees  <  seats -> "the governing board shall appoint", and the appointee is NOT in our
--                           data, so this file must refuse rather than guess.
-- 🟢 P3 turns that limb into a gate: it refuses unless the race's nominee count EQUALS its seat
--    count. Here both are 1 — Copland is the only candidate on the race, and Norwalk-La Mirada's
--    three CONTESTED areas (2, 4 and 6) each show two filers for one seat and were held, which is
--    independent corroboration of the same column of the county's candidate list.
--
-- 🔴 NO RESULT IS RECORDED AND P2 GATES ON IT. There was no election, so `race_candidates.result`
--    stays NULL — the same disposition as `CC_0557`'s twelve. A `won` here would assert a contest
--    that did not happen.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHY THIS SEAT WAITED, AND WHAT HAS CHANGED
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- 🔴🔴 `CC_0557` DELIBERATELY LEFT THIS ONE OUT, AND IT WAS RIGHT TO. Copland already sat on this
--    board: he was the PROVISIONAL APPOINTEE in Trustee Area 6 from 2026-03-23 (the booklet marks
--    him "(A)" and the district's own roster called him a "Provisional Board Member" with no area
--    printed). Seating him in Area 5 obliges a migration to close Area 6 the day before — and in
--    November, Area 6's own CONTESTED race had no recorded result, so closing it would have left
--    that district with 0 active holders and 0 vacant offices: verbatim `DEAD_GEOGRAPHY` in a
--    MASTER-ONLY reachability gate, which fails the next person's PR and names an innocent author.
--    That is the `CC_0434` mistake, and the whole reason this seat was held back.
--
-- 🟢 THE CHAIN IS NOW CLOSED FROM THE OTHER END. Los Angeles certified on 2026-11-27; `CC_0558`
--    recorded Area 6 from the certified Statement of Votes Cast (Malaika Ware won, Christopher
--    Staples lost) and `CC_0559` seated Ware there at 2026-12-11, closing Copland's provisional
--    term at 2026-12-10 as part of that wave. ▶ So Area 6 already has its elected successor, and
--    this file adds the last link rather than starting a chain. **P6 refuses if that is not true**
--    — it is the gate this file exists for, and it reads production rather than trusting this note.
--
-- ⚠ BETWEEN `CC_0559` AND THIS FILE, COPLAND HOLDS NOTHING FROM 2026-12-11. That is a real gap in
--   the data and it is why this file should be applied promptly, not a defect either file created:
--   his Area 6 term ended because Area 6 elected somebody else.
--
-- Overwrites nothing. The candidacy's `politician_id` is NULL and P2 refuses unless it still is;
-- the new term is an INSERT, and the predecessor's `term_end` is written by `seat_officeholder`.
-- No row is deleted, and no `is_vacant` flag is touched — V4 asserts repo-wide that none moved.
--
-- @incumbency-decision: no-effect — the term boundary written here is 2026-12-10/11, after the
-- 2026-11-03 election, so no incumbency flag computed against that election moves. The candidacy
-- link sets `politician_id` on a row with no result, which `isIncumbentSql()` does not read.

BEGIN;

-- ─── Pre-flight ────────────────────────────────────────────────────────────────────────────

DO $cc0560$
DECLARE
  n int; d date; who uuid;
BEGIN
  -- P1 — the person. Exactly one active Mark Copland in the whole table, and he is this one.
  -- 🔴 THE DUPLICATE-NAME GUARD KEYS ON (first_name, last_name) AND IS BLIND TO A DIFFERENT
  --    SPLIT OF THE SAME NAME, so this asks on both keys rather than trusting the trigger.
  SELECT count(*) INTO n FROM essentials.politicians p
   WHERE p.is_active AND (lower(p.full_name) = 'mark copland'
                          OR (lower(p.first_name) = 'mark' AND lower(p.last_name) = 'copland'));
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0560 P1: % active Mark Copland row(s), expected exactly 1', n;
  END IF;
  SELECT p.id INTO who FROM essentials.politicians p
   WHERE p.is_active AND lower(p.full_name) = 'mark copland';
  IF who <> 'b3878eff-8a74-4b63-b945-5970c668da7d'::uuid THEN
    RAISE EXCEPTION 'CC_0560 P1: the active Mark Copland is %, not the one this file names', who;
  END IF;

  -- P2 — the candidacy. One row on the race, it is his, it carries no person yet and no result.
  SELECT count(*) INTO n FROM essentials.race_candidates rc
   WHERE rc.race_id = '54551805-69a3-4333-a3d2-23dd8306059a'::uuid;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0560 P2: the Area 5 race carries % candidacies, expected 1', n;
  END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates rc
   WHERE rc.id = '2dbb3828-de12-48ee-89b7-dce0353001f9'::uuid
     AND rc.race_id = '54551805-69a3-4333-a3d2-23dd8306059a'::uuid
     AND lower(rc.full_name) = 'mark copland'
     AND rc.politician_id IS NULL
     AND rc.result IS NULL;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0560 P2: the pinned candidacy is not an unlinked, unresolved Mark Copland row';
  END IF;

  -- P3 — 🔴 THE Educ. Code 5328 LIMB ITSELF. Nominees must EQUAL seats. Fewer, and the statute
  -- has the governing board appoint somebody this file cannot name.
  SELECT r.seats INTO n FROM essentials.races r
   WHERE r.id = '54551805-69a3-4333-a3d2-23dd8306059a'::uuid;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0560 P3: the race elects % seats against 1 nominee — this is the board-appoints limb', n;
  END IF;

  -- P4 — 🔴 THE DATE IS READ, NEVER TYPED. A literal would agree with itself however wrong it was.
  SELECT sw.swearing_in_date INTO d FROM essentials.office_swearing_in sw
   WHERE sw.office_id = 'f68894d0-0cc1-4829-8ce6-9a25c5772e00'::uuid AND sw.basis = 'statute';
  IF d IS DISTINCT FROM DATE '2026-12-11' THEN
    RAISE EXCEPTION 'CC_0560 P4: the office''s statutory date is %, not 2026-12-11', d;
  END IF;

  -- P5 — the departing holder is who this file says, and his term is still open. A seat whose
  -- occupant has changed since this was written must stop the file, not be overwritten.
  SELECT count(*) INTO n FROM essentials.office_current_holder och
   WHERE och.office_id = 'f68894d0-0cc1-4829-8ce6-9a25c5772e00'::uuid
     AND och.politician_id = 'e0f9b398-4e30-463b-9a5c-2436a5d1c325'::uuid;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0560 P5: Trustee Area 5 is not held by Narcis Brasov';
  END IF;

  -- P6 — 🔴🔴 THE GATE THIS FILE EXISTS FOR. Copland's Area 6 term must ALREADY be closed at
  -- 2026-12-10 AND Area 6 must already have its elected successor. If Area 6 were still his and
  -- still unresolved, seating him here would be the CC_0434 mistake: a district with no active
  -- holder and no vacant office is verbatim DEAD_GEOGRAPHY in a master-only gate.
  -- ⚠ It reads production. It does not trust the header's account of what CC_0558 and CC_0559 did.
  SELECT count(*) INTO n FROM essentials.office_terms t
   WHERE t.office_id = 'ac301f6b-030f-4f0e-a8c5-5441df45648c'::uuid
     AND t.politician_id = 'b3878eff-8a74-4b63-b945-5970c668da7d'::uuid
     AND t.term_end = DATE '2026-12-10';
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0560 P6: Copland''s Trustee Area 6 term does not end 2026-12-10 — the chain is not closed';
  END IF;
  SELECT count(*) INTO n FROM essentials.office_terms t
   WHERE t.office_id = 'ac301f6b-030f-4f0e-a8c5-5441df45648c'::uuid
     AND t.term_start = DATE '2026-12-11' AND t.term_end IS NULL
     AND t.politician_id <> 'b3878eff-8a74-4b63-b945-5970c668da7d'::uuid;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0560 P6: Trustee Area 6 has no elected successor seated at 2026-12-11 — seating Area 5 now would empty it';
  END IF;

  -- P7 — he must not finish holding two seats. Nothing of his may run past the handover except
  -- the term this file is about to write.
  SELECT count(*) INTO n FROM essentials.office_terms t
   WHERE t.politician_id = 'b3878eff-8a74-4b63-b945-5970c668da7d'::uuid
     AND (t.term_end IS NULL OR t.term_end >= DATE '2026-12-11');
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0560 P7: Copland already holds % term(s) running to or past 2026-12-11', n;
  END IF;

  -- P8 — nobody is seated into Area 5 on that day already.
  SELECT count(*) INTO n FROM essentials.office_terms t
   WHERE t.office_id = 'f68894d0-0cc1-4829-8ce6-9a25c5772e00'::uuid
     AND t.term_start = DATE '2026-12-11';
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0560 P8: Trustee Area 5 already carries a term starting 2026-12-11';
  END IF;

  RAISE NOTICE 'CC_0560 pre-flight OK — one nominee, one seat, Area 6 already resolved';
END
$cc0560$;

-- ─── Baseline captured IN the transaction, not typed ───────────────────────────────────────
CREATE TEMP TABLE cc0560_before AS
  SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS vacant_offices,
         (SELECT count(*) FROM essentials.office_terms) AS terms;

-- ─── Write ─────────────────────────────────────────────────────────────────────────────────

-- 1. The candidacy row exists and has never carried a person. The man does exist, and has since
--    2026-09-22; it is the LINK that was missing, which is the "missing candidate who is really a
--    sitting officeholder" shape from the root CLAUDE.md, seen from the other side.
UPDATE essentials.race_candidates
   SET politician_id = 'b3878eff-8a74-4b63-b945-5970c668da7d'::uuid
 WHERE id = '2dbb3828-de12-48ee-89b7-dce0353001f9'::uuid;

-- 2. The seat.
SELECT essentials.seat_officeholder(
  'f68894d0-0cc1-4829-8ce6-9a25c5772e00'::uuid,
  'b3878eff-8a74-4b63-b945-5970c668da7d'::uuid,
  DATE '2026-12-11',
  'CC_0560: 2026-11-03 California general, Norwalk-La Mirada USD Trustee Area 5 — election '
  || 'CANCELLED for insufficiency of candidates and the sole nominee seated under Educ. Code '
  || '5328 (nominees = seats, so no board appointment exists); date from '
  || 'essentials.office_swearing_in. He previously held Trustee Area 6 as a provisional '
  || 'appointee from 2026-03-23, a term that ended 2026-12-10 when that area elected a successor.');

-- ─── Post-verify ───────────────────────────────────────────────────────────────────────────

DO $cc0560v$
DECLARE
  n int;
BEGIN
  -- V1 — the term is there, his, open-ended, on the right day.
  SELECT count(*) INTO n FROM essentials.office_terms t
   WHERE t.office_id = 'f68894d0-0cc1-4829-8ce6-9a25c5772e00'::uuid
     AND t.politician_id = 'b3878eff-8a74-4b63-b945-5970c668da7d'::uuid
     AND t.term_start = DATE '2026-12-11' AND t.term_end IS NULL;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0560 V1: the new term is not present as written';
  END IF;

  -- V2 — the predecessor ends EXACTLY the day before. 🔴 Asking only that no earlier term
  -- overlaps would test nothing: `office_terms_no_overlap` already forbids that, so such a gate
  -- could never fire (the CC_0557 finding). A GAP violates no constraint and is a chair that
  -- reads as empty for days.
  SELECT count(*) INTO n FROM essentials.office_terms t
   WHERE t.office_id = 'f68894d0-0cc1-4829-8ce6-9a25c5772e00'::uuid
     AND t.politician_id = 'e0f9b398-4e30-463b-9a5c-2436a5d1c325'::uuid
     AND t.term_end = DATE '2026-12-10';
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0560 V2: Brasov''s term does not end 2026-12-10';
  END IF;

  -- V3 — 🔴🔴 THE WHOLE BOARD, ON THE HANDOVER DAY. This is the check the CC_0434 regression
  -- would have failed: every one of the district's seven areas must be covered by exactly one
  -- term on 2026-12-11 — not six, not eight, and none left empty.
  SELECT count(*) INTO n
    FROM essentials.offices o
    JOIN essentials.districts dd ON dd.id = o.district_id
   WHERE dd.label LIKE 'Norwalk-La Mirada Unified School Board%'
     AND (SELECT count(*) FROM essentials.office_terms t
           WHERE t.office_id = o.id
             AND (t.term_start IS NULL OR t.term_start <= DATE '2026-12-11')
             AND (t.term_end IS NULL OR t.term_end >= DATE '2026-12-11')) <> 1;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0560 V3: % Norwalk-La Mirada area(s) are not covered by exactly one term on 2026-12-11', n;
  END IF;

  -- V4 — nobody holds two of its seats that day, Copland least of all.
  SELECT count(*) INTO n FROM (
    SELECT t.politician_id
      FROM essentials.office_terms t
      JOIN essentials.offices o ON o.id = t.office_id
      JOIN essentials.districts dd ON dd.id = o.district_id
     WHERE dd.label LIKE 'Norwalk-La Mirada Unified School Board%'
       AND (t.term_start IS NULL OR t.term_start <= DATE '2026-12-11')
       AND (t.term_end IS NULL OR t.term_end >= DATE '2026-12-11')
     GROUP BY t.politician_id HAVING count(*) > 1) x;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0560 V4: % person(s) hold more than one Norwalk-La Mirada seat on 2026-12-11', n;
  END IF;

  -- V5 — the candidacy carries him and STILL carries no result. A cancelled election has no
  -- winner, and a `won` written here by accident would say one happened.
  SELECT count(*) INTO n FROM essentials.race_candidates rc
   WHERE rc.id = '2dbb3828-de12-48ee-89b7-dce0353001f9'::uuid
     AND rc.politician_id = 'b3878eff-8a74-4b63-b945-5970c668da7d'::uuid
     AND rc.result IS NULL AND rc.result_certainty IS NULL;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0560 V5: the candidacy is not linked-and-unresolved as this file intends';
  END IF;

  -- V6 — repo-wide: one term added, no `is_vacant` flag moved anywhere.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> (SELECT terms FROM cc0560_before) + 1 THEN
    RAISE EXCEPTION 'CC_0560 V6: office_terms grew by %, expected 1', n - (SELECT terms FROM cc0560_before);
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> (SELECT vacant_offices FROM cc0560_before) THEN
    RAISE EXCEPTION 'CC_0560 V6: vacant offices moved from % to %',
      (SELECT vacant_offices FROM cc0560_before), n;
  END IF;

  RAISE NOTICE 'CC_0560 OK — Mark Copland seated in Trustee Area 5 at 2026-12-11; the board is seven of seven';
END
$cc0560v$;

COMMIT;
