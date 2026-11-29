-- CC_0550_in_county_moving_holders_and_kraus_split.sql
-- CC_0550: two repairs to the Indiana county seeding (CC_0537–CC_0547), found while reviewing CC_0549.
--
-- 1. NINE HOLDERS WHO MOVE OFFICE ON 2027-01-01. Each holds a county office today on an open-ended term (elected
--    2024, term running into 2028) and won a DIFFERENT county office on 2026-11-03, seated from 2027-01-01 by the
--    seeding. With no end on the first term, from 2027-01-01 each person shows as holding both offices. The Indiana
--    Constitution, art. 2 §9, bars holding two lucrative offices at once, so the first term cannot run past
--    2026-12-31. Each pair was matched by the seeding on the same name in the same county (holder of one county office
--    and 2026 winner of another).
--   Bill Breeding          Crawford County   Council - At Large       -> Sheriff   (term 1e90f39e-e70f-4718-b9be-e7db60b0c420)
--   Vicki Peerman          Posey County      Treasurer                -> Circuit Court Clerk   (term 82139967-6747-41f4-9023-3c60783922b2)
--   Lisa Vestal            Ripley County     Treasurer                -> Auditor   (term b53d400e-4b59-45ae-88a1-a6e324dda056)
--   Doug M. Uebelhor       Dubois County     Council - At Large       -> Commission - District 2   (term 1f866cfe-8bd6-44d2-bd25-fc35919d889e)
--   Mike Watkins           Gibson County     Auditor                  -> Treasurer   (term 3a985659-a9da-430a-885f-a88fc7e71f7d)
--   Richard Snelling Jr.   Clark County      Council - At Large       -> Auditor   (term 009b80f2-2241-4b49-b2db-e0423b509233)
--   Rick Gardner           Madison County    Commission - District 2  -> Treasurer   (term 572c253b-b451-4fcc-8e00-40a2878649f2)
--   David Sailors Sr       Miami County      Council - At Large       -> Council - District 3   (term 1a291a59-83c2-44a1-8474-cb273281f829)
--   Kirk D Retherford      Tipton County     Council - At Large       -> Commission - District 1   (term b2253142-460d-4518-9e86-9d9b9f52e748)
--    WHAT: term_end = 2026-12-31, how_ended = 'resigned' (the CA_0397 precedent for the art. 2 §9 case; the
--    office_terms CHECK has no "vacated by taking another office" value), and a note appended to source.
--    NOT USED: essentials.vacate_office. It sets offices.is_vacant = true at once, which today would mark nine seats
--    vacant that are still held — the is_vacant trap in backend/migrations/CLAUDE.md. 🔴 JANUARY FOLLOW-UP: on or
--    after 2027-01-01 flag the nine seats vacant (vacant_since 2027-01-01), or seat whoever the party caucus chooses;
--    an unflagged seat with no current holder drops out of some read paths (see CLAUDE.md, CC_0296).
--
-- 2. DEARBORN — TWO MEN, ONE ROW. CC_0543 put the surveyor term (9ca119cb-7c2a-481c-bbd2-204f6dc3823d) on 3a358925-e831-5070-8bde-b83746ff7f30 'Dennis Kraus Sr.', the
--    council D4 member. The surveyor is his son: the county staff directory (dearborncounty.org/egov/apps/staff/
--    directory.egov, read 2026-11-28, quoted in CC_0543 and counties/18029-dearborn.json) reads "Kraus Jr., Dennis A.
--    Dearborn County Surveyor", and the council page names "Dennis Kraus Sr." for District 4. The generator stripped
--    generational suffixes before comparing names; fixed in gen-migration.mjs in this change (two different suffixes
--    are two people; the main name's suffix rules over its alternates). A scan of all 1,767 seeded people for a row
--    mixing Jr. and Sr. finds this one only.
--    WHAT: create 8493e61c-d100-5d08-b879-589ad78d70c4 'Dennis A. Kraus Jr.' and repoint the surveyor term to it; remove 'Dennis Kraus, Jr'
--    from the Sr. row's alternate_names.
--
-- 🔴 OVERWRITTEN VALUES (measured 2026-11-29): the nine terms above had term_end NULL and how_ended NULL; their
--    source keeps its text and gains ' | term closed 2026-12-31: takes a different county office on 2027-01-01 (Ind. Const. art. 2 §9 bars holding two lucrative offices) (CC_0550)'. office_terms 9ca119cb-7c2a-481c-bbd2-204f6dc3823d.politician_id was 3a358925-e831-5070-8bde-b83746ff7f30.
--    3a358925-e831-5070-8bde-b83746ff7f30.alternate_names was {'Dennis A Kraus','Dennis Kraus','Dennis Kraus, Jr'}.
BEGIN;

CREATE TEMP TABLE cc0550_movers ON COMMIT DROP AS
SELECT v.tid::uuid AS term_id, v.pid::uuid AS politician_id, v.name, v.title, v.geo FROM (VALUES
    ('1e90f39e-e70f-4718-b9be-e7db60b0c420', '4be87059-1598-5837-9701-c7dfee2f01a0', 'Bill Breeding', 'Council - At Large', '18025'),
    ('82139967-6747-41f4-9023-3c60783922b2', '934cfe36-3d32-5ac3-b82f-cf53d4295543', 'Vicki Peerman', 'Treasurer', '18129'),
    ('b53d400e-4b59-45ae-88a1-a6e324dda056', 'b72ef1a6-d094-5768-99c5-7c8c6d50ef71', 'Lisa Vestal', 'Treasurer', '18137'),
    ('1f866cfe-8bd6-44d2-bd25-fc35919d889e', '3dc6be9c-9fa2-5cb8-9695-32c047c27fa7', 'Doug M. Uebelhor', 'Council - At Large', '18037'),
    ('3a985659-a9da-430a-885f-a88fc7e71f7d', 'd401fa15-bb26-518c-a319-183098dba658', 'Mike Watkins', 'Auditor', '18051'),
    ('009b80f2-2241-4b49-b2db-e0423b509233', '1553107f-48b6-5cf2-a1f6-bd0c95b2c5a9', 'Richard Snelling Jr.', 'Council - At Large', '18019'),
    ('572c253b-b451-4fcc-8e00-40a2878649f2', '7314ce68-788c-5a36-8086-e88a14d68143', 'Rick Gardner', 'Commission - District 2', '18095'),
    ('1a291a59-83c2-44a1-8474-cb273281f829', '3c5b1d69-d59d-5b7f-b7d7-5d6a951f5527', 'David Sailors Sr', 'Council - At Large', '18103'),
    ('b2253142-460d-4518-9e86-9d9b9f52e748', '79c89add-1480-5f1e-8dd5-f14d66be9e29', 'Kirk D Retherford', 'Council - At Large', '18159')
) AS v(tid, pid, name, title, geo);

DO $$
DECLARE n int; bad text;
BEGIN
  SELECT string_agg(m.name || ' / ' || m.title, ', ') INTO bad
    FROM cc0550_movers m
    LEFT JOIN essentials.office_terms t ON t.id = m.term_id AND t.politician_id = m.politician_id
         AND t.term_end IS NULL AND t.how_ended IS NULL AND (t.term_start IS NULL OR t.term_start < DATE '2027-01-01')
    LEFT JOIN essentials.offices o ON o.id = t.office_id AND o.title = m.title
    LEFT JOIN essentials.chambers ch ON ch.id = o.chamber_id
    LEFT JOIN essentials.governments g ON g.id = ch.government_id AND g.state = 'IN' AND g.geo_id = m.geo
    LEFT JOIN essentials.politicians p ON p.id = m.politician_id AND p.full_name = m.name
   WHERE g.id IS NULL OR p.id IS NULL;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0550 pre: not the open term measured for: %', bad; END IF;
  -- each mover must hold exactly one OTHER term, starting 2027-01-01, in a different office of the same county
  SELECT string_agg(m.name, ', ') INTO bad FROM cc0550_movers m
   WHERE (SELECT count(*) FROM essentials.office_terms t2 JOIN essentials.offices o2 ON o2.id = t2.office_id
           JOIN essentials.chambers c2 ON c2.id = o2.chamber_id JOIN essentials.governments g2 ON g2.id = c2.government_id
           WHERE t2.politician_id = m.politician_id AND t2.id <> m.term_id AND t2.term_start = DATE '2027-01-01'
             AND g2.state = 'IN' AND g2.geo_id = m.geo) <> 1
      OR (SELECT count(*) FROM essentials.office_terms t3 WHERE t3.politician_id = m.politician_id) <> 2;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0550 pre: expected exactly one 2027 term in the same county and two terms in all, for: %', bad; END IF;

  SELECT count(*) INTO n FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
    JOIN essentials.chambers ch ON ch.id = o.chamber_id JOIN essentials.governments g ON g.id = ch.government_id
   WHERE t.id = '9ca119cb-7c2a-481c-bbd2-204f6dc3823d' AND t.politician_id = '3a358925-e831-5070-8bde-b83746ff7f30' AND o.title = 'Surveyor' AND g.state = 'IN' AND g.geo_id = '18029';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0550 pre: the Dearborn surveyor term is not on the Kraus Sr. row'; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '3a358925-e831-5070-8bde-b83746ff7f30' AND full_name = 'Dennis Kraus Sr.'
     AND alternate_names = ARRAY['Dennis A Kraus','Dennis Kraus','Dennis Kraus, Jr']::text[];
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0550 pre: Kraus Sr. row or its alternate_names changed since measured'; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '8493e61c-d100-5d08-b879-589ad78d70c4';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0550 pre: the Kraus Jr. row already exists'; END IF;
END $$;

CREATE TEMP TABLE cc0550_plan ON COMMIT DROP AS
SELECT politician_id FROM cc0550_movers UNION SELECT '3a358925-e831-5070-8bde-b83746ff7f30'::uuid;

-- A DIFFERENT person: the son (Jr., surveyor), not the father (Sr., council D4). The duplicate-name trigger strips the
-- suffix, so it reads them as one name.
SET LOCAL essentials.allow_duplicate_name = 'on';
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, alternate_names, is_active, source)
VALUES ('8493e61c-d100-5d08-b879-589ad78d70c4', 'Dennis A. Kraus Jr.', 'Dennis', 'Kraus', ARRAY['Dennis Kraus, Jr', 'Dennis Kraus Jr.']::text[], true,
        'dearborncounty.org staff directory (read 2026-11-28): "Kraus Jr., Dennis A. Dearborn County Surveyor" — the son of council D4 member Dennis Kraus Sr. (CC_0550, Dearborn County IN)');

