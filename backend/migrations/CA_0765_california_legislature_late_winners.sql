-- CA_0765 — California Legislature: seat six members from 2026-12-07 whose races were decided after CC_0478 ran, and show Assembly
-- District 32 as vacant. Approved by Chris Andrews. Running list: DE-43.
--
-- SOURCES, READ 2026-12-22 BY curl
--   * assembly.ca.gov/assemblymembers and senate.ca.gov/senators: all 120 seats compared with ours; these seven differed.
--   * Start date: Cal. Const. art. IV, § 2(a)(3), the first Monday in December, as in CC_0478.
--   * Assembly 32: the Assembly lists "Member Vacant". David Couch won, but did not take the oath on 2026-12-07 (KGET,
--     2026-12: "Assemblymember-elect David Couch is absent and will not be taking the oath today").
--
-- ▶ SEAT DAVID COUCH when assembly.ca.gov lists him, from the day of his oath. No date is written here because none is
--   official; press reports expect 2027-01-04. Clear is_vacant and vacant_since in that migration.
--
-- OVERWRITES (prior values, read 2026-12-22)
--   term 1f366eb2-88ff-42da-9ebc-166194624c2e (Senate 4, Marie Alvarado-Gil): term_start 2022-12-05, term_end NULL, how_ended NULL. New holder: Alexandra Duarte.
--   term 4e30b811-a5fd-4a01-af3d-9e17c8e82267 (Assembly 72, Diane B. Dixon): term_start 2022-12-05, term_end NULL, how_ended NULL. New holder: Chris Kluwe.
--   term a9fddab7-d8da-4a83-8076-002e6afe6199 (Assembly 7, Josh Hoover): term_start 2022-12-05, term_end NULL, how_ended NULL. New holder: Amy L. Slavensky.
--   term 6fa36396-4ddd-4874-a2c4-3a036158dc61 (Assembly 74, Laurie Davies): term_start 2022-12-05, term_end NULL, how_ended NULL. New holder: Sergio Farias.
--   term 861048bc-b458-4e5f-9d6e-aaf8b2e1f258 (Assembly 33, Alexandra M. Macedo): term_start 2024-12-02, term_end NULL, how_ended NULL. New holder: Hipolito Angel Cerros.
--   term d25f7b67-e77e-4319-b8ca-28b91229ad8f (Assembly 68, Avelino Valencia): term_start 2022-12-05, term_end NULL, how_ended NULL. New holder: Jessie Lopez.
--   offices f9f7497e-6ed9-4326-9391-5dc6eda76af7 (Assembly 32): is_vacant false, vacant_since NULL. New: true, 2026-12-07.
-- DELETES: term f2dcc439-67d5-4f37-b785-4ea85878f7a6 (Assembly 32, David Couch fa4d31f3-85b6-4acb-89d0-ec7f0a63cc31): term_start 2026-12-07 'day', term_end NULL,
--   how_started as set by CC_0478, source '2026-11-03 general election; winner recorded in race_candidates and called, not
--   certified, when this ran; term begins 2026-12-07 per essentials.office_swearing_in …. New holder; predecessor closed at
--   2026-12-06. CC_0478'. He never held the seat on those dates.
-- NOT CHANGED: race_candidates.result for these races; Stan Ellis's Assembly 32 term, which ended 2026-12-06.
-- ROLLBACK: delete the terms whose source ends 'CA_0765', reopen the six terms above, re-insert the Couch term, reset the office.
-- @profile-decision: follow-up — contact details for all six are in CA_0766; photos go on the next approval sheet

BEGIN;

CREATE TEMP TABLE _ca_0765_plan (office_id uuid, old_term_id uuid, old_pid uuid, old_name text, new_pid uuid, new_name text,
  old_start date, src text) ON COMMIT DROP;
