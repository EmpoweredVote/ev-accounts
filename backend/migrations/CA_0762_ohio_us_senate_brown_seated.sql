-- CA_0762 — U.S. Senate, Ohio (Class III): Sherrod Brown has held the seat since 2026-12-15, not from 2027-01-03. He won the
-- special election of 2026-11-03, so he took over from the appointed senator, Jon Husted, before the new Congress.
-- ev-qa #23. Approved by Chris Andrews.
--
-- SOURCES, READ 2026-12-22 BY curl
--   * Senate roll-call votes (senate.gov/legislative/LIS/roll_call_votes/vote1192/): Husted votes on 2026-12-14 (no. 307);
--     Brown votes on 2026-12-15 at 11:46 a.m. (no. 308) and on every later vote read, and Husted on none.
--   * unitedstates/congress-legislators, the source of the other Ohio terms: Brown sen, OH, class 3, start 2026-12-15,
--     how special-election.
--   * senate.gov/general/contact_information/senators_cfm.xml: Brown and Moreno are Ohio's senators; phone and website.
--   * senate.gov/senators/AppointedSenators.htm: Husted "defeated on November 3, 2026".
-- WHY IT WAS WRONG: CC_0340 dated every November winner by essentials.office_swearing_in (20th Amendment, 2027-01-03),
--   which does not fit a special election for an unexpired term.
--
-- OVERWRITES (prior values, read 2026-12-22)
--   term b9f892a8-e70c-4c00-b293-ea45ab7e52a2 (Husted): term_end 2027-01-02. how_ended 'term_expired' is kept.
--   term 743b0cfb-3929-4623-81b5-4a850ae9c6f3 (Brown): term_start 2027-01-03; source '2026-11-03 general election; winner
--     recorded in race_candidates and verified against AP's own feed 2026-11-18; term begins 2027-01-03 per
--     essentials.office_swearing_in (20th Amendment §1). CC_0340'
-- CHECKED, NOT CHANGED: Brown's undated term 00b4ceb9-… on the placeholder "Candidate for U.S. Senate — Ohio".
-- ROLLBACK: restore the values above, Brown first; delete the contact row whose source ends '(CA_0762)'.
-- @profile-decision: complete — Brown has a photo; this adds his office phone and website

BEGIN;

CREATE TEMP TABLE _ca_0762_people ON COMMIT DROP AS
SELECT unnest(ARRAY['56603da5-e7ad-48a9-8c77-259513869ed4','d5740b38-9b65-431a-9e33-645d432dec61']::uuid[]) AS politician_id;

CREATE TEMP TABLE _ca_0762_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- @incumbency-decision: gated — moves the boundary between two terms from 2027-01-03 to 2026-12-15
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0762_people);


DO $$
DECLARE n int;
BEGIN
  -- Husted first, so the two terms never overlap.
  UPDATE essentials.office_terms SET term_end = DATE '2026-12-14'
   WHERE id = 'b9f892a8-e70c-4c00-b293-ea45ab7e52a2' AND office_id = 'd85572a3-835d-4b02-916d-9ff7688856fa'
     AND politician_id = 'd5740b38-9b65-431a-9e33-645d432dec61' AND term_end = DATE '2027-01-02';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0762 P1: the Husted term is not as the header records'; END IF;
  UPDATE essentials.office_terms SET term_start = DATE '2026-12-15',
         source = 'Senate roll-call votes 307 (2026-12-14, Husted) and 308 (2026-12-15, Brown); unitedstates/congress-legislators start 2026-12-15, special election; read 2026-12-22. CA_0762'
   WHERE id = '743b0cfb-3929-4623-81b5-4a850ae9c6f3' AND office_id = 'd85572a3-835d-4b02-916d-9ff7688856fa'
     AND politician_id = '56603da5-e7ad-48a9-8c77-259513869ed4' AND term_start = DATE '2027-01-03' AND term_end IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0762 P2: the Brown term is not as the header records'; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), '56603da5-e7ad-48a9-8c77-259513869ed4', 'senate.gov senators_cfm.xml, read 2026-12-22 (CA_0762)', NULL, '(202) 224-3353', NULL, 'office', 'https://www.brown.senate.gov/', now()
 WHERE NOT EXISTS (SELECT 1 FROM essentials.politician_contacts WHERE politician_id = '56603da5-e7ad-48a9-8c77-259513869ed4');

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0762_people;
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
  SELECT count(*) INTO n FROM essentials.office_current_holder
   WHERE (office_id = 'd85572a3-835d-4b02-916d-9ff7688856fa' AND politician_id = '56603da5-e7ad-48a9-8c77-259513869ed4')
      OR (office_id = '79e2510f-46c3-4474-8f31-7b16d428cd94' AND politician_id = '2249e92f-8064-4c9e-b109-d56c0c5bb1b8');
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0762 V1: % of 2 Ohio seats read Brown and Moreno', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder WHERE politician_id = 'd5740b38-9b65-431a-9e33-645d432dec61';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0762 V2: Husted still holds % seat(s)', n; END IF;
  SELECT count(*) INTO n FROM _ca_0762_drift b, (SELECT count(*) total, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
      FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id) a
   WHERE a.total = b.total AND a.unflagged = b.unflagged;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0762 V3: offices with no current term changed'; END IF;
  RAISE NOTICE 'CA_0762: Brown seated from 2026-12-15, Husted closed 2026-12-14';
END $$;

COMMIT;