-- ▼▼ BLOCK A — PASTE BEFORE YOUR FIRST WRITE TO essentials.office_terms ▼▼

-- @incumbency-decision: gated — closes nine open office_terms at 2026-12-31 (holders who take another county office on 2027-01-01) and moves one term (Dearborn surveyor) to a new person row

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
   AND rc.politician_id IN (SELECT politician_id FROM cc0550_plan);

-- 🔴 `o2` IS THE SCRIPT'S OWN ALIAS AND IT IS A TRAP. Never write `o2.politician_id` anywhere near
-- this block. `check:occupancy` reads `o<digits>.politician_id` as the dropped essentials.offices
-- column — that is the repo's offices alias convention — and CC_0394 turned the "static guards" job
-- red on exactly that. Here `o2` is only ever read for `chamber_id`, which is safe. Rename it to
-- something not starting with `o` if you need any other column off it.

-- ▲▲ END OF BLOCK A ▲▲

UPDATE essentials.office_terms t
   SET term_end = DATE '2026-12-31', how_ended = 'resigned', source = t.source || ' | term closed 2026-12-31: takes a different county office on 2027-01-01 (Ind. Const. art. 2 §9 bars holding two lucrative offices) (CC_0550)'
  FROM cc0550_movers m
 WHERE t.id = m.term_id AND t.term_end IS NULL;

