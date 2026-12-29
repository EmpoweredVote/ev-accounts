-- CC_0631_in_five_successors_and_two_split_people.sql
-- CC_0631: Indiana seats whose recorded terms all end 2026-12-31. From 2027-01-01 an unflagged seat with no current
-- term drops out of address search. Eleven were found (besides Marion Superior, CC_0590). This file settles seven;
-- CC_0632 schedules the vacancy flag for the other four, where no successor is published.
--
-- 1. FIVE SUCCESSORS, from 2027-01-01. Each source is quoted in the term row.
--      Dubois council at-large    Uebelhor -> Charmian Klem      (Republican caucus)
--      Posey treasurer            Peerman  -> Shelley Hargrove   (Republican caucus; WEHT prints "Hargove" once and
--                                                                 "Hargrove" once; the county's page has "Hargrove")
--      Ripley treasurer           Vestal   -> Danielle McGee     (Republican caucus)
--      Ellettsville Ward 4        Swafford -> Andrew Henry       (elected, unopposed)
--      Ellettsville Ward 5        Samples  -> Marv Ulmet         (elected, unopposed)
--    How a caucus pick takes office: 2026 Election Administrator's Manual (IC 3-13-11-3): someone chosen before a
--    resignation takes effect "fills the office without a gap".
--
-- 2. TWO SEATS THAT ARE NOT LOSING THEIR HOLDER. CC_0543 / CC_0547 matched a 2026 winner to a DIFFERENT person who sits
--    on the council, and CC_0550 then closed that person's council term. A scan of all 357 Indiana winners seeded for
--    2027-01-01 (ballot first name against row first name) finds these two only.
--      Clark: the auditor-elect is R. Monty Snelling (state results: "SNELLING, RAYMOND"), the sitting TREASURER, who
--        swaps offices with Danny Yost (LPM News 2026-07-17). Council member Richard Snelling Jr. is somebody else; the
--        county prints that council term to 12/31/2028. "R." matched "Richard" because the matcher accepts a prefix.
--      Crawford: the sheriff-elect is Will Breeding, chief deputy (crawfordcountyinsheriff.com: "William Breeding Chief
--        Deputy"). The council president is Bill Breeding, the father: the Clarion News candidate profile of
--        March 2026 names "father Bill Breeding" (read in a search result; the page itself answered 429). Also
--        IC 3-5-9-5: a county employee cannot sit on that county's council, so one person could not hold both.
--
-- 🔴 OVERWRITTEN VALUES (measured 2026-12-29):
--    office_terms cd5b42f3-4cd1-4983-a6f7-57564db919b1 politician_id was 1553107f-48b6-5cf2-a1f6-bd0c95b2c5a9 (Richard Snelling Jr.)
--    office_terms 4afeac64-f1d2-49d9-b3ef-3ee2ab082a78 politician_id was 4be87059-1598-5837-9701-c7dfee2f01a0 (Bill Breeding)
--    office_terms 009b80f2-2241-4b49-b2db-e0423b509233 and 1e90f39e-e70f-4718-b9be-e7db60b0c420: term_end was 2026-12-31, how_ended was 'resigned', source ended with
--      ' | term closed 2026-12-31: takes a different county office on 2027-01-01 (Ind. Const. art. 2 §9 bars holding two lucrative offices) (CC_0550)'
--
-- NOT DONE: the reorganized Ellettsville council also gains two at-large seats on 2027-01-01 and Richland Township
--   government dissolves. Neither is modelled here. The Ward 4/5 race results are not recorded on race_candidates.
--
-- @profile-decision: follow-up — Klem, Hargrove, McGee and Will Breeding have a name and a source only; Henry and Ulmet
--   have no photo. Photos and contacts wait until the bodies publish their 2027 pages.
BEGIN;

CREATE TEMP TABLE cc0631_seat ON COMMIT DROP AS
SELECT v.o::uuid AS office_id, v.prior::uuid AS prior_id, v.p::uuid AS politician_id, v.name, v.how, v.src FROM (VALUES
    ('c9143f26-9643-53a0-a428-50d418a90f54', '3dc6be9c-9fa2-5cb8-9695-32c047c27fa7', 'a5fa34ad-070e-5c9b-8529-17ce026d670b', 'Charmian Klem', 'appointed', 'Dubois County Free Press 2026-11-24, "Republicans choose three to fill vacated seats": the Republican caucus chose Charmian Klem, who "will finish the final two years of Doug Uebelhor''s at-large council term". The seat empties when Uebelhor becomes commissioner on 2027-01-01. Read 2026-12-29 (CC_0631)'),
    ('3eb43adc-6b80-5b19-b6ed-60692f6a07e8', '934cfe36-3d32-5ac3-b82f-cf53d4295543', '62711ca6-09da-58c9-8bf2-e6e35bcf76ac', 'Shelley Hargrove', 'appointed', 'WEHT via Yahoo News 2026-11-18: the Republican caucus "selected Chief Deputy Auditor Shelley Hargove [sic] as Treasurer to complete the term of current Treasurer Vicki Peerman"; "running in January". Name spelled as on the county auditor''s own page: "Shelley Hargrove, Chief Deputy Auditor". Read 2026-12-29 (CC_0631)'),
    ('6afc0926-c97d-5899-9967-a8602c4d54ba', 'b72ef1a6-d094-5768-99c5-7c8c6d50ef71', 'e1fe60ca-c819-5bd6-89ab-dacada284320', 'Danielle McGee', 'appointed', 'WRBI Radio, "Ripley Co GOP Picks Five Officeholders": "Danielle McGee, Ripley County Treasurer"; WRBI, "GOP Calls Caucus to Fill Vacancies": "Lisa Vestal has resigned as county Treasurer, effective December 31; her term expires on December 31, 2028". Read 2026-12-29 (CC_0631)'),
    ('7616b007-4e0d-4617-a80f-037ad30fc55a', '7a4f6799-02c2-495b-9138-c9efca56f221', '36564d09-119c-4a1b-bf00-559343f34bfa', 'Andrew Henry', 'elected', 'Elected 2026-11-03, Ellettsville Town Council Ward 4: Andrew Henry 1,414 (unopposed) (Indiana Election Division results site, Town Council Member, read 2026-12-29; the state site reads certified=F). Term starts January 1: the town council page prints the outgoing term as ending 12/31/2026, and the 2026-12-14 council minutes (packet of 2026-12-28) set a swearing-in for January 1, 2027. (CC_0631)'),
    ('adccb33f-579b-4378-975a-c6762fd47eb0', 'e2dd5485-59e2-4c95-8b87-15b2b03c534c', 'bc59896b-6469-4449-91c1-8e64b7e196d5', 'Marv Ulmet', 'elected', 'Elected 2026-11-03, Ellettsville Town Council Ward 5: Marv Ulmet 1,411 (unopposed) (Indiana Election Division results site, Town Council Member, read 2026-12-29; the state site reads certified=F). Term starts January 1: the town council page prints the outgoing term as ending 12/31/2026, and the 2026-12-14 council minutes (packet of 2026-12-28) set a swearing-in for January 1, 2027. (CC_0631)')
) AS v(o, prior, p, name, how, src);

CREATE TEMP TABLE cc0631_plan ON COMMIT DROP AS
SELECT politician_id FROM cc0631_seat
UNION SELECT unnest(ARRAY['1553107f-48b6-5cf2-a1f6-bd0c95b2c5a9', 'ef9dd595-de26-5f6c-8a4d-f04d23950386', '4be87059-1598-5837-9701-c7dfee2f01a0', 'd9bf358a-c777-5837-8b4e-5e017d62ed96']::uuid[]);

DO $$
DECLARE n int;
BEGIN
  IF CURRENT_DATE >= DATE '2027-01-01' THEN RAISE EXCEPTION 'CC_0631 P1: today is %; re-read each body''s own roster before seating', CURRENT_DATE; END IF;
  SELECT count(*) INTO n FROM cc0631_seat s JOIN essentials.offices o ON o.id = s.office_id AND NOT o.is_vacant
   WHERE (SELECT count(*) FROM essentials.office_terms t WHERE t.office_id = s.office_id) = 1
     AND EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.office_id = s.office_id AND t.politician_id = s.prior_id AND t.term_end = DATE '2026-12-31');
  IF n <> 5 THEN RAISE EXCEPTION 'CC_0631 P2: % of 5 seats have the single outgoing term measured', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE (id = '36564d09-119c-4a1b-bf00-559343f34bfa' AND full_name = 'Andrew Henry')
     OR (id = 'bc59896b-6469-4449-91c1-8e64b7e196d5' AND full_name = 'Marv Ulmet') OR (id = 'ef9dd595-de26-5f6c-8a4d-f04d23950386' AND full_name = 'Monty Snelling')
     OR (id = '1553107f-48b6-5cf2-a1f6-bd0c95b2c5a9' AND full_name = 'Richard Snelling Jr.') OR (id = '4be87059-1598-5837-9701-c7dfee2f01a0' AND full_name = 'Bill Breeding');
  IF n <> 5 THEN RAISE EXCEPTION 'CC_0631 P3: % of 5 existing people carry the expected name', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE lower(full_name) IN ('charmian klem', 'shelley hargrove', 'danielle mcgee', 'will breeding');
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0631 P4: % of the four new people already exist', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE term_start = DATE '2027-01-01' AND term_end IS NULL
     AND ((id = 'cd5b42f3-4cd1-4983-a6f7-57564db919b1' AND politician_id = '1553107f-48b6-5cf2-a1f6-bd0c95b2c5a9' AND source LIKE 'Elected 2026-11-03, Clark County Auditor: R. Monty Snelling%')
       OR (id = '4afeac64-f1d2-49d9-b3ef-3ee2ab082a78' AND politician_id = '4be87059-1598-5837-9701-c7dfee2f01a0' AND source LIKE 'Elected 2026-11-03, Sheriff: Will Breeding%'));
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0631 P5: % of 2 misplaced 2027 terms are as measured', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE term_end = DATE '2026-12-31' AND how_ended = 'resigned' AND right(source, length(' | term closed 2026-12-31: takes a different county office on 2027-01-01 (Ind. Const. art. 2 §9 bars holding two lucrative offices) (CC_0550)')) = ' | term closed 2026-12-31: takes a different county office on 2027-01-01 (Ind. Const. art. 2 §9 bars holding two lucrative offices) (CC_0550)'
     AND ((id = '009b80f2-2241-4b49-b2db-e0423b509233' AND politician_id = '1553107f-48b6-5cf2-a1f6-bd0c95b2c5a9') OR (id = '1e90f39e-e70f-4718-b9be-e7db60b0c420' AND politician_id = '4be87059-1598-5837-9701-c7dfee2f01a0'));
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0631 P6: % of 2 council terms carry the CC_0550 close', n; END IF;
END $$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, alternate_names, is_active, source) VALUES
  ('a5fa34ad-070e-5c9b-8529-17ce026d670b', 'Charmian Klem', 'Charmian', 'Klem', ARRAY[]::text[], true, 'Dubois County Free Press 2026-11-24, "Republicans choose three to fill vacated seats": the Republican caucus chose Charmian Klem, who "will finish the final two years of Doug Uebelhor''s at-large council term". The seat empties when Uebelhor becomes commissioner on 2027-01-01. Read 2026-12-29 (CC_0631)'),
  ('62711ca6-09da-58c9-8bf2-e6e35bcf76ac', 'Shelley Hargrove', 'Shelley', 'Hargrove', ARRAY[]::text[], true, 'WEHT via Yahoo News 2026-11-18: the Republican caucus "selected Chief Deputy Auditor Shelley Hargove [sic] as Treasurer to complete the term of current Treasurer Vicki Peerman"; "running in January". Name spelled as on the county auditor''s own page: "Shelley Hargrove, Chief Deputy Auditor". Read 2026-12-29 (CC_0631)'),
  ('e1fe60ca-c819-5bd6-89ab-dacada284320', 'Danielle McGee', 'Danielle', 'McGee', ARRAY[]::text[], true, 'WRBI Radio, "Ripley Co GOP Picks Five Officeholders": "Danielle McGee, Ripley County Treasurer"; WRBI, "GOP Calls Caucus to Fill Vacancies": "Lisa Vestal has resigned as county Treasurer, effective December 31; her term expires on December 31, 2028". Read 2026-12-29 (CC_0631)'),
  ('d9bf358a-c777-5837-8b4e-5e017d62ed96', 'Will Breeding', 'Will', 'Breeding', ARRAY['William Breeding']::text[], true, 'Sheriff-elect, Crawford County IN: state results site "WILL BREEDING"; crawfordcountyinsheriff.com lists "William Breeding Chief Deputy" (read 2026-12-29). Son of council member Bill Breeding (CC_0631)');