INSERT INTO _ca_0765_plan VALUES
  ('6105b714-58fe-4ecd-824e-64411f915bff'::uuid, '1f366eb2-88ff-42da-9ebc-166194624c2e'::uuid, '6e2d2c6d-b96e-4916-a7c8-51a8f46629ba'::uuid, 'Marie Alvarado-Gil', '87e1fa15-179e-44bf-9fbe-e0aef80945e1'::uuid, 'Alexandra Duarte', DATE '2022-12-05', 'official roster, senate.ca.gov/senators, read 2026-12-22; elected 2026-11-03; terms began 2026-12-07 (Cal. Const. art. IV, § 2(a)(3)). CA_0765'),
  ('e23ee62c-0e3d-406a-a201-be5c5219a374'::uuid, '4e30b811-a5fd-4a01-af3d-9e17c8e82267'::uuid, '9aa10096-180d-424b-8fc8-cca5796704a6'::uuid, 'Diane B. Dixon', '033215a0-ab3e-4811-9dff-1ff8d2b36d44'::uuid, 'Chris Kluwe', DATE '2022-12-05', 'official roster, assembly.ca.gov/assemblymembers/72, read 2026-12-22; elected 2026-11-03; terms began 2026-12-07 (Cal. Const. art. IV, § 2(a)(3)). CA_0765'),
  ('c8ccc0ec-c339-438e-b5c7-74ac73803fe3'::uuid, 'a9fddab7-d8da-4a83-8076-002e6afe6199'::uuid, 'acb2a944-dd73-484d-83e9-86362af0eb42'::uuid, 'Josh Hoover', 'dcb96be4-6f05-4d2c-9d6e-a23c97c6175f'::uuid, 'Amy L. Slavensky', DATE '2022-12-05', 'official roster, assembly.ca.gov/assemblymembers/07, read 2026-12-22; elected 2026-11-03; terms began 2026-12-07 (Cal. Const. art. IV, § 2(a)(3)). CA_0765'),
  ('406f82bd-66e1-4817-b1d5-3f732576f417'::uuid, '6fa36396-4ddd-4874-a2c4-3a036158dc61'::uuid, '7778111f-551f-407f-87c7-e30268ea5e0a'::uuid, 'Laurie Davies', 'ae2983e8-ed2e-41f1-bfb6-8bfcf5dec69a'::uuid, 'Sergio Farias', DATE '2022-12-05', 'official roster, assembly.ca.gov/assemblymembers/74, read 2026-12-22; elected 2026-11-03; terms began 2026-12-07 (Cal. Const. art. IV, § 2(a)(3)). CA_0765'),
  ('1f700d36-f535-40ed-94a4-8ff2fba7c34d'::uuid, '861048bc-b458-4e5f-9d6e-aaf8b2e1f258'::uuid, '8566674a-3a3b-4c88-bba0-c9f42e4ff810'::uuid, 'Alexandra M. Macedo', 'e376db76-4301-416f-85f0-1f9a2a2a1d43'::uuid, 'Hipolito Angel Cerros', DATE '2024-12-02', 'official roster, assembly.ca.gov/assemblymembers/33, read 2026-12-22; elected 2026-11-03; terms began 2026-12-07 (Cal. Const. art. IV, § 2(a)(3)). CA_0765'),
  ('30ef8b70-23fb-4533-b4e1-a9ad1cfa9bef'::uuid, 'd25f7b67-e77e-4319-b8ca-28b91229ad8f'::uuid, 'a1467b58-9cc8-4611-a03e-07defc1679bf'::uuid, 'Avelino Valencia', '5a1bf5d7-6f7f-4407-83cb-546e2c84024d'::uuid, 'Jessie Lopez', DATE '2022-12-05', 'official roster, assembly.ca.gov/assemblymembers/68, read 2026-12-22; elected 2026-11-03; terms began 2026-12-07 (Cal. Const. art. IV, § 2(a)(3)). CA_0765');

