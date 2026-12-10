-- CA_0587_sc_legiscan_ids_by_seat_19.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-38-sc).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; read back: 19 seat
-- rows, 19 people, 19 ids). Then filled from disk (legiscan-member-fill.ts --from-disk, no LegiScan query): votes
-- 2007 0 -> 19,573, 2194 0 -> 20,969 (cosponsor rows offered 9,505 / 12,977; sponsors filled 487 / 557); read back
-- by session_id per person = vote-file count.
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0587)';
--
-- =============================================================================
-- CA_0587: LegiScan ids for 19 sitting South Carolina legislators, paired by seat
-- =============================================================================
-- WHY: bill-history task 38. 38 of 170 sitting South Carolina legislators had no LegiScan id, so none of their votes
-- in the two sessions we hold (2007 = 2023-2024, 2194 = 2025-2026, both LegiScan-only) were stored. 19 of the 38 are
-- new members (House and Senate terms that began after the 2026-11-03 election); no LegiScan file we hold lists them,
-- so they rightly have none. These 19 served in 2023-2026 and appear in both held people files (Gilreath HD-7 and
-- Montgomery HD-32 only in 2194). Most carry an initial or a nickname in our first_name that the October
-- exact-first-name rule refused ("A. Shane Massey" / LegiScan "Shane"; "Wm. Weston J. Newton" / "Weston";
-- "Lee Hewitt" / "William"; "Brad Hutto" / "Bradley"); 2007 and 2194 were last read 2026-10-08 and 2026-10-18,
-- before the seat rule (PR #1811), and are unchanged since, so never re-read (the UT / FL cause).
--
-- EVIDENCE (no LegiScan query; people files from local copies under .planning/research/legiscan-cache/datasets,
-- hashes for 2007 / 2194 = essentials.legiscan_dataset_state):
--   1. pairLegiscanPerson (the importer's own rule, src/lib/legiscanSeatCheck.ts) pairs each LegiScan person below
--      with exactly this politician in every held people file that lists them: LegiScan seat = a seat the
--      politician holds, family name agrees, given name agrees, politician holds a trusted Open States id.
--      Control: over all 9 SC files on disk (2009-2026), 687 person-rows already linked pair to the person holding
--      the id, 0 pair to someone else (13 refusals: older district numbers and chamber moves).
--   2. South Carolina's own member lists (scstatehouse.gov/member.php?chamber=S and =H, read 2026-12-08): the same
--      chamber + district is held by the same name for all 19.
--   3. Namesakes checked: LegiScan has two Luke Rankins; 2360 is the Senator at SD-33 (ours, Luke A. Rankin), 26272
--      is the former House member at HD-14 (our Luke S. Rankin, not sitting) and is NOT linked here.
--   4. No id below is on any politician (any match_method), and none of the 19 holds another LegiScan id.
-- Map rows are 'seat' (the seat rule paired them; ADR 0009).
--
-- After apply: legiscan-member-fill.ts --from-disk for sessions 2007 and 2194 (LegiScan-only sessions; no crosswalk
-- row hands either to Open States). Disk count: 40,542 vote rows.

BEGIN;

CREATE TEMP TABLE ca0587_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               last_name text, legiscan_name text, files text) ON COMMIT DROP;
INSERT INTO ca0587_rows VALUES
  ('8e9e041c-331f-40cd-ac7f-5afe80ca5066', '21740', 'STATE_LOWER', 'State House District 107', 'Brittain', 'Thomas Brittain', '2007 2194'),
  ('d5be69fc-1b26-4a39-bd4d-bf2e96de37f6', '18090', 'STATE_LOWER', 'State House District 108', 'Hewitt', 'William Hewitt', '2007 2194'),
  ('f933e7a7-00b1-40eb-af8f-549d0f84166b', '14301', 'STATE_LOWER', 'State House District 120', 'Newton', 'Weston Newton', '2007 2194'),
  ('8e6b2bf9-ed38-4c84-b207-6a01374c2153', '23151', 'STATE_LOWER', 'State House District 18', 'Morgan', 'Alan Morgan', '2007 2194'),
  ('2a49749e-cace-490c-91d7-6733354da3fc', '23302', 'STATE_LOWER', 'State House District 30', 'Lawson', 'Brian Lawson', '2007 2194'),
  ('84d21998-9b90-441c-ac06-db3c189bc558', '26256', 'STATE_LOWER', 'State House District 32', 'Montgomery', 'Scott Montgomery', '2194'),
  ('1e00d1f1-7d7d-4e9e-9482-15caeec92ff8', '18091', 'STATE_LOWER', 'State House District 38', 'Magnuson', 'Josiah Magnuson', '2007 2194'),
  ('e05b7a6c-49d7-4030-917c-5449883587ba', '23304', 'STATE_LOWER', 'State House District 44', 'Neese', 'Mike Neese', '2007 2194'),
  ('2b08cfac-febe-4b5b-891f-61f4aa33e75c', '2316', 'STATE_LOWER', 'State House District 51', 'Weeks', 'David Weeks', '2007 2194'),
  ('98739c83-a9de-4e97-a402-91f9b145723f', '2302', 'STATE_LOWER', 'State House District 67', 'Smith', 'Murrell Smith', '2007 2194'),
  ('34ddcd29-275f-40e4-b248-6c61845ca24a', '26249', 'STATE_LOWER', 'State House District 7', 'Gilreath', 'Lee Gilreath', '2194'),
  ('bd747eab-2e4d-4249-94d7-b63d7026a6b0', '2295', 'STATE_LOWER', 'State House District 74', 'Rutherford', 'Todd Rutherford', '2007 2194'),
  ('5ebdf748-e14d-47c1-9b88-f22fa0ecd6c4', '21756', 'STATE_UPPER', 'State Senate District 11', 'Kimbrell', 'Joshua Kimbrell', '2007 2194'),
  ('11854628-5f72-4f3f-b6ae-c959ce6a5061', '21893', 'STATE_UPPER', 'State Senate District 16', 'Johnson', 'Michael Johnson', '2007 2194'),
  ('d2b10a07-4f58-47b2-b8bb-4f31c94a99ed', '25027', 'STATE_UPPER', 'State Senate District 19', 'Isaac Devine', 'Tameika Devine', '2007 2194'),
  ('59e8ad1f-d1f1-4287-8132-379233189488', '2351', 'STATE_UPPER', 'State Senate District 25', 'Massey', 'Shane Massey', '2007 2194'),
  ('954d9212-5c81-450e-8e37-1551f26f8fd7', '2360', 'STATE_UPPER', 'State Senate District 33', 'Rankin', 'Luke Rankin', '2007 2194'),
  ('9c00f954-b79c-4324-9ef4-3a50b2aae213', '2341', 'STATE_UPPER', 'State Senate District 40', 'Hutto', 'Bradley Hutto', '2007 2194'),
  ('d29a15a3-d8b1-4aae-9485-38eef5b4e0a1', '17736', 'STATE_UPPER', 'State Senate District 45', 'Bright Matthews', 'Margie Matthews', '2007 2194');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0587_rows;
  IF v_n <> 19 THEN RAISE EXCEPTION 'CA_0587 PRE: % rows staged, expected 19', v_n; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0587_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0587 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca0587_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0587 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The person sits in the seat LegiScan gives, and carries the family name.
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca0587_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = och.politician_id
      WHERE och.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('SC', '45') AND d.label = r.district_label AND lower(p.last_name) = lower(r.last_name));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0587 PRE: not seated in the LegiScan seat under that name: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       'seat rule (pairLegiscanPerson) on LegiScan SC people files ' || r.files || ': ' || r.legiscan_name || ' at ' ||
       r.district_label || '; scstatehouse.gov member list names the same person in the seat (CA_0587)',
       'seat'
  FROM ca0587_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca0587_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = 'seat');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0587 POST: not exactly one seat row on the right person for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0587 OK: 19 South Carolina legislators hold their LegiScan id (seat)';
END $$;

COMMIT;