-- ▼▼ BLOCK A — PASTE BEFORE YOUR FIRST WRITE TO essentials.office_terms ▼▼

-- @incumbency-decision: gated — seats five people from 2027-01-01, moves two 2027 terms to the right person, reopens two terms

-- Snapshot what the cached column says, and what office_terms says, for every race row belonging to
-- a person this migration touches. `expected` is reconcile-incumbency.mjs's own SQL.
--
-- ⚠ KEEP THE `expected` EXPRESSION AND THE THREE WHERE CLAUSES CHARACTER-IDENTICAL TO THE SCRIPT
-- (backend/scripts/reconcile-incumbency.mjs, computeIncumbencyDrift). If they drift apart, this
-- passes while CI fails, which is worse than having no guard — you would then believe the question
-- had been asked.
CREATE TEMP TABLE incumbency_before ON COMMIT DROP AS
SELECT rc.id              AS race_candidate_id,
       rc.politician_id,
       rc.is_incumbent    AS stored,
       EXISTS (SELECT 1 FROM essentials.office_terms t
                 JOIN essentials.offices o2 ON o2.id = t.office_id
                WHERE t.politician_id = rc.politician_id
                  AND (t.office_id = r.office_id
                       OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                  AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                  AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
              )            AS expected
  FROM essentials.race_candidates rc
  JOIN essentials.races     r  ON r.id  = rc.race_id
  JOIN essentials.offices   ro ON ro.id = r.office_id
  JOIN essentials.elections e  ON e.id  = r.election_id
 WHERE e.election_date >= CURRENT_DATE - INTERVAL '1 year'
   AND rc.politician_id IS NOT NULL
   AND rc.politician_id IN (SELECT politician_id FROM cc0631_plan);

-- 🔴 `o2` IS THE SCRIPT'S OWN ALIAS AND IT IS A TRAP. Never write `o2.politician_id` anywhere near
-- this block. `check:occupancy` reads `o<digits>.politician_id` as the dropped essentials.offices
-- column — that is the repo's offices alias convention — and CC_0394 turned the "static guards" job
-- red on exactly that. Here `o2` is only ever read for `chamber_id`, which is safe. Rename it to
-- something not starting with `o` if you need any other column off it.

-- ▲▲ END OF BLOCK A ▲▲

INSERT INTO essentials.office_terms (office_id, politician_id, term_start, start_precision, how_started, source)
SELECT office_id, politician_id, DATE '2027-01-01', 'day', how, src FROM cc0631_seat;

UPDATE essentials.office_terms SET politician_id = 'ef9dd595-de26-5f6c-8a4d-f04d23950386',
       source = source || ' | moved from Richard Snelling Jr., a different person who stays on the council (CC_0631)' WHERE id = 'cd5b42f3-4cd1-4983-a6f7-57564db919b1';
UPDATE essentials.office_terms SET politician_id = 'd9bf358a-c777-5837-8b4e-5e017d62ed96',
       source = source || ' | moved from Bill Breeding, the father, who stays on the council (CC_0631)' WHERE id = '4afeac64-f1d2-49d9-b3ef-3ee2ab082a78';
UPDATE essentials.office_terms SET term_end = NULL, how_ended = NULL, source = left(source, length(source) - length(' | term closed 2026-12-31: takes a different county office on 2027-01-01 (Ind. Const. art. 2 §9 bars holding two lucrative offices) (CC_0550)'))
 WHERE id IN ('009b80f2-2241-4b49-b2db-e0423b509233', '1e90f39e-e70f-4718-b9be-e7db60b0c420');

-- ▼▼ BLOCK B — PASTE AFTER YOUR LAST WRITE TO essentials.office_terms, BEFORE COMMIT ▼▼

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM cc0631_plan;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

  -- 🔴 AN EMPTY SCOPE PASSES EVERYTHING BELOW VACUOUSLY, AND IT HAS TWO OPPOSITE CAUSES. Either
  -- nobody you touched has run recently — the common, correct case — or your plan table is not the
  -- one the scope subquery reads, in which case this gate is switched off and looks identical.
  -- Counting the PLAN separately is what tells them apart: "4 planned, 0 with a race" is the first,
  -- "0 planned" is the second. Reading `incumbency_before` alone cannot distinguish them, which is
  -- how an earlier draft of this template reported a deliberately mis-pointed plan as fine.
  IF v_planned = 0 THEN
    RAISE EXCEPTION 'incumbency guard: the plan table is EMPTY, so this gate asserted nothing. '
      'Point it at the politicians whose office_terms rows this migration writes.';
  END IF;
  RAISE NOTICE 'incumbency guard: % person/people planned, % with a race row in the last year (% row(s))',
    v_planned, v_people, v_scoped;

  WITH after_state AS (
    SELECT rc.id              AS race_candidate_id,
           rc.is_incumbent    AS stored,
           EXISTS (SELECT 1 FROM essentials.office_terms t
                     JOIN essentials.offices o2 ON o2.id = t.office_id
                    WHERE t.politician_id = rc.politician_id
                      AND (t.office_id = r.office_id
                           OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                      AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                      AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
                  )            AS expected
      FROM essentials.race_candidates rc
      JOIN essentials.races     r  ON r.id  = rc.race_id
      JOIN essentials.offices   ro ON ro.id = r.office_id
      JOIN essentials.elections e  ON e.id  = r.election_id
     WHERE rc.id IN (SELECT race_candidate_id FROM incumbency_before)
  ),
  cmp AS (
    SELECT b.race_candidate_id,
           b.politician_id,
           a.stored,
           a.expected,
           (b.stored IS DISTINCT FROM b.expected) AS drifted_before,
           (a.stored IS DISTINCT FROM a.expected) AS drifted_after
      FROM incumbency_before b
      JOIN after_state a USING (race_candidate_id)
  )
  SELECT count(*) FILTER (WHERE NOT c.drifted_before AND c.drifted_after),
         count(*) FILTER (WHERE c.drifted_before AND NOT c.drifted_after),
         string_agg(
           format('    %s — race_candidate %s says is_incumbent=%s, office_terms now say %s',
                  coalesce(p.full_name, '(unnamed)'), c.race_candidate_id, c.stored, c.expected),
           E'\n' ORDER BY coalesce(p.full_name, ''))
           FILTER (WHERE NOT c.drifted_before AND c.drifted_after)
    INTO v_created, v_repaired, v_detail
    FROM cmp c
    LEFT JOIN essentials.politicians p ON p.id = c.politician_id;

  IF v_repaired > 0 THEN
    RAISE NOTICE 'incumbency guard: % race row(s) that drifted BEFORE this migration now agree with office_terms', v_repaired;
  END IF;

  IF v_created > 0 THEN
    RAISE EXCEPTION E'incumbency guard: % race row(s) agreed with essentials.office_terms before this migration and contradict it now.\n%\n\nThis is what `check:incumbency` will say on the NEXT push to master, under somebody else''s name. Settle it here.\n  • Newcomer — the date is right and the race row is wrong. Set race_candidates.is_incumbent = false IN THIS MIGRATION.\n  • Re-elected — the race row is right and the DATE is wrong: you have written their latest term''s start as the start of their whole tenure. Leave term_start NULL, or write the real first term.\nThe two look identical from the predicate. Read the person. See CC_0396''s header for the worked split of seven such rows.',
      v_created, coalesce(v_detail, '    (no detail)');
  END IF;
END $$;

-- ▲▲ END OF BLOCK B ▲▲

DO $$
DECLARE n int; bad text;
BEGIN
  -- V1 — on 2027-01-01 every touched seat has exactly the holder intended, and none is flagged.
  SELECT string_agg(w.name, ', ') INTO bad FROM (
      SELECT office_id, politician_id, name FROM cc0631_seat
      UNION ALL SELECT office_id, 'ef9dd595-de26-5f6c-8a4d-f04d23950386'::uuid, 'Clark auditor' FROM essentials.office_terms WHERE id = 'cd5b42f3-4cd1-4983-a6f7-57564db919b1'
      UNION ALL SELECT office_id, 'd9bf358a-c777-5837-8b4e-5e017d62ed96'::uuid, 'Crawford sheriff' FROM essentials.office_terms WHERE id = '4afeac64-f1d2-49d9-b3ef-3ee2ab082a78'
      UNION ALL SELECT office_id, '1553107f-48b6-5cf2-a1f6-bd0c95b2c5a9'::uuid, 'Clark council' FROM essentials.office_terms WHERE id = '009b80f2-2241-4b49-b2db-e0423b509233'
      UNION ALL SELECT office_id, '4be87059-1598-5837-9701-c7dfee2f01a0'::uuid, 'Crawford council' FROM essentials.office_terms WHERE id = '1e90f39e-e70f-4718-b9be-e7db60b0c420') w
    JOIN essentials.offices o ON o.id = w.office_id
   WHERE o.is_vacant OR (SELECT array_agg(h.politician_id) FROM essentials.office_holders_as_of(DATE '2027-01-01') h WHERE h.office_id = w.office_id)
         IS DISTINCT FROM ARRAY[w.politician_id];
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0631 V1: wrong holder on 2027-01-01 for: %', bad; END IF;
  -- V2 — nobody in this file holds two seats on 2027-01-01.
  SELECT count(*) INTO n FROM (SELECT t.politician_id FROM essentials.office_terms t JOIN cc0631_plan p USING (politician_id)
     WHERE (t.term_start IS NULL OR t.term_start <= DATE '2027-01-01') AND (t.term_end IS NULL OR t.term_end >= DATE '2027-01-01')
     GROUP BY 1 HAVING count(*) <> 1) x;
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0631 V2: % people do not hold exactly one seat on 2027-01-01', n; END IF;
  RAISE NOTICE 'CC_0631 OK: five successors seated from 2027-01-01, two terms moved, two council terms reopened.';
END $$;

COMMIT;