CREATE TEMP TABLE _ca_0765_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1: each seat has one term, held openly by the outgoing member; P2: the winner is that seat's own candidate.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ca_0765_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant
    JOIN essentials.office_terms ot ON ot.id = pl.old_term_id AND ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid
         AND ot.term_end IS NULL AND ot.term_start = pl.old_start
    JOIN essentials.politicians p ON p.id = pl.old_pid AND p.full_name = pl.old_name
   WHERE (SELECT count(*) FROM essentials.office_terms t2 WHERE t2.office_id = pl.office_id) = 1;
  IF n <> 6 THEN RAISE EXCEPTION 'CA_0765 P1: % of 6 seats are held as the header records', n; END IF;
  SELECT count(*) INTO n FROM _ca_0765_plan pl
    JOIN essentials.politicians p ON p.id = pl.new_pid AND p.full_name = pl.new_name AND p.is_active
   WHERE EXISTS (SELECT 1 FROM essentials.race_candidates rc JOIN essentials.races r ON r.id = rc.race_id
                   JOIN essentials.elections e ON e.id = r.election_id
                  WHERE rc.politician_id = pl.new_pid AND r.office_id = pl.office_id AND e.election_date = DATE '2026-11-03');
  IF n <> 6 THEN RAISE EXCEPTION 'CA_0765 P2: % of 6 winners ran for the seat they are given', n; END IF;
END $$;

CREATE TEMP TABLE _ca_0765_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0765_plan UNION SELECT new_pid FROM _ca_0765_plan UNION SELECT 'fa4d31f3-85b6-4acb-89d0-ec7f0a63cc31'::uuid;

-- @incumbency-decision: gated — closes 6 terms on 2026-12-06, opens 6 on 2026-12-07 and deletes 1 that began 2026-12-07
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0765_people);



SELECT pl.new_name, essentials.seat_officeholder(pl.office_id, pl.new_pid, DATE '2026-12-07', pl.src, 'elected', 'day', 'term_expired')
  FROM _ca_0765_plan pl;

DO $$
DECLARE n int;
BEGIN
  DELETE FROM essentials.office_terms WHERE id = 'f2dcc439-67d5-4f37-b785-4ea85878f7a6' AND office_id = 'f9f7497e-6ed9-4326-9391-5dc6eda76af7' AND politician_id = 'fa4d31f3-85b6-4acb-89d0-ec7f0a63cc31'
     AND term_start = DATE '2026-12-07' AND term_end IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0765 P3: the Couch term is not as the header records'; END IF;
  UPDATE essentials.offices SET is_vacant = true, vacant_since = DATE '2026-12-07' WHERE id = 'f9f7497e-6ed9-4326-9391-5dc6eda76af7' AND NOT is_vacant AND vacant_since IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0765 P4: Assembly 32 is not as the header records'; END IF;
END $$;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0765_people;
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

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ca_0765_plan pl JOIN essentials.office_current_holder h ON h.office_id = pl.office_id AND h.politician_id = pl.new_pid AND h.term_start = DATE '2026-12-07';
  IF n <> 6 THEN RAISE EXCEPTION 'CA_0765 V1: % of 6 seats read the new member', n; END IF;
  SELECT count(*) INTO n FROM _ca_0765_plan pl JOIN essentials.office_terms t ON t.id = pl.old_term_id AND t.term_end = DATE '2026-12-06' AND t.how_ended = 'term_expired';
  IF n <> 6 THEN RAISE EXCEPTION 'CA_0765 V2: % of 6 outgoing terms closed on 2026-12-06', n; END IF;
  SELECT count(h.politician_id) INTO n FROM essentials.office_current_holder h WHERE h.office_id = 'f9f7497e-6ed9-4326-9391-5dc6eda76af7' OR h.politician_id = 'fa4d31f3-85b6-4acb-89d0-ec7f0a63cc31';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0765 V3: Assembly 32 or David Couch still reads as seated'; END IF;
  SELECT count(*) INTO n FROM _ca_0765_drift b, (SELECT count(*) total, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
      FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id) x
   WHERE x.total = b.total AND x.unflagged = b.unflagged;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0765 V4: offices with no term changed'; END IF;
  RAISE NOTICE 'CA_0765: 6 members seated from 2026-12-07; Assembly 32 vacant';
END $$;

COMMIT;
