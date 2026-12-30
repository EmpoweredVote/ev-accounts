-- CA_0767 — Nevada Legislature: seat three members appointed by the Clark County Commission in December 2026.
-- Approved by Chris Andrews. Running list: DE-47.
--
-- SOURCES, READ 2026-12-22 BY curl
--   * Clark County Board of Commissioners, event items on the county's Legistar service, each with action "Approved", flag "Pass":
--       2026-12-01 item 26-2482, Natalia Jordan, Assembly 3 (vacated by Selena Torres-Fossett)
--       2026-12-15 item 26-2523, Shea Backus, Senate 6 (vacated by Nicole Cannizzaro)
--       2026-12-15 item 26-2554, Richmond Warnke, Assembly 37 (vacated by Shea Backus)
--   * leg.state.nv.us member pages for the three seats list these three people, with the contact details written below.
--   * Nev. Const. art. 4, § 12: the county commissioners appoint a person of the same party to fill the vacancy.
-- START DATE is the day of the commission's vote. The Assembly's page for Jordan says "first appointed November 2026"; the
-- county's own record is dated 2026-12-01 and is used. The county's minutes are still in draft.
--
-- CREATES politicians f4b17b8d-893b-40c2-a885-1f0355edfb5c (Natalia Jordan) and f8420ede-84e3-4009-8373-3e4e3d61eccd (Richmond Warnke).
-- OVERWRITES (prior values, read 2026-12-22)
--   term 13f5841d-7af8-42fa-9312-b87f486b0b7d (Assembly 37, Shea M. Backus): term_end NULL, how_ended NULL. New: 2026-12-14, resigned.
--   offices 94954360-dbc5-415d-b91e-7e50e003d2ad (Senate 6): is_vacant true, vacant_since 2026-11-21. New: false, NULL.
--   offices 55d9dd70-bea2-48e4-87df-98efd96b8946 (Assembly 3): is_vacant true, vacant_since 2026-11-17. New: false, NULL.
--   politicians.office_id of Shea M. Backus: 1db8848b-04c9-42aa-b9ac-ecf1138b5af4. New: 94954360-dbc5-415d-b91e-7e50e003d2ad.
-- NOT CHANGED: race_candidates. Backus did win Assembly 37 on 2026-11-03.
-- ROLLBACK: delete the terms, contacts and people whose source ends 'CA_0767' and the three addresses; reset the four values above.
-- @profile-decision: follow-up — contacts are here; photos go on the next approval sheet (backend/data/officeholder-profiles)

BEGIN;

CREATE TEMP TABLE _ca_0767_plan (office_id uuid, pid uuid, full_name text, first_name text, last_name text, term_start date,
  phone text, email text, web text, room text, src text) ON COMMIT DROP;
INSERT INTO _ca_0767_plan VALUES
  ('55d9dd70-bea2-48e4-87df-98efd96b8946', 'f4b17b8d-893b-40c2-a885-1f0355edfb5c', 'Natalia Jordan', 'Natalia', 'Jordan', '2026-12-01', '(775) 684-8599', 'Natalia.Jordan@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/3', 'Room 4114', 'Clark County Board of Commissioners, 2026-12-01, item 26-2482, "Approved" (webapi.legistar.com/v1/clark); listed as the member at www.leg.state.nv.us/App/Legislator/A/Assembly/Current/3, read 2026-12-22. CA_0767'),
  ('94954360-dbc5-415d-b91e-7e50e003d2ad', '06693066-c852-424f-b3f5-925edee51743', 'Shea M. Backus', 'Shea M.', 'Backus', '2026-12-15', '(702) 466-5495', 'Shea.Backus@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Senate/Current/6', '', 'Clark County Board of Commissioners, 2026-12-15, item 26-2523, "Approved" (webapi.legistar.com/v1/clark); listed as the member at www.leg.state.nv.us/App/Legislator/A/Senate/Current/6, read 2026-12-22. CA_0767'),
  ('1db8848b-04c9-42aa-b9ac-ecf1138b5af4', 'f8420ede-84e3-4009-8373-3e4e3d61eccd', 'Richmond Warnke', 'Richmond', 'Warnke', '2026-12-15', '(775) 684-8835', 'richmond.warnke@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/37', 'Room 4112', 'Clark County Board of Commissioners, 2026-12-15, item 26-2554, "Approved" (webapi.legistar.com/v1/clark); listed as the member at www.leg.state.nv.us/App/Legislator/A/Assembly/Current/37, read 2026-12-22. CA_0767');