UPDATE essentials.office_terms SET politician_id = '8493e61c-d100-5d08-b879-589ad78d70c4' WHERE id = '9ca119cb-7c2a-481c-bbd2-204f6dc3823d' AND politician_id = '3a358925-e831-5070-8bde-b83746ff7f30';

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
  SELECT count(*) INTO v_planned FROM cc0550_plan;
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

UPDATE essentials.politicians SET alternate_names = array_remove(alternate_names, 'Dennis Kraus, Jr') WHERE id = '3a358925-e831-5070-8bde-b83746ff7f30';

DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN cc0550_movers m ON m.term_id = t.id
   WHERE t.term_end = DATE '2026-12-31' AND t.how_ended = 'resigned' AND t.source LIKE '%(CC_0550)';
  IF n <> 9 THEN RAISE EXCEPTION 'CC_0550 post: % of 9 terms closed', n; END IF;
  -- on 2027-01-01 every mover holds exactly one office, and it is the new one
  SELECT string_agg(m.name, ', ') INTO bad FROM cc0550_movers m
   WHERE (SELECT count(*) FROM essentials.office_terms t WHERE t.politician_id = m.politician_id
            AND (t.term_start IS NULL OR t.term_start <= DATE '2027-01-01')
            AND (t.term_end IS NULL OR t.term_end >= DATE '2027-01-01')) <> 1;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0550 post: still holding two offices on 2027-01-01: %', bad; END IF;
  -- and today each still holds the old one (nothing vacated early)
  SELECT string_agg(m.name, ', ') INTO bad FROM cc0550_movers m
    LEFT JOIN essentials.office_terms t ON t.id = m.term_id
   WHERE NOT (t.term_start IS NULL OR t.term_start <= CURRENT_DATE) OR t.term_end < CURRENT_DATE;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0550 post: term no longer current today for: %', bad; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.office_terms t ON t.office_id = o.id JOIN cc0550_movers m ON m.term_id = t.id
   WHERE o.is_vacant;
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0550 post: % of the nine seats are flagged vacant while still held', n; END IF;

  SELECT count(*) INTO n FROM essentials.office_terms WHERE id = '9ca119cb-7c2a-481c-bbd2-204f6dc3823d' AND politician_id = '8493e61c-d100-5d08-b879-589ad78d70c4';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0550 post: surveyor term not on the Kraus Jr. row'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id = '3a358925-e831-5070-8bde-b83746ff7f30';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0550 post: Kraus Sr. holds % terms, expected his council term only', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '3a358925-e831-5070-8bde-b83746ff7f30' AND 'Dennis Kraus, Jr' = ANY (alternate_names);
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0550 post: Kraus Sr. still carries the Jr. alternate name'; END IF;
  RAISE NOTICE 'CC_0550 OK: 9 terms close 2026-12-31 (each mover holds one office on 2027-01-01, all still held today); Kraus Jr. split from Kraus Sr.';
END $$;

COMMIT;
