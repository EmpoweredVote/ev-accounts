-- 1954_mcmorrin_public_safety_blank.sql
--
-- Withdraw Yasmine-Imani McMorrin's `public-safety-approach` chair 1 from view by writing the
-- pair BLANK in Season 2. Season 1 is closed and is not touched.
--
-- 🔴 THE DEFECT. The Season 1 row seats chair 1 — "Redirect a significant portion of the police
--    budget to social services, mental health, and community programs" — on ONE source:
--    https://inthesetimes.com/article/culver-city-california-progressive-daniel-lee-policing-rent-control-corporate-power-reparations
--    That article is about a DIFFERENT councilmember, Daniel Lee (Paige Oamek, 2022-04-05).
--    Fetched and read in full 2026-12-14: it names McMorrin exactly ONCE, and only to say that she
--    "won the first Culver City council seat ever occupied by a Black woman". It attributes NO
--    position on policing to her. Its police-budget sentence says the police union "ran attack ads
--    against two council candidates who supported cutting police budgets" — it does not name those
--    two candidates, and it does not say McMorrin was one of them. The row's reasoning
--    ("McMorrin has advocated reallocating Culver City Police Department funding toward community
--    services") is therefore an attribution the cited source does not make.
--
--    Shape: THIRD-PARTY ARTICLE ABOUT SOMEONE ELSE, read as evidence about this member. A 200
--    proves a page exists, never that it concerns this person.
--
-- 🔴 IT ALSO FAILS THE BASIS TEST INDEPENDENTLY. `compass_topic_roles` for this topic at
--    role_scope 'local' is evidence_basis = 'record', is_required = true. A news feature is not a
--    record basis whatever it says, so this row could not stand on that source even if the source
--    had described her position.
--
-- 🔑 RE-SOURCING WAS TRIED FIRST AND FAILED. Searched Culver City's Legistar (culver-city) for
--    matters titled Sworn / Police Officer Positions / Reallocat / Defund / Public Safety Services
--    / Mobile Crisis / Police Department Budget / Alternative Response. With McMorrin seated
--    (from 2020-12-14) the only on-topic action is 23-199, "Approval of a Housing and Human
--    Services Department ... and (2) Approval of a New In-House Mobile Crisis Intervention Team",
--    adopted 2022-09-19, a floor item (not consent), on which she voted Aye 5-0.
--    ⚖ THAT VOTE IS NOT EVIDENCE FOR THIS CHAIR. It stands up a non-police crisis capability; it
--    does not redirect a significant portion of the police budget. It speaks to the rungs about
--    adding crisis response, not to chair 1 — and A REPAIR MUST NOT MOVE A CHAIR, so it is
--    recorded here as considered and rejected rather than quietly used to re-seat her lower.
--    The FY2021/2022 budget (21-1118, adopted 2021-06-28) carries the 7% sworn-position
--    elimination and the $1.5M Mobile Crisis allocation, but it is an OMNIBUS city budget adopted
--    on one motion: like a consent block, it isolates no position on police funding.
--    The city's own Police Reform page attributes both actions to "the City Council" as a body and
--    names McMorrin only as a member of a two-person Public Safety Sub-Committee — a committee
--    seat is not a vote and carries no position.
--
-- ⚖ WHAT THIS ASSERTS. Nothing about McMorrin's actual views. Blanking withdraws an unsupported
--   answer from view; it does not claim she holds no position, and it does not claim the Season 1
--   reading was reversed. If a qualifying instrument turns up, the pair can be seated again on it.
--
-- 🔑 WHY A SEASON 2 INSERT AND NOT A DELETE. Season 1 is CLOSED; a Season 1-serving row is
--    repaired only by inserting a Season 2 row, which wins the serving query's
--    serving read. ⚠ NOT `ORDER BY (season_id = <S2>) DESC`, as an earlier draft of this header
--    said: compassService.ts joins inform.seasons under SEASON_IS_PUBLISHED and takes
--    `ORDER BY s.number DESC LIMIT 1` — the newest NON-DRAFT season, not an equality test
--    against a hard-coded Season 2. Same outcome today only because Season 3 is `draft`; note
--    Season 3 pins this topic to a DIFFERENT revision (cfc3824f-522e-4671-bd2d-dd628e6578e1),
--    so the no-chair-can-shift argument below is scoped to Seasons 1-2.
--    This is the established shape for this exact topic —
--    71 of the 119 Season 2 `public-safety-approach` rows are already blanks. The ladder did NOT
--    move between seasons here: both seasons carry topic_revision_id
--    b9c1c07f-f80e-493a-9bb0-015e46c9bc71, so no chair can shift as a side effect.
--
-- The two cited sources are carried onto the blank so the record shows what was withdrawn.
--
-- 🔴 ALREADY APPLIED, BY HAND. The `db migration` workflow (.github/workflows/db-migration.yml,
--    in place since 2026-12-10) is what normally slots, rehearses and applies a migration. It was
--    NOT used here: this file was run against production on 2026-12-14 as `postgres` over
--    mcp__supabase-local__execute_sql, and the write is live and verified.
--
-- ⚠ IT IS NOT IDEMPOTENT AND MUST NOT BE RE-APPLIED. P4 asserts no Season 2 answer exists, so a
--   second apply aborts with "a Season 2 answer already exists". That abort is the guard working
--   as designed, not a defect in this file.
--
-- Rollback (Season 1 is NOT touched):
--   DELETE FROM inform.politician_context
--    WHERE politician_id = '1408cd55-dccb-40fa-9296-049af125ec6f'
--      AND topic_id      = 'e9ebefcd-c496-45e8-b816-a79f8442ba85'
--      AND season_id     = '86d893a1-c1a2-4bbf-b4e5-69ec43221194';
--   DELETE FROM inform.politician_answers
--    WHERE politician_id = '1408cd55-dccb-40fa-9296-049af125ec6f'
--      AND topic_id      = 'e9ebefcd-c496-45e8-b816-a79f8442ba85'
--      AND season_id     = '86d893a1-c1a2-4bbf-b4e5-69ec43221194';

BEGIN;

DO $$
DECLARE
  v_pol    uuid := '1408cd55-dccb-40fa-9296-049af125ec6f';  -- Yasmine-Imani McMorrin
  v_topic  uuid := 'e9ebefcd-c496-45e8-b816-a79f8442ba85';  -- public-safety-approach
  v_s1     uuid := '2d5d67d1-2a2a-4c73-88bb-3c2e3e33cba3';
  v_s2     uuid := '86d893a1-c1a2-4bbf-b4e5-69ec43221194';
  v_rev    uuid := 'b9c1c07f-f80e-493a-9bb0-015e46c9bc71';
  n        int;
  v_s1_val numeric;
BEGIN
  -- P1 — the person, topic and ladder revision are the ones this file was written against.
  IF NOT EXISTS (SELECT 1 FROM essentials.politicians WHERE id = v_pol AND full_name = 'Yasmine-Imani McMorrin') THEN
    RAISE EXCEPTION '1954 P1: politician row is not Yasmine-Imani McMorrin';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inform.compass_topics WHERE id = v_topic AND topic_key = 'public-safety-approach') THEN
    RAISE EXCEPTION '1954 P1: topic row is not public-safety-approach';
  END IF;

  -- P2 — the Season 1 row still says what the header says it says. If it has moved, this
  -- file's whole argument is stale and it must not run.
  SELECT value INTO v_s1_val FROM inform.politician_answers
   WHERE politician_id = v_pol AND topic_id = v_topic AND season_id = v_s1;
  IF v_s1_val IS NULL THEN
    RAISE EXCEPTION '1954 P2: no Season 1 answer to withdraw';
  END IF;
  IF v_s1_val <> 1.0 THEN
    RAISE EXCEPTION '1954 P2: Season 1 value is %, expected 1.0 — the row moved, re-read before blanking', v_s1_val;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM inform.politician_context
     WHERE politician_id = v_pol AND topic_id = v_topic AND season_id = v_s1
       AND 'https://inthesetimes.com/article/culver-city-california-progressive-daniel-lee-policing-rent-control-corporate-power-reparations' = ANY(sources)
  ) THEN
    RAISE EXCEPTION '1954 P2: the Season 1 row no longer cites the In These Times article this file is about';
  END IF;

  -- P3 — the ladder did not move between seasons, so blanking cannot shift a chair elsewhere.
  IF NOT EXISTS (SELECT 1 FROM inform.compass_stance_revisions WHERE topic_revision_id = v_rev AND value = 1) THEN
    RAISE EXCEPTION '1954 P3: ladder revision % does not carry a chair 1', v_rev;
  END IF;

  -- P4 — nothing in Season 2 yet, so this inserts and never overwrites.
  IF EXISTS (SELECT 1 FROM inform.politician_answers
              WHERE politician_id = v_pol AND topic_id = v_topic AND season_id = v_s2) THEN
    RAISE EXCEPTION '1954 P4: a Season 2 answer already exists — refusing to overwrite';
  END IF;

  INSERT INTO inform.politician_answers (politician_id, topic_id, value, season_id, topic_revision_id, created_at, updated_at)
  VALUES (v_pol, v_topic, 0, v_s2, v_rev, now(), now());

  INSERT INTO inform.politician_context (politician_id, topic_id, reasoning, sources, season_id, topic_revision_id, created_at, updated_at)
  VALUES (
    v_pol, v_topic,
    'INTERNAL RECORD - blanked by migration 1954 on 2026-12-14. THE SOLE SOURCE IS AN ARTICLE ABOUT A '
    || 'DIFFERENT COUNCILMEMBER AND STATES NO POSITION FOR THIS MEMBER. The Season 1 row seated chair 1 '
    || '("Redirect a significant portion of the police budget to social services, mental health, and '
    || 'community programs") on one source: an In These Times feature about Daniel Lee (Paige Oamek, '
    || '2022-04-05). Read in full 2026-12-14, it names McMorrin exactly once, only to say she won the '
    || 'first Culver City council seat ever occupied by a Black woman. It attributes no policing position '
    || 'to her; its police-budget sentence refers to two unnamed council candidates. The Season 1 reasoning '
    || '("has advocated reallocating Culver City Police Department funding toward community services") is '
    || 'an attribution the cited source does not make. It fails the basis test independently: this topic is '
    || 'evidence_basis=record at local scope, and a news feature is not a record basis. RE-SOURCING WAS '
    || 'TRIED FIRST: Culver City Legistar was searched for police-funding matters with her seated; the only '
    || 'on-topic action is 23-199 (Housing and Human Services Department + in-house Mobile Crisis '
    || 'Intervention Team, adopted 2022-09-19, floor item, McMorrin Aye, 5-0), which stands up a non-police '
    || 'crisis capability and is NOT evidence for chair 1 - a repair must not move a chair, so it was '
    || 'rejected rather than used to re-seat her lower. The FY2021/2022 budget carries the 7% sworn-position '
    || 'cut and the $1.5M Mobile Crisis allocation but is an omnibus budget adopted on one motion and '
    || 'isolates no position. The city Police Reform page attributes both to the Council as a body and names '
    || 'her only on a two-person Public Safety Sub-Committee, which is not a vote. Blanking withdraws the '
    || 'Season 1 answer from view; it asserts nothing about her actual views, and the pair can be seated '
    || 'again on a qualifying instrument.',
    ARRAY[
      'https://inthesetimes.com/article/culver-city-california-progressive-daniel-lee-policing-rent-control-corporate-power-reparations',
      'https://www.culvercity.gov/City-Hall/Reports-policies-local-laws/Police-Reform'
    ],
    v_s2, v_rev, now(), now()
  );

  -- P5 — POST-IMAGE, read back inside the transaction.
  SELECT count(*) INTO n FROM inform.politician_answers
   WHERE politician_id = v_pol AND topic_id = v_topic AND season_id = v_s2 AND value = 0;
  IF n <> 1 THEN
    RAISE EXCEPTION '1954 P5: expected 1 Season 2 blank, found %', n;
  END IF;

  SELECT count(*) INTO n FROM inform.politician_context
   WHERE politician_id = v_pol AND topic_id = v_topic AND season_id = v_s2
     AND reasoning LIKE '%migration 1954%';
  IF n <> 1 THEN
    RAISE EXCEPTION '1954 P5: the Season 2 context row is missing or unlabelled';
  END IF;

  -- P6 — SEASON 1 IS UNTOUCHED. The whole point of inserting rather than deleting.
  SELECT count(*) INTO n FROM inform.politician_answers
   WHERE politician_id = v_pol AND topic_id = v_topic AND season_id = v_s1 AND value = 1.0;
  IF n <> 1 THEN
    RAISE EXCEPTION '1954 P6: the Season 1 answer was disturbed';
  END IF;

  RAISE NOTICE '1954 OK: McMorrin public-safety-approach blanked in Season 2; Season 1 intact';
END $$;

COMMIT;
