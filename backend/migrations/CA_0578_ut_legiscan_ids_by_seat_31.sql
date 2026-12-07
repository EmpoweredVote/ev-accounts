-- CA_0578_ut_legiscan_ids_by_seat_31.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-07.
-- APPLIED to prod 2026-12-07 on Chris's yes (apply-migration-file.mjs; read back: 31 seat rows, 31 people, 31 ids).
-- Dry run first; five tampered copies watched failing at the intended guard (id held by another; person holds
-- another id; wrong district; 30 rows staged; rows written as 'name' -> POST).
--
-- =============================================================================
-- CA_0578: LegiScan ids for 31 sitting Utah legislators, paired by seat
-- =============================================================================
-- WHY: bill-history task 33 (found by task 5.b). 47 sitting Utah legislators had no LegiScan id, so none of their
-- votes in LegiScan sessions 2137 (2025 General Session) or 2214 (2026) were stored. The weekly run of 2026-12-06
-- linked 16 of them (id_crosswalk rows) from session 2263; these are the other 31.
-- Why the importer missed them: it last read 2137 and 2214 on 2026-10-08, when it still paired a new LegiScan person
-- by exact first name. Our first_name carries a middle initial ("Cheryl K."), and "Jen" is not LegiScan's
-- "Jennifer"; neither session has changed since, so the seat rule (PR #1811) never ran on them.
--
-- EVIDENCE (no LegiScan query at run time; datasets fetched once through the counted research gate 2026-12-07,
-- hashes 920b7a4e... / b13a2763... = essentials.legiscan_dataset_state; copies saved to the legiscan-datasets bucket):
--   1. pairLegiscanPerson (the importer's own rule, src/lib/legiscanSeatCheck.ts) pairs each LegiScan person below
--      with exactly this politician in BOTH sessions' people files: LegiScan seat = a seat the politician holds, family
--      name agrees, given name agrees (LegiScan first_name compared), politician holds a trusted Open States id.
--      Control: all 67 (2137) / 70 (2214) UT people that already hold a LegiScan id pair to the person holding it.
--   2. Utah's own member list (le.utah.gov/data/legislators.json, read 2026-12-07): the same chamber + district is held
--      by the same name (le.utah.gov id in the last column); each member's service began before the 2025 session,
--      so no same-surname predecessor can hold the LegiScan seat record.
--   3. No id below is on any politician (any match_method), and none of the 31 holds another LegiScan id.
-- Map rows are 'seat' (the seat rule paired them; ADR 0009).
--
-- After apply: legiscan-member-fill.ts --from-disk for session 2137 (all 47). Session 2214 is held by Open States +
-- LegiScan (ADR 0010 § 3a); the fill tool refuses it, and its LegiScan-only roll calls wait for an add-only mode.

BEGIN;

CREATE TEMP TABLE ca0578_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               last_name text, legiscan_name text, le_utah_id text) ON COMMIT DROP;
INSERT INTO ca0578_rows VALUES
  ('2798f59a-89d5-4a09-8d6b-252c91ce337e', '19415', 'STATE_LOWER', 'State House District 38', 'Acton', 'Cheryl Acton', 'ACTONCK'),
  ('acd23e3e-ef4c-451e-b227-e9c2b0c8a4cc', '21104', 'STATE_LOWER', 'State House District 20', 'Ballard', 'Melissa Garff Ballard', 'BALLAMG'),
  ('2b2cf5ad-b226-48f6-a49b-616805019c35', '13764', 'STATE_LOWER', 'State House District 17', 'Barlow', 'Stewart Barlow', 'BARLOSE'),
  ('29a72e61-eb0b-44da-b535-974993a59838', '21100', 'STATE_UPPER', 'State Senate District 19', 'Cullimore', 'Kirk Cullimore', 'CULLIKA'),
  ('2627f1da-6783-4e12-911d-f54dfd2a7f42', '8123', 'STATE_LOWER', 'State House District 36', 'Dunnigan', 'James Dunnigan', 'DUNNIJA'),
  ('389df734-b0a0-4223-befd-e02105c4160b', '8196', 'STATE_UPPER', 'State Senate District 29', 'Ipson', 'Don Ipson', 'IPSONDL'),
  ('d8daeb9d-2437-4864-9efd-6031291fed86', '22074', 'STATE_UPPER', 'State Senate District 3', 'Johnson', 'John Johnson', 'JOHNSJD'),
  ('01a5c863-c3f4-4a6b-aaa5-99eb8235a183', '22075', 'STATE_LOWER', 'State House District 59', 'Kohler', 'Mike Kohler', 'KOHLEM'),
  ('64bfee8f-81f4-4d4a-9caf-4ec6e948b547', '23809', 'STATE_LOWER', 'State House District 8', 'Kyle', 'Jason Kyle', 'KYLEJB'),
  ('c515ad70-3ced-4c95-b697-f3260bd80a71', '23786', 'STATE_LOWER', 'State House District 27', 'Loubet', 'Anthony Loubet', 'LOUBEA'),
  ('a7cc7fe1-b491-4498-bab5-3f3661987abb', '15458', 'STATE_UPPER', 'State Senate District 25', 'McKell', 'Mike McKell', 'MCKELMK'),
  ('025945fe-7ea8-40aa-8ead-f7b8d5dfca29', '8173', 'STATE_LOWER', 'State House District 34', 'Moss', 'Carol Moss', 'MOSSCS'),
  ('4443756f-3108-4399-940e-5632c7ad3ca0', '25720', 'STATE_LOWER', 'State House District 28', 'Peck', 'Nicholeen Peck', 'PECKNI'),
  ('e05c6491-0a71-4c42-a57a-1447d91e34f0', '22522', 'STATE_LOWER', 'State House District 2', 'Petersen', 'Michael Petersen', 'PETERM'),
  ('61816aa4-4de0-4e1a-a249-cea5e2a8d169', '11900', 'STATE_LOWER', 'State House District 56', 'Peterson', 'Val Peterson', 'PETERVL'),
  ('4bd1e5b2-b848-40a7-86b4-bab6140c525c', '23044', 'STATE_LOWER', 'State House District 13', 'Peterson', 'Karen Peterson', 'PETERK'),
  ('45c54f35-aa6b-498a-88b2-f36e1c3ab553', '24496', 'STATE_LOWER', 'State House District 1', 'Peterson', 'Thomas Peterson', 'PETERT'),
  ('21786f7a-a6e5-4011-ac87-cecc01a10f9e', '23751', 'STATE_UPPER', 'State Senate District 9', 'Plumb', 'Jen Plumb', 'PLUMBJ'),
  ('497f54d5-f52e-4f0c-971d-dab4d65e8014', '21066', 'STATE_UPPER', 'State Senate District 15', 'Riebe', 'Kathleen Riebe', 'RIEBEK'),
  ('b93948f7-8dbd-4229-93dd-8702c2695e76', '16439', 'STATE_UPPER', 'State Senate District 1', 'Sandall', 'Scott Sandall', 'SANDASD'),
  ('d8e92dad-6bb0-46e3-9c43-c3b7b3599d77', '8131', 'STATE_UPPER', 'State Senate District 6', 'Stevenson', 'Jerry Stevenson', 'STEVEJW'),
  ('80ec24cb-49d4-48a4-bc01-58d33caf15d7', '15461', 'STATE_UPPER', 'State Senate District 24', 'Stratton', 'Keven Stratton', 'STRATKJ'),
  ('6b4748cf-5c32-4a6e-9476-80e2ed7d8d7d', '21031', 'STATE_LOWER', 'State House District 47', 'Strong', 'Mark Strong', 'STRONMA'),
  ('a3764449-b9d2-48f2-ac15-076a47ef11fb', '22378', 'STATE_LOWER', 'State House District 44', 'Teuscher', 'Jordan Teuscher', 'TEUSCJ'),
  ('abf08c5b-b4b6-432d-baf6-25459ca24405', '25715', 'STATE_LOWER', 'State House District 3', 'Thompson', 'Jason Thompson', 'THOMJA'),
  ('0b36a14c-3d2d-4e05-88ab-47a738d1283b', '17448', 'STATE_LOWER', 'State House District 62', 'Thurston', 'Norman Thurston', 'THURSNK'),
  ('34fcabbb-bbc3-44fc-bd7e-32c05d7abd42', '8186', 'STATE_UPPER', 'State Senate District 28', 'Vickers', 'Evan Vickers', 'VICKEEJ'),
  ('a3b3d1db-2305-452a-9d53-2627547d751f', '8193', 'STATE_LOWER', 'State House District 67', 'Watkins', 'Christine Watkins', 'WATKICF'),
  ('bca7a17c-82d9-4cbc-8858-7763d4c5fe87', '22968', 'STATE_LOWER', 'State House District 63', 'Whyte', 'Stephen Whyte', 'WHYTESL'),
  ('98f08e54-df08-43df-ba89-2cabd738d6bb', '22124', 'STATE_UPPER', 'State Senate District 2', 'Wilson', 'Chris Wilson', 'WILSOCH'),
  ('8108dfd3-1039-4eab-b175-091d120ee213', '21108', 'STATE_UPPER', 'State Senate District 20', 'Winterton', 'Ronald Winterton', 'WINTER');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0578_rows;
  IF v_n <> 31 THEN RAISE EXCEPTION 'CA_0578 PRE: % rows staged, expected 31', v_n; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0578_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0578 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca0578_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0578 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The person sits in the seat LegiScan gives, and carries the family name.
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca0578_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = och.politician_id
      WHERE och.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) = 'UT' AND d.label = r.district_label AND lower(p.last_name) = lower(r.last_name));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0578 PRE: not seated in the LegiScan seat under that name: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       'seat rule (pairLegiscanPerson) on LegiScan UT 2137 + 2214 people files: ' || r.legiscan_name || ' at ' ||
       r.district_label || '; le.utah.gov member ' || r.le_utah_id || ' holds the seat (CA_0578)',
       'seat'
  FROM ca0578_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca0578_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = 'seat');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0578 POST: not exactly one seat row on the right person for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0578 OK: 31 Utah legislators hold their LegiScan id (seat)';
END $$;

COMMIT;