CREATE TEMP TABLE _ca_0767_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'nv' AND ((o.id = '55d9dd70-bea2-48e4-87df-98efd96b8946' AND d.district_type = 'STATE_LOWER' AND d.label = 'Assembly District 3' AND o.is_vacant AND o.vacant_since::date = DATE '2026-11-17')
      OR (o.id = '1db8848b-04c9-42aa-b9ac-ecf1138b5af4' AND d.district_type = 'STATE_LOWER' AND d.label = 'Assembly District 37' AND NOT o.is_vacant)
      OR (o.id = '94954360-dbc5-415d-b91e-7e50e003d2ad' AND d.district_type = 'STATE_UPPER' AND d.label = 'State Senate District 6' AND o.is_vacant AND o.vacant_since::date = DATE '2026-11-21'));
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0767 P1: % of 3 seats are as the header records', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE id = '13f5841d-7af8-42fa-9312-b87f486b0b7d' AND office_id = '1db8848b-04c9-42aa-b9ac-ecf1138b5af4' AND politician_id = '06693066-c852-424f-b3f5-925edee51743'
     AND term_start = DATE '2026-11-04' AND term_end IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0767 P2: Backus does not hold Assembly 37 as the header records'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE office_id IN ('55d9dd70-bea2-48e4-87df-98efd96b8946', '94954360-dbc5-415d-b91e-7e50e003d2ad') AND (term_end IS NULL OR term_end >= DATE '2026-12-01');
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0767 P3: a vacant seat already has a holder'; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id IN ('f4b17b8d-893b-40c2-a885-1f0355edfb5c', 'f8420ede-84e3-4009-8373-3e4e3d61eccd') OR (first_name, last_name) IN (('Natalia', 'Jordan'), ('Richmond', 'Warnke'));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0767 P4: Jordan or Warnke already has a record'; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '06693066-c852-424f-b3f5-925edee51743' AND full_name = 'Shea M. Backus' AND office_id = '1db8848b-04c9-42aa-b9ac-ecf1138b5af4';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0767 P5: the Backus record is not as the header records'; END IF;
  SELECT (SELECT count(*) FROM essentials.politician_contacts WHERE politician_id = '06693066-c852-424f-b3f5-925edee51743') + (SELECT count(*) FROM essentials.addresses WHERE politician_id = '06693066-c852-424f-b3f5-925edee51743') INTO n;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0767 P6: Backus already has contact rows'; END IF;
END $$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT pid, full_name, first_name, last_name, true, src, 'manual' FROM _ca_0767_plan WHERE pid <> '06693066-c852-424f-b3f5-925edee51743';

CREATE TEMP TABLE _ca_0767_people ON COMMIT DROP AS SELECT pid AS politician_id FROM _ca_0767_plan;

-- @incumbency-decision: gated — closes 1 term on 2026-12-14 and opens 3, all after the 2026-11-03 election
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0767_people);

-- Assembly 37 first: seating Warnke closes Backus's Assembly term, so she never holds two seats.
SELECT essentials.seat_officeholder(office_id, pid, term_start, src, 'appointed', 'day', 'resigned') FROM _ca_0767_plan WHERE office_id = '1db8848b-04c9-42aa-b9ac-ecf1138b5af4';
SELECT essentials.seat_officeholder(office_id, pid, term_start, src, 'appointed', 'day') FROM _ca_0767_plan WHERE office_id <> '1db8848b-04c9-42aa-b9ac-ecf1138b5af4';
UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL WHERE id IN ('55d9dd70-bea2-48e4-87df-98efd96b8946', '94954360-dbc5-415d-b91e-7e50e003d2ad');
UPDATE essentials.politicians SET office_id = '94954360-dbc5-415d-b91e-7e50e003d2ad' WHERE id = '06693066-c852-424f-b3f5-925edee51743';

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, 'www.leg.state.nv.us member page, read 2026-12-22 (CA_0767)', email, phone, NULL, 'office', web, now() FROM _ca_0767_plan;
INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, '401 South Carson Street', room, '', 'NV', '89701', phone, '' FROM _ca_0767_plan;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0767_people;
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
  SELECT count(*) INTO n FROM _ca_0767_plan pl JOIN essentials.office_current_holder h ON h.office_id = pl.office_id AND h.politician_id = pl.pid AND h.term_start = pl.term_start
    JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant AND o.vacant_since IS NULL;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0767 V1: % of 3 seats read the new member', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder h WHERE h.politician_id IN (SELECT pid FROM _ca_0767_plan);
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0767 V2: the three members hold % seats', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE id = '13f5841d-7af8-42fa-9312-b87f486b0b7d' AND term_end = DATE '2026-12-14' AND how_ended = 'resigned';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0767 V3: the Backus Assembly term did not close on 2026-12-14'; END IF;
  SELECT count(*) INTO n FROM essentials.politician_contacts WHERE source LIKE 'www.leg.state.nv.us member page%(CA_0767)';
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0767 V4: % contact rows, expected 3', n; END IF;
  SELECT count(*) INTO n FROM _ca_0767_drift b, (SELECT count(*) total, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
      FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id) x WHERE x.total = b.total AND x.unflagged = b.unflagged;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0767 V5: offices with no term changed'; END IF;
  RAISE NOTICE 'CA_0767: Jordan, Backus and Warnke seated';
END $$;

COMMIT;
